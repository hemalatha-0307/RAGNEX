from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import json
import os
from typing import List, Optional

router = APIRouter(prefix="/workspace", tags=["workspace"])

HISTORY_FILE = "workspace_history.json"

class SessionHistoryItem(BaseModel):
    session_id: str
    query: str
    response_preview: str
    confidence: float
    latency_ms: int
    sources: int
    timestamp: str
    user_id: str = "admin@ragnex.com"
    role: str = "admin"

def load_history() -> List[dict]:
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r") as f:
                return json.load(f)
        except Exception:
            return []
    return []

def save_history(history: List[dict]):
    with open(HISTORY_FILE, "w") as f:
        json.dump(history, f, indent=2)

@router.get("/history", response_model=List[SessionHistoryItem])
def get_history(user_id: Optional[str] = None):
    history = load_history()
    if not user_id:
        # No user_id supplied — return nothing for safety
        return []
    # STRICT filter: only return records whose user_id exactly matches
    history = [item for item in history if item.get("user_id") == user_id]
    history.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
    return history

@router.post("/history", response_model=SessionHistoryItem)
def add_history(item: SessionHistoryItem):
    history = load_history()
    history.insert(0, item.dict())
    save_history(history)

    # Derive clean username from email (admin@ragnex.com → admin)
    username = item.user_id.split("@")[0] if item.user_id and "@" in item.user_id else (item.user_id or "unknown")

    # Append JSON entry to chat_logs.log (one JSON object per line)
    log_entry = {
        "timestamp": item.timestamp,
        "username": username,
        "email": item.user_id,
        "question": item.query,
        "response": item.response_preview
    }
    try:
        with open("chat_logs.log", "a", encoding="utf-8") as lf:
            lf.write(json.dumps(log_entry) + "\n")
    except Exception as e:
        print(f"Failed to write to chat_logs.log: {e}")

    return item

@router.delete("/history/{session_id}")
def delete_history(session_id: str, user_id: Optional[str] = None):
    history = load_history()
    if user_id:
        # STRICT: only delete records belonging to this user
        new_history = [
            item for item in history
            if not (item.get("session_id") == session_id and item.get("user_id") == user_id)
        ]
    else:
        new_history = [item for item in history if item.get("session_id") != session_id]
    save_history(new_history)
    return {"status": "ok"}
