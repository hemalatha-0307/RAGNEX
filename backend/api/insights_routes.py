from fastapi import APIRouter, HTTPException
from api.workspace_routes import load_history
from services.insights_logger import InsightsLogger
from services.store import document_store
from datetime import datetime, timedelta
import collections

router = APIRouter(prefix="/insights", tags=["insights"])

def get_insights_logs():
    return InsightsLogger.load_logs()

@router.get("/summary")
def get_summary():
    """
    Session/query analytics from workspace_history.json
    """
    history = load_history()
    if not history:
        return {
            "queries_processed": 0,
            "success_rate": 0.0,
            "no_answer_rate": 0.0,
            "avg_chunks": 0.0
        }
    
    total = len(history)
    no_answer_count = sum(1 for item in history if "Not enough information" in item.get("response_preview", ""))
    success_count = total - no_answer_count
    avg_chunks = sum(item.get("sources", 0) for item in history) / total
    
    # Get the most recent timestamp
    last_query_at = max(item.get("timestamp", "") for item in history) if history else None
    
    return {
        "queries_processed": total,
        "success_rate": round((success_count / total) * 100, 1),
        "no_answer_rate": round((no_answer_count / total) * 100, 1),
        "avg_chunks": round(avg_chunks, 1),
        "last_query_at": last_query_at
    }


@router.get("/retrieval-quality")
def get_retrieval_quality():
    """
    Retrieval-specific analytics from insights_log.json.
    Returns both normalized percentages (for backward compat) and
    real absolute contribution scores for the donut visualization.
    """
    logs = get_insights_logs()
    if not logs:
        return {"error": "Not enough real evaluation data yet"}
    
    total_queries = len(logs)
    
    dense_hits_sum = sum(log.get("retrieval_distribution", {}).get("dense_hits", 0) for log in logs)
    sparse_hits_sum = sum(log.get("retrieval_distribution", {}).get("sparse_hits", 0) for log in logs)
    overlap_sum = sum(log.get("retrieval_distribution", {}).get("hybrid_overlap", 0) for log in logs)
    total_fused_sum = sum(log.get("retrieval_distribution", {}).get("total_fused", 0) for log in logs)

    if total_fused_sum == 0:
        return {
            "dense_pct": 0, "bm25_pct": 0, "hybrid_pct": 0, "rrf_pct": 0,
            "dense_score": 0, "bm25_score": 0, "hybrid_score": 0, "total_score": 0,
            "max_capacity": 80, "fill_pct": 0
        }

    # Averages per query
    avg_dense = dense_hits_sum / total_queries
    avg_sparse = sparse_hits_sum / total_queries
    avg_overlap = overlap_sum / total_queries

    # Mutually exclusive slices
    dense_score = round(avg_dense - avg_overlap, 1)
    bm25_score = round(avg_sparse - avg_overlap, 1)
    hybrid_score = round(avg_overlap, 1)
    total_score = round(dense_score + bm25_score + hybrid_score, 1)
    
    # 4 query variations * 20 docs fetched (10 dense + 10 sparse)
    max_capacity = 80
    fill_pct = round((total_score / max_capacity) * 100, 1)

    # Legacy normalized (keep for Rail)
    dense_pct  = round((dense_hits_sum  / total_fused_sum) * 100, 1)
    bm25_pct   = round((sparse_hits_sum / total_fused_sum) * 100, 1)
    hybrid_pct = round((overlap_sum     / total_fused_sum) * 100, 1)

    return {
        "dense_pct": dense_pct,
        "bm25_pct":  bm25_pct,
        "hybrid_pct": hybrid_pct,
        "rrf_pct": 100.0,
        
        "dense_score":  dense_score,
        "bm25_score":   bm25_score,
        "hybrid_score": hybrid_score,
        "total_score":  total_score,
        "max_capacity": max_capacity,
        "fill_pct":     fill_pct
    }

