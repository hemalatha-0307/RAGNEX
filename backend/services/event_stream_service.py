import json
import time

def format_sse(stage: str, status: str, message: str, config: dict = None) -> str:
    timestamp = time.strftime("%H:%M:%S")
    data = {
        "stage": stage,
        "status": status,
        "message": message,
        "timestamp": timestamp
    }
    if config:
        data["config"] = config
    
    # EventSource format: data: {...}\n\n
    return f"data: {json.dumps(data)}\n\n"
