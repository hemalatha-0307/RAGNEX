import uuid
from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, VectorParams, PointStruct
from models.pipeline_models import DocumentChunks

# Connect to local Qdrant memory or path
# Assuming there's a running qdrant instance in memory or local disk for this local execution
client = QdrantClient(path="./qdrant_db")

COLLECTION_NAME = "ragnex_prod_collection"

def ensure_collection(vector_size: int):
    collections = client.get_collections().collections
    if not any(c.name == COLLECTION_NAME for c in collections):
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
        )

def store_vectors(document_id: str, doc_chunks: DocumentChunks, embeddings: list):
    vector_size = len(embeddings[0])
    ensure_collection(vector_size)

    points = []
    for chunk, vector in zip(doc_chunks.chunks, embeddings):
        points.append(
            PointStruct(
                id=str(uuid.uuid4()),
                vector=vector.tolist() if hasattr(vector, 'tolist') else vector,
                payload={
                    "document_id": document_id,
                    "chunk_id": chunk.chunk_id,
                    "text": chunk.text
                }
            )
        )

    # Upsert in bulk
    client.upsert(
        collection_name=COLLECTION_NAME,
        points=points
    )
