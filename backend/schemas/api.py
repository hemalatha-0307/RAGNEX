from pydantic import BaseModel
from typing import List, Optional

class QueryRequest(BaseModel):
    query: str
    selected_document: Optional[str] = None

class Citation(BaseModel):
    source: str
    page: int
    text: str
    similarity_score: float
    confidence_score: float

class QueryResponse(BaseModel):
    answer: str
    citations: List[Citation]
    confidence_score: float
