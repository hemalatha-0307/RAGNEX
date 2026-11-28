# RAGNEX Architecture

## Purpose
RAGNEX is a local-first Retrieval-Augmented Generation application for uploading documents, indexing them, retrieving relevant evidence with a hybrid search pipeline, and answering user questions with source-backed responses.

The system is split into:

- A React + Vite frontend for ingestion, workspace querying, insights, and ops views.
- A FastAPI backend that handles upload/indexing, retrieval, answer generation, analytics, and live metrics.
- A hybrid storage layer built from local Qdrant vectors plus an in-process BM25 corpus.

## High-Level Topology
```text
Browser (React + Vite)
    |
    | HTTP
    v
FastAPI Backend
    |
    +--> Upload Pipeline
    |     extract -> chunk -> embed -> store
    |
    +--> Query Pipeline
    |     query expansion -> dense retrieval -> sparse retrieval
    |     -> reciprocal rank fusion -> cross-encoder rerank -> LLM generation
    |
    +--> Analytics
    |     workspace history -> insights logs -> metrics middleware
    |
    +--> File Observer
          upload delete -> artifact cleanup -> index cleanup

Storage
    |
    +--> uploads/raw
    +--> uploads/extracted
    +--> uploads/chunks
    +--> uploads/embeddings
    +--> qdrant_db
    +--> workspace_history.json
    +--> insights_log.json
```

## Frontend Layer
The frontend lives in `frontend/` and is a single-page application with route-based views:

- `Overview`: product-style system summary.
- `Pipeline`: document ingestion UI.
- `Workspace`: chat/query surface with evidence rail.
- `Insights`: analytics dashboard built from backend logs.
- `Ops`: live telemetry dashboard powered by `/metrics`.

Shared UI shell responsibilities:

- Top navigation and route switching.
- A reusable right-side insights rail via React context.
- Local session persistence for workspace conversations.

## Backend Layer
The backend lives in `backend/` and centers around `main.py`.

Core backend responsibilities:

- Accept document uploads.
- Extract text from PDF, DOCX, CSV, and TXT.
- Produce token-aware chunks with metadata.
- Generate embeddings.
- Store vectors in Qdrant and text corpus in BM25 state.
- Execute hybrid retrieval and answer generation.
- Log retrieval analytics and expose operational metrics.

Main runtime modules:

- `api/`: route modules.
- `services/`: ingestion, retrieval, generation, storage, logging, observer logic.
- `schemas/` and `models/`: request/response and pipeline metadata models.
- `core/config.py`: environment-backed settings.

## Data Architecture
The application uses a pragmatic local storage model:

- Qdrant local database for dense vector search.
- Pickled BM25 corpus for sparse retrieval.
- JSON files for user-facing analytics and workspace history.
- Filesystem artifact directories for raw, extracted, chunked, and embedding outputs.

This keeps the system easy to run locally, but it also means:

- Qdrant local storage is effectively single-writer and can lock if multiple backend instances start.
- Analytics persistence is append-only JSON, not a relational or event database.
- Session history is split between frontend local storage and backend JSON logs.

## Retrieval Architecture
The retrieval path is intentionally layered:

1. Expand the user query with the Groq LLM.
2. Run dense retrieval against Qdrant for each variation.
3. Run sparse retrieval against BM25 for each variation.
4. Fuse results with Reciprocal Rank Fusion.
5. Limit the fused candidate pool.
6. Rerank candidates with a cross-encoder.
7. Pass top chunks to the generator LLM.
8. Return answer, citations, and a computed confidence score.

This is the key quality differentiator in the system.

## Observability Architecture
RAGNEX has two distinct observability paths:

- Query analytics:
  `workspace_history.json` and `insights_log.json` drive the Insights dashboard.
- Live runtime telemetry:
  middleware-backed rolling counters drive the Ops dashboard through `/metrics`.

This split is simple and effective for a single-node local deployment.

## Runtime Characteristics
### Strengths
- Clear separation of frontend and backend concerns.
- Good modular decomposition in backend services.
- Hybrid retrieval pipeline is more capable than naive vector-only search.
- Filesystem artifacts make debugging and auditability easy.
- Local-first setup reduces operational overhead.

### Constraints
- Local Qdrant path prevents safe multi-instance backend scaling.
- Upload and analytics persistence are file-based, not transactional.
- The upload endpoint is implemented as SSE on the backend, while the current frontend simulates progress instead of consuming the stream.
- Document scoping in the workspace depends on UI state instead of an explicit always-visible document selector.

## Recommended Evolution
If this system grows beyond local/demo scale, the natural next steps are:

- Move Qdrant from local embedded mode to a managed/server deployment.
- Replace JSON analytics/history with a small relational store.
- Add explicit document selection and workspace filters in the UI.
- Consume the upload SSE stream directly in the frontend.
- Introduce background jobs for ingestion and model-heavy operations.
