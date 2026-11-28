import logging
from graph.neo4j_connection import neo4j_conn
from core.config import settings

logger = logging.getLogger(__name__)


def initialize_graph_schema():
    driver = neo4j_conn.get_driver()
    if not driver:
        print("[Neo4j] Cannot initialize schema: driver not available.")
        return

    queries = [
        # Uniqueness constraints
        "CREATE CONSTRAINT doc_id_unique IF NOT EXISTS FOR (d:Document) REQUIRE d.doc_id IS UNIQUE;",
        "CREATE CONSTRAINT chunk_id_unique IF NOT EXISTS FOR (c:Chunk) REQUIRE c.chunk_id IS UNIQUE;",
        "CREATE CONSTRAINT entity_key_unique IF NOT EXISTS FOR (e:Entity) REQUIRE e.entity_key IS UNIQUE;",
        # Lookup indexes
        "CREATE INDEX entity_name_idx IF NOT EXISTS FOR (e:Entity) ON (e.name);",
        "CREATE INDEX entity_type_idx IF NOT EXISTS FOR (e:Entity) ON (e.type);",
        "CREATE INDEX doc_source_idx IF NOT EXISTS FOR (d:Document) ON (d.source);",
    ]

    try:
        with driver.session(database=settings.NEO4J_DATABASE) as session:
            for query in queries:
                session.run(query)
        print(f"[Neo4j] Schema initialized in database: {settings.NEO4J_DATABASE}")
    except Exception as e:
        print(f"[Neo4j] ERROR: Schema initialization failed — {e}")
        logger.error(f"Failed to initialize graph schema: {e}")
