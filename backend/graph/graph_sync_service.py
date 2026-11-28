import logging
import asyncio
from typing import List, Dict, Any

from graph.neo4j_connection import neo4j_conn
from graph.entity_extractor import extract_entities_and_relationships
from core.config import settings

logger = logging.getLogger(__name__)


async def sync_document_graph(source_name: str, chunks: List[str], metadata: List[Dict[str, Any]]):
    """
    Background task: extract entities from document chunks and write them to Neo4j.
    Targets settings.NEO4J_DATABASE exclusively.
    """
    driver = neo4j_conn.get_driver()
    if not driver:
        print(f"[Graph Sync] SKIPPED (no connection): {source_name}")
        return

    print(f"[Graph Sync] Processing: {source_name} | Chunks: {len(chunks)}")

    total_entities = 0
    total_relationships = 0

    try:
        with driver.session(database=settings.NEO4J_DATABASE) as session:

            # 1. Document node
            session.execute_write(_create_document_node, source_name, len(chunks))

            for i, (chunk_text, meta) in enumerate(zip(chunks, metadata)):
                chunk_id = f"{source_name}_chunk_{i}"

                # 2. Chunk node linked to Document
                session.execute_write(_create_chunk_node, source_name, chunk_id, chunk_text, i)

                # 3. LLM entity + relationship extraction
                extraction = extract_entities_and_relationships(chunk_text)
                entities = extraction.get("entities", [])
                relationships = extraction.get("relationships", [])

                if entities:
                    session.execute_write(_merge_entities, chunk_id, entities)
                    total_entities += len(entities)

                if relationships:
                    session.execute_write(_create_relationships, source_name, relationships)
                    total_relationships += len(relationships)

                # Throttle LLM calls to respect rate limits
                await asyncio.sleep(1)

        # 4. Post-processing: build cross-document shared-entity links
        with driver.session(database=settings.NEO4J_DATABASE) as session:
            session.execute_write(_build_shared_entity_links)

        print(
            f"[Graph Sync] Completed: {source_name} | "
            f"Entities: {total_entities} | Relationships: {total_relationships}"
        )

    except Exception as e:
        print(f"[Graph Sync] ERROR on '{source_name}': {e}")
        logger.error(f"Error during graph sync for {source_name}: {e}")


# ── Neo4j write functions ───────────────────────────────────────────────────────

def _create_document_node(tx, source_name: str, total_chunks: int):
    tx.run(
        """
        MERGE (d:Document {doc_id: $source_name})
        ON CREATE SET d.name = $source_name, d.total_chunks = $total_chunks
        ON MATCH  SET d.total_chunks = $total_chunks
        """,
        source_name=source_name,
        total_chunks=total_chunks,
    )


def _create_chunk_node(tx, source_name: str, chunk_id: str, text: str, index: int):
    tx.run(
        """
        MATCH (d:Document {doc_id: $source_name})
        MERGE (c:Chunk {chunk_id: $chunk_id})
        ON CREATE SET c.text = $text, c.chunk_index = $index
        MERGE (d)-[:HAS_CHUNK]->(c)
        """,
        source_name=source_name,
        chunk_id=chunk_id,
        text=text,
        index=index,
    )


def _merge_entities(tx, chunk_id: str, entities: List[Dict[str, Any]]):
    tx.run(
        """
        UNWIND $entities AS ent
        WITH ent, toLower(ent.name) + '_' + toLower(ent.type) AS entityKey
        MERGE (e:Entity {entity_key: entityKey})
        ON CREATE SET e.name = ent.name, e.type = ent.type,
                      e.aliases = ent.aliases, e.mentions = 1
        ON MATCH  SET e.mentions = e.mentions + 1
        WITH e
        MATCH (c:Chunk {chunk_id: $chunk_id})
        MERGE (c)-[:MENTIONS]->(e)
        """,
        chunk_id=chunk_id,
        entities=entities,
    )


def _create_relationships(tx, source_name: str, relationships: List[Dict[str, Any]]):
    tx.run(
        """
        UNWIND $rels AS rel
        MATCH (src:Entity) WHERE toLower(src.name) = toLower(rel.source)
        WITH rel, src LIMIT 1
        MATCH (tgt:Entity) WHERE toLower(tgt.name) = toLower(rel.target)
        WITH rel, src, tgt LIMIT 1
        MERGE (src)-[r:RELATED_TO {type: rel.type}]->(tgt)
        ON CREATE SET r.context = rel.context, r.doc_source = $source_name, r.weight = 1
        ON MATCH  SET r.weight = r.weight + 1
        """,
        rels=relationships,
        source_name=source_name,
    )


def _build_shared_entity_links(tx):
    """Link Documents that share 2+ Entities, and link Chunks across different Documents."""
    # 1. Document to Document links
    tx.run(
        """
        MATCH (d1:Document)-[:HAS_CHUNK]->(:Chunk)-[:MENTIONS]->(e:Entity)
              <-[:MENTIONS]-(:Chunk)<-[:HAS_CHUNK]-(d2:Document)
        WHERE elementId(d1) < elementId(d2)
        WITH d1, d2, count(DISTINCT e) AS shared_count
        WHERE shared_count > 1
        MERGE (d1)-[r:SHARES_ENTITIES]-(d2)
        SET r.count = shared_count
        """
    )
    
    # 2. Chunk to Chunk links (across different documents only)
    tx.run(
        """
        MATCH (c1:Chunk)-[:MENTIONS]->(e:Entity)<-[:MENTIONS]-(c2:Chunk)
        MATCH (d1:Document)-[:HAS_CHUNK]->(c1)
        MATCH (d2:Document)-[:HAS_CHUNK]->(c2)
        WHERE elementId(d1) < elementId(d2)
        WITH c1, c2, count(DISTINCT e) AS shared_count
        MERGE (c1)-[r:SIMILAR_TO]-(c2)
        SET r.shared_entities = shared_count
        """
    )
