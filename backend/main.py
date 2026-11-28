from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
import os
import time
import math
from services.embedding_service import embedding_model
from sentence_transformers import util

import threading
from collections import deque
from contextlib import asynccontextmanager

from core.config import settings
from schemas.api import QueryRequest, QueryResponse, Citation
from services.ingestion import process_and_index_pdf
from services.retrieval import hybrid_search
from services.generation import generate_answer
from api.pipeline_routes import router as pipeline_router
from api.workspace_routes import router as workspace_router
from api.insights_routes import router as insights_router
from api.graph_routes import router as graph_router
from services.observer import start_observer, stop_observer
from services.insights_logger import InsightsLogger
from services.store import document_store
from graph.neo4j_connection import neo4j_conn
from graph.graph_schema import initialize_graph_schema
from graph.historical_sync import trigger_historical_sync_background


# ─── Rolling Metrics Store ─────────────────────────────────────────────────────
# Thread-safe store of the last 30 data-points (one per 2-second poll window).
# Each entry: { "ts": epoch_float, "reqs": int, "errors": int, "latency_ms": float }

_lock = threading.Lock()

# Active-window counters (reset every time /metrics is called)
_window_reqs: int = 0
_window_errors: int = 0
_window_latency_sum: float = 0.0

# Cumulative totals (never reset)
_total_reqs: int = 0
_total_errors: int = 0
_server_start: float = time.time()


class MetricsMiddleware(BaseHTTPMiddleware):
    """Intercepts every request, measures latency, records success/error."""

    async def dispatch(self, request: Request, call_next):
        global _window_reqs, _window_errors, _window_latency_sum
        global _total_reqs, _total_errors

        t0 = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - t0) * 1000

        # Skip tracking the /metrics poll itself to avoid self-pollution
        if request.url.path != "/metrics":
            with _lock:
                _window_reqs += 1
                _window_latency_sum += elapsed_ms
                _total_reqs += 1
                if response.status_code >= 400:
                    _window_errors += 1
                    _total_errors += 1

        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize Neo4j and Graph Schema
    neo4j_conn.connect()
    initialize_graph_schema()
    
    # Process historical documents in background
    trigger_historical_sync_background()

    start_observer()
    yield
    stop_observer()
    neo4j_conn.close()

app = FastAPI(title="Ask My Document RAG API", lifespan=lifespan)

app.add_middleware(MetricsMiddleware)

# Order matters: CORS must be outermost, so add it LAST in FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(settings.UPLOAD_DIR, exist_ok=True)


# ─── Endpoints ─────────────────────────────────────────────────────────────────

app.include_router(pipeline_router)
app.include_router(workspace_router)
app.include_router(insights_router)
app.include_router(graph_router)


@app.post("/ask", response_model=QueryResponse)
async def ask_question(request: QueryRequest):
    t_start = time.perf_counter()

    # ── Greeting short-circuit ──────────────────────────────────────────────────
    # If the user sends a simple greeting, skip the RAG pipeline entirely.
    _GREETINGS = {"hi", "hello", "hey", "hi!", "hello!", "hey!"}
    if request.query.strip().lower() in _GREETINGS:
        return QueryResponse(
            answer="👋 Hello! Welcome to RAGNEX.\nHow can I help you with your documents today?",
            citations=[],
            confidence_score=1.0
        )
    # ───────────────────────────────────────────────────────────────────────────

    available_docs = list(set([doc.get("source") for doc in document_store.corpus if doc.get("source")]))
    query_lower = request.query.lower()
    matched_doc = None

    for doc in available_docs:
        base_name = (
            doc.replace(".pdf", "")
               .replace(".docx", "")
               .replace("_", " ")
               .lower()
        )
        if base_name in query_lower:
            matched_doc = doc
            break

    effective_filter = request.selected_document or matched_doc

    contexts, retrieval_metadata = hybrid_search(
        request.query, 
        top_k=5, 
        filter_source=effective_filter
    )

    # ── Sigmoid normalization of reranker logits ────────────────────────────────
    # cross-encoder logits are converted to absolute probabilities using a sigmoid.
    raw_rerank_scores = [ctx.get("rerank_score", 0.0) for ctx in contexts]
    normalized_rerank = [
        1 / (1 + math.exp(-max(-700, min(700, score))))
        for score in raw_rerank_scores
    ]

    citations = []
    seen_texts = set()
    for idx, ctx in enumerate(contexts):
        text_snippet = ctx.get("text", "")[:150] + "..."
        if text_snippet not in seen_texts:
            citations.append(Citation(
                source=ctx.get("source", "Unknown"),
                page=ctx.get("page", 0),
                text=text_snippet,
                similarity_score=round(ctx.get("similarity", 0.0), 4),
                confidence_score=round(normalized_rerank[idx], 4) if idx < len(normalized_rerank) else 0.0,
            ))
            seen_texts.add(text_snippet)

    answer = generate_answer(request.query, contexts)

    # REAL query-level confidence score
    confidence = normalized_rerank[0] if normalized_rerank else 0.0
    if contexts and answer != "Not enough information":
        try:
            context_text = " ".join([ctx["text"] for ctx in contexts])
            answer_emb = embedding_model.encode(answer, convert_to_tensor=True)
            context_emb = embedding_model.encode(context_text, convert_to_tensor=True)
            semantic_similarity = float(util.cos_sim(answer_emb, context_emb).item())
            semantic_similarity = max(0.0, min(1.0, semantic_similarity))

            top_chunk_conf = normalized_rerank[0] if normalized_rerank else 0.0

            sources = [ctx.get("source") for ctx in contexts]
            dominant_ratio = max(sources.count(s) for s in set(sources)) / len(sources)

            confidence = (
                0.5 * semantic_similarity +
                0.3 * top_chunk_conf +
                0.2 * dominant_ratio
            )
            confidence = max(0.0, min(1.0, confidence))
        except Exception as e:
            print(f"Trust score calculation failed, falling back to top_chunk_conf: {e}")

    if answer == "Not enough information":
        citations = []
        confidence = 0.0

    # Log insights event
    latency_ms = (time.perf_counter() - t_start) * 1000
    InsightsLogger.log_retrieval_event(
        query=request.query,
        confidence=confidence,
        latency_ms=latency_ms,
        retrieval_distribution=retrieval_metadata,
        cited_documents=[c.source for c in citations],
        response_preview=answer
    )

    return QueryResponse(
        answer=answer,
        citations=citations,
        confidence_score=confidence
    )



@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/metrics")
def get_metrics():
    """
    Returns real-time metrics for the Ops dashboard.

    Snapshot logic:
    - Reads current window counters (accumulate since last call or server start)
    - Returns them and resets the window so each poll gets a fresh delta
    - Also returns cumulative totals and server uptime
    """
    global _window_reqs, _window_errors, _window_latency_sum

    with _lock:
        reqs   = _window_reqs
        errors = _window_errors
        avg_latency = round(_window_latency_sum / reqs, 1) if reqs > 0 else 0.0

        # Reset window for next poll
        _window_reqs        = 0
        _window_errors      = 0
        _window_latency_sum = 0.0

    uptime_seconds = round(time.time() - _server_start)

    return {
        # Per-window (since last poll)
        "window_requests": reqs,
        "window_errors": errors,
        "window_avg_latency_ms": avg_latency,

        # Cumulative
        "total_requests": _total_reqs,
        "total_errors": _total_errors,
        "error_rate_pct": round((_total_errors / _total_reqs * 100), 3) if _total_reqs > 0 else 0.0,

        # Server state
        "uptime_seconds": uptime_seconds,
        "status": "ok",
    }
