from pydantic import BaseModel
from typing import List, Optional, Dict, Any

class ChunkMeta(BaseModel):
    chunk_id: int
    text: str
    start_index: int
    end_index: int
    estimated_tokens: int = 0

class DocumentChunks(BaseModel):
    document_id: str
    chunk_size: int
    overlap: int
    total_chunks: int
    chunks: List[ChunkMeta]

class DocumentEmbeddings(BaseModel):
    model: str
    vector_dimension: int
    chunks_embedded: int
    
class PipelineEvent(BaseModel):
    stage: str
    status: str
    message: str
    timestamp: str
    config: Optional[Dict[str, Any]] = None
