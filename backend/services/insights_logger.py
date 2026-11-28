import json
import os
from datetime import datetime
from threading import Lock

INSIGHTS_LOG_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "insights_log.json")
_lock = Lock()

class InsightsLogger:
    @staticmethod
    def log_retrieval_event(
        query: str,
        confidence: float,
        latency_ms: float,
        retrieval_distribution: dict,
        cited_documents: list,
        response_preview: str
    ):
        """
        Logs retrieval-specific metadata for the Insights dashboard.
        
        retrieval_distribution expected format:
        {
            "dense_hits": int,
            "sparse_hits": int,
            "hybrid_overlap": int,
            "total_fused": int
        }
        """
        event = {
            "timestamp": datetime.now().isoformat(),
            "query": query,
            "confidence": confidence,
            "latency_ms": latency_ms,
            "retrieval_distribution": retrieval_distribution,
            "cited_documents": cited_documents,
            "response_preview": response_preview[:100]  # Store first 100 chars
        }
        
        with _lock:
            try:
                logs = []
                if os.path.exists(INSIGHTS_LOG_PATH):
                    with open(INSIGHTS_LOG_PATH, "r", encoding="utf-8") as f:
                        logs = json.load(f)
                
                logs.append(event)
                
                # Keep last 500 events to prevent file bloating
                if len(logs) > 500:
                    logs = logs[-500:]
                    
                with open(INSIGHTS_LOG_PATH, "w", encoding="utf-8") as f:
                    json.dump(logs, f, indent=2)
            except Exception as e:
                print(f"Error logging insights event: {e}")

    @staticmethod
    def load_logs():
        with _lock:
            try:
                if os.path.exists(INSIGHTS_LOG_PATH):
                    with open(INSIGHTS_LOG_PATH, "r", encoding="utf-8") as f:
                        return json.load(f)
            except Exception as e:
                print(f"Error loading insights logs: {e}")
        return []
