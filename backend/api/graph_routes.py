import asyncio
import logging

from fastapi import APIRouter, BackgroundTasks

from graph.neo4j_connection import neo4j_conn
from core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/graph", tags=["graph"])


# ── Health ─────────────────────────────────────────────────────────────────────

@router.get("/health")
def graph_health():
    if not settings.GRAPH_ENABLED:
        return {"status": "disabled", "message": "Graph features are disabled in settings"}

    driver = neo4j_conn.get_driver()
    if driver:
        return {"status": "connected", "database": settings.NEO4J_DATABASE, "uri": settings.NEO4J_URI}
    return {"status": "disconnected", "database": settings.NEO4J_DATABASE}


# ── Stats ──────────────────────────────────────────────────────────────────────

@router.get("/stats")
def get_graph_stats():
    driver = neo4j_conn.get_driver()
    if not driver:
        return {"error": "Graph disabled or not connected"}

    stats: dict = {}
    try:
        with driver.session(database=settings.NEO4J_DATABASE) as session:
            stats["documents"]     = session.run("MATCH (n:Document) RETURN count(n) AS c").single()["c"]
            stats["chunks"]        = session.run("MATCH (n:Chunk)    RETURN count(n) AS c").single()["c"]
            stats["entities"]      = session.run("MATCH (n:Entity)   RETURN count(n) AS c").single()["c"]
            stats["relationships"] = session.run("MATCH ()-[r]->()   RETURN count(r) AS c").single()["c"]

            rows = session.run(
                "MATCH (e:Entity) RETURN e.type AS type, count(e) AS cnt "
                "ORDER BY cnt DESC LIMIT 8"
            )
            stats["top_types"] = [{"type": r["type"], "count": r["cnt"]} for r in rows]

    except Exception as e:
        logger.error(f"Error fetching graph stats: {e}")
        return {"error": str(e)}

    return stats


# ── Subgraph (for visualization) ───────────────────────────────────────────────

@router.get("/subgraph")
def get_subgraph(limit: int = 100):
    """
    Returns a node/link JSON payload ready for react-force-graph-2d.
    Shows top entities per document and cross-document connections.
    """
    driver = neo4j_conn.get_driver()
    if not driver:
        return {"nodes": [], "links": []}

    nodes:    list = []
    links:    list = []
    node_ids: set  = set()

    try:
        with driver.session(database=settings.NEO4J_DATABASE) as session:

            # Document → top-5 entities per document
            doc_entity_query = """
            MATCH (d:Document)-[:HAS_CHUNK]->(:Chunk)-[:MENTIONS]->(e:Entity)
            WITH d, e, count(*) AS weight
            ORDER BY weight DESC
            WITH d, collect({entity: e, weight: weight})[0..5] AS top_ents
            UNWIND top_ents AS te
            RETURN
                d.doc_id        AS doc_id,
                d.name          AS doc_name,
                te.entity.entity_key AS ent_id,
                te.entity.name  AS ent_name,
                te.entity.type  AS ent_type,
                te.weight       AS weight
            LIMIT $limit
            """
            for r in session.run(doc_entity_query, limit=limit):
                doc_id = r["doc_id"]
                ent_id = r["ent_id"]

                if doc_id not in node_ids:
                    nodes.append({"id": doc_id, "name": r["doc_name"], "group": "Document", "val": 20})
                    node_ids.add(doc_id)

                if ent_id and ent_id not in node_ids:
                    nodes.append({"id": ent_id, "name": r["ent_name"], "group": r["ent_type"] or "Entity", "val": 10})
                    node_ids.add(ent_id)

                if doc_id and ent_id:
                    links.append({"source": doc_id, "target": ent_id, "name": "MENTIONS", "val": r["weight"]})

            # Document ↔ Document shared-entity links
            doc_doc_query = """
            MATCH (d1:Document)-[r:SHARES_ENTITIES]-(d2:Document)
            RETURN d1.doc_id AS src, d2.doc_id AS tgt, r.count AS weight
            LIMIT $limit
            """
            for r in session.run(doc_doc_query, limit=limit):
                src, tgt = r["src"], r["tgt"]
                if src in node_ids and tgt in node_ids:
                    links.append({"source": src, "target": tgt, "name": "SHARES_ENTITIES", "val": r["weight"]})

    except Exception as e:
        logger.error(f"Error building subgraph: {e}")

    return {"nodes": nodes, "links": links}


# ── Force Rebuild ──────────────────────────────────────────────────────────────

@router.post("/rebuild")
async def trigger_graph_rebuild(background_tasks: BackgroundTasks):
    """
    API endpoint to trigger a full graph rebuild.

    - Deletes ALL nodes and relationships from the 'analysis' database.
    - Re-scans backend/uploads/raw and reprocesses every document.
    - Runs in the background — check backend logs for progress.

    Equivalent startup Cypher: MATCH (n) DETACH DELETE n
    """
    if not neo4j_conn.is_connected():
        return {"error": "Neo4j is not connected. Cannot trigger rebuild."}

    background_tasks.add_task(_run_force_rebuild)

    return {
        "status": "Graph rebuild initiated",
        "database": settings.NEO4J_DATABASE,
        "message": (
            "All existing graph data is being deleted and rebuilt from backend/uploads/raw. "
            "Monitor backend console for [Historical Sync] progress logs."
        ),
    }


async def _run_force_rebuild():
    from graph.historical_sync import run_historical_sync
    await run_historical_sync(force=True)
