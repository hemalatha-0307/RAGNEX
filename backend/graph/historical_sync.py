import os
import logging
import asyncio

from core.config import settings
from graph.neo4j_connection import neo4j_conn
from graph.graph_sync_service import sync_document_graph
from services.extractor_service import extract_text
from services.chunking_service import generate_chunks

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".pdf", ".csv", ".docx", ".txt"}


# ── Helpers ────────────────────────────────────────────────────────────────────

def _document_exists_in_graph(source_name: str) -> bool:
    """Return True if a Document node with this name already exists in Neo4j."""
    driver = neo4j_conn.get_driver()
    if not driver:
        return False
    try:
        with driver.session(database=settings.NEO4J_DATABASE) as session:
            result = session.run(
                "MATCH (d:Document {doc_id: $doc_id}) RETURN count(d) AS cnt",
                doc_id=source_name,
            )
            record = result.single()
            return (record["cnt"] > 0) if record else False
    except Exception as e:
        logger.error(f"Error checking document existence for '{source_name}': {e}")
        return False


def _purge_graph():
    """
    Delete every node and relationship in NEO4J_DATABASE.
    Equivalent to running: MATCH (n) DETACH DELETE n
    """
    driver = neo4j_conn.get_driver()
    if not driver:
        print("[Historical Sync] Cannot purge: Neo4j not connected.")
        return
    try:
        print(f"[Historical Sync] Purging all data from database '{settings.NEO4J_DATABASE}'...")
        with driver.session(database=settings.NEO4J_DATABASE) as session:
            session.run("MATCH (n) DETACH DELETE n")
        print("[Historical Sync] Graph purged successfully. Starting fresh rebuild.")
    except Exception as e:
        print(f"[Historical Sync] ERROR during purge: {e}")
        logger.error(f"Graph purge failed: {e}")


# ── Main sync coroutine ────────────────────────────────────────────────────────

async def run_historical_sync(force: bool = False):
    """
    Scan backend/uploads/raw, extract text + chunks for each file,
    and sync them to Neo4j.

    Args:
        force: When True (or FORCE_REBUILD_GRAPH=True in .env):
               1. Delete all existing graph data first.
               2. Reprocess every file regardless of existing nodes.
    """
    effective_force = force or settings.FORCE_REBUILD_GRAPH

    raw_dir = os.path.join(settings.UPLOAD_DIR, "raw")

    if not os.path.exists(raw_dir):
        print(f"[Historical Sync] Raw directory not found: {raw_dir}")
        return

    # Collect all supported files
    all_files = sorted(
        f for f in os.listdir(raw_dir)
        if os.path.splitext(f)[1].lower() in SUPPORTED_EXTENSIONS
    )

    print(f"[Historical Sync] Found {len(all_files)} document(s) in '{raw_dir}'")

    if not all_files:
        print("[Historical Sync] Nothing to process.")
        return

    # Wipe the graph if force rebuild is requested
    if effective_force:
        print("[Historical Sync] FORCE REBUILD requested — deleting all existing graph data...")
        _purge_graph()

    processed = 0
    skipped   = 0
    errors    = 0

    for filename in all_files:
        file_path = os.path.join(raw_dir, filename)
        ext = os.path.splitext(filename)[1].lower()

        # Skip documents already in graph (unless force rebuild cleared them)
        if not effective_force and _document_exists_in_graph(filename):
            print(f"[Historical Sync] Already in graph, skipping: {filename}")
            skipped += 1
            continue

        print(f"[Historical Sync] Processing document: {filename}")

        try:
            # 1. Extract raw text
            text = extract_text(file_path, ext)
            if not text.strip():
                print(f"[Historical Sync]   WARNING: No text extracted from '{filename}', skipping.")
                errors += 1
                continue

            # 2. Chunk the text using the existing chunking pipeline
            doc_chunks = generate_chunks(text, document_id=filename)
            chunk_texts = [c.text for c in doc_chunks.chunks]
            meta_list   = [
                {"source": filename, "page": 0, "chunk_index": c.chunk_id - 1}
                for c in doc_chunks.chunks
            ]

            print(f"[Historical Sync]   Extracted {len(chunk_texts)} chunk(s) from '{filename}'")

            # 3. Write to Neo4j
            await sync_document_graph(filename, chunk_texts, meta_list)
            processed += 1

        except Exception as e:
            print(f"[Historical Sync] ERROR processing '{filename}': {e}")
            logger.error(f"Historical sync failed for '{filename}': {e}")
            errors += 1

    print(
        f"[Historical Sync] Completed — "
        f"Processed: {processed} | Skipped: {skipped} | Errors: {errors}"
    )


# ── Startup entry-point ────────────────────────────────────────────────────────

def trigger_historical_sync_background(force: bool = False):
    """
    Fire-and-forget: schedules run_historical_sync as an asyncio task.
    Called from the FastAPI lifespan handler on every startup.
    """
    effective_force = force or settings.FORCE_REBUILD_GRAPH
    mode = "FORCE REBUILD" if effective_force else "incremental"
    print(f"[Historical Sync] Scheduling {mode} sync in background...")
    asyncio.create_task(run_historical_sync(force=effective_force))
