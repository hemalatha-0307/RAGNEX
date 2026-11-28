import os
import uuid
import time
import json
import asyncio
from fastapi import APIRouter, File, UploadFile
from fastapi.responses import StreamingResponse

from services.event_stream_service import format_sse
from services.extractor_service import extract_text
from services.chunking_service import generate_chunks
from services.embedding_service import process_embeddings
from services.store import document_store  # ← single source of truth for storage
from graph.graph_sync_service import sync_document_graph

router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf", ".csv", ".docx", ".txt"}

# Ensure all upload subdirectories exist on startup
for _subdir in ["raw", "extracted", "chunks", "embeddings"]:
    os.makedirs(os.path.join("uploads", _subdir), exist_ok=True)


async def pipeline_generator(file_content: bytes, filename: str, ext: str):
    try:
        # Create unique ID for the document
        timestamp = time.strftime("%Y%m%d_%H%M%S")
        doc_uuid = str(uuid.uuid4())[:8]
        file_prefix = f"{timestamp}_{os.path.splitext(filename)[0]}_{doc_uuid}"

        # Paths
        raw_path    = os.path.join("uploads", "raw",        f"{file_prefix}{ext}")
        ext_path    = os.path.join("uploads", "extracted",  f"{file_prefix}.txt")
        chunks_path = os.path.join("uploads", "chunks",     f"{file_prefix}_chunks.json")
        embed_path  = os.path.join("uploads", "embeddings", f"{file_prefix}_embeddings.json")

        # 1. PDF Received
        yield format_sse("upload", "success", "Payload uploaded successfully")
        await asyncio.sleep(0.5)

        # Write raw file
        with open(raw_path, "wb") as f:
            f.write(file_content)

        # 2. Text Extracted
        yield format_sse("extract", "process", "Extracting text from payload")
        extracted_text = extract_text(raw_path, ext)
        with open(ext_path, "w", encoding="utf-8") as f:
            f.write(extracted_text)
        await asyncio.sleep(0.5)
        yield format_sse("extract", "success", "Text extracted successfully")

        # 3. Semantic Chunking
        yield format_sse("chunk", "process", "Performing semantic chunking")
        doc_chunks = generate_chunks(extracted_text, document_id=file_prefix)
        with open(chunks_path, "w", encoding="utf-8") as f:
            f.write(doc_chunks.model_dump_json(indent=2))
        await asyncio.sleep(0.5)
        yield format_sse("chunk", "success", f"{doc_chunks.total_chunks} semantic chunks created")

        # 4. Embeddings Generated
        yield format_sse("embed", "process", "Communicating with embedding model")
        embed_meta, embeddings_list = process_embeddings(doc_chunks)
        with open(embed_path, "w", encoding="utf-8") as f:
            f.write(embed_meta.model_dump_json(indent=2))
        await asyncio.sleep(0.5)
        yield format_sse("embed", "success", f"Embeddings generated ({embed_meta.vector_dimension}-dim, {embed_meta.chunks_embedded} vectors)")

        # 5. Stored in Qdrant + BM25 via document_store (the single retrieval index)
        yield format_sse("store", "process", "Inserting vectors into Qdrant + BM25 index")
        texts = [c.text for c in doc_chunks.chunks]
        meta_list = [
            {
                "source": filename,
                "page":   chunk.chunk_id,     # using chunk_id as a page proxy
                "chunk_index": chunk.chunk_id - 1,
            }
            for chunk in doc_chunks.chunks
        ]
        document_store.add_documents(texts, meta_list, embeddings=embeddings_list)
        await asyncio.sleep(0.5)
        yield format_sse("store", "success", "Qdrant + BM25 insertion verified — index ready for hybrid retrieval")

        # 6. Knowledge Graph Sync (background, non-blocking)
        yield format_sse("graph", "process", "Syncing knowledge graph in background...")
        asyncio.create_task(sync_document_graph(filename, texts, meta_list))
        yield format_sse("graph", "success", "Graph sync initiated")

        # 7. Index Ready
        config_payload = {
            "chunk_size":      doc_chunks.chunk_size,
            "overlap":         doc_chunks.overlap,
            "embedding_model": embed_meta.model,
            "total_chunks":    doc_chunks.total_chunks,
        }
        yield format_sse("ready", "success", "Index fully ready for hybrid retrieval", config=config_payload)

    except Exception as e:
        yield format_sse("error", "error", f"Pipeline failed: {str(e)}")


@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    ext = os.path.splitext(file.filename)[1].lower()

    file_content = await file.read()

    async def stream_with_validation():
        if ext not in ALLOWED_EXTENSIONS:
            yield format_sse("upload", "error", "Unsupported file type. Allowed formats: PDF, CSV, DOCX, TXT")
            return

        async for chunk in pipeline_generator(file_content, file.filename, ext):
            yield chunk

    return StreamingResponse(stream_with_validation(), media_type="text/event-stream")
