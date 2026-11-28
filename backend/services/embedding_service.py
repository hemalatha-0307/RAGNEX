from sentence_transformers import SentenceTransformer
from models.pipeline_models import DocumentChunks, DocumentEmbeddings
from core.config import settings

# Load model globally to cache it — reuses the same model as document_store to save memory
# (sentence-transformers caches loaded models, so the second load is near-instant)
embedding_model = SentenceTransformer(settings.EMBEDDING_MODEL)


def process_embeddings(doc_chunks: DocumentChunks) -> tuple[DocumentEmbeddings, list]:
    model_name = settings.EMBEDDING_MODEL
    texts = [c.text for c in doc_chunks.chunks]

    # Generate embeddings — returns a numpy array (n_chunks, dim)
    embeddings_array = embedding_model.encode(texts, show_progress_bar=False)
    embeddings_list = embeddings_array.tolist()

    vector_dimension = len(embeddings_list[0]) if embeddings_list else 0

    meta = DocumentEmbeddings(
        model=model_name,
        vector_dimension=vector_dimension,
        chunks_embedded=len(embeddings_list),
    )

    return meta, embeddings_list