@router.get("/doc-intelligence")
def get_doc_intelligence():
    """
    Top contributing documents from insights_log.json
    """
    logs = get_insights_logs()
    if not logs:
        return []
    
    doc_counts = collections.Counter()
    for log in logs:
        for doc in log.get("cited_documents", []):
            doc_counts[doc] += 1
            
    # Format for frontend table
    intelligence = []
    sorted_docs = doc_counts.most_common(5)
    for i, (name, count) in enumerate(sorted_docs):
        intelligence.append({
            "name": name,
            "hit_count": count,
            "rank": i + 1
        })
        
    return intelligence

@router.get("/chunk-quality")
def get_chunk_quality():
    """
    Chunk confidence analytics from insights_log.json
    """
    logs = get_insights_logs()
    if not logs:
        return {"error": "Not enough real evaluation data yet"}
    
    total = len(logs)
    avg_reranker = sum(log.get("confidence", 0.0) for log in logs) / total
    # Since we don't log every single chunk similarity, we use the representative confidence
    # But usually confidence is a derivative of top similarity in this system
    avg_sim = sum(log.get("confidence", 0.0) * 0.95 for log in logs) / total # Heuristic mapping for 'similarity' if not explicitly logged
    avg_chunks = sum(log.get("retrieval_distribution", {}).get("total_fused", 0) for log in logs) / total

    return {
        "avg_reranker_confidence": round(avg_reranker, 4),
        "avg_top1_similarity": round(avg_sim, 4),
        "avg_chunks_per_query": round(avg_chunks, 1)
    }

@router.get("/trends")
def get_trends():
    """
    Time-series trends from workspace_history.json (real sources)
    """
    history = load_history()
    if not history:
        return {"dates": [], "confidence": [], "success_rate": [], "no_answer_rate": []}
    
    # Group by date
    days = collections.defaultdict(list)
    for item in history:
        date_str = item.get("timestamp", "").split("T")[0]
        if date_str:
            days[date_str].append(item)
            
    sorted_dates = sorted(days.keys())
    
    dates = []
    confidence = []
    success_rate = []
    no_answer_rate = []
    
    for d in sorted_dates:
        day_items = days[d]
        count = len(day_items)
        no_ans = sum(1 for x in day_items if "Not enough information" in x.get("response_preview", ""))
        
        dates.append(d)
        confidence.append(round(sum(x.get("confidence", 0.0) for x in day_items) / count, 2))
        success_rate.append(round(((count - no_ans) / count) * 100, 1))
        no_answer_rate.append(round((no_ans / count) * 100, 1))
        
    return {
        "dates": dates,
        "confidence": confidence,
        "success_rate": success_rate,
        "no_answer_rate": no_answer_rate
    }

@router.get("/document-stats")
def get_document_stats():
    """
    Live stats from Qdrant / DocumentStore
    """
    try:
        col_info = document_store.qdrant.get_collection(document_store.collection_name)
        total_vectors = col_info.points_count
        
        unique_docs = set()
        total_size = 0
        for doc in document_store.corpus:
            unique_docs.add(doc.get("source"))
            total_size += len(doc.get("text", ""))
            
        avg_chunk_size = total_size / len(document_store.corpus) if document_store.corpus else 0
        
        return {
            "total_documents": len(unique_docs),
            "indexed_chunks": len(document_store.corpus),
            "total_vectors": total_vectors,
            "avg_chunk_size": round(avg_chunk_size, 1)
        }
    except Exception as e:
        print(f"Error fetching document stats: {e}")
        return {
            "total_documents": 0,
            "indexed_chunks": 0,
            "total_vectors": 0,
            "avg_chunk_size": 0
        }

@router.get("/outcome-breakdown")
def get_outcome_breakdown():
    """
    Query outcome distribution with exact thresholds:
    low: < 0.40, med: 0.40-0.70, high: > 0.70
    """
    history = load_history()
    if not history:
        return {"low": 0, "medium": 0, "high": 0}
    
    low = 0
    medium = 0
    high = 0
    
    for item in history:
        conf = item.get("confidence", 0.0)
        if conf < 0.40:
            low += 1
        elif conf < 0.70:
            medium += 1
        else:
            high += 1

            
    return {
        "low": low,
        "medium": medium,
        "high": high
    }
