import logging
from neo4j import GraphDatabase, Driver
from core.config import settings

logger = logging.getLogger(__name__)


class Neo4jConnection:
    _instance = None
    _driver: Driver = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(Neo4jConnection, cls).__new__(cls)
        return cls._instance

    def connect(self):
        if not settings.GRAPH_ENABLED:
            print("[Neo4j] Graph features are disabled in settings.")
            return

        if self._driver is None:
            try:
                self._driver = GraphDatabase.driver(
                    settings.NEO4J_URI,
                    auth=(settings.NEO4J_USER, settings.NEO4J_PASSWORD)
                )
                self._driver.verify_connectivity()
                print(f"[Neo4j] Connected successfully to {settings.NEO4J_URI}")
                print(f"[Neo4j] Using database: {settings.NEO4J_DATABASE}")
            except Exception as e:
                print(f"[Neo4j] ERROR: Failed to connect — {e}")
                logger.error(f"Failed to connect to Neo4j: {e}")
                self._driver = None
                settings.GRAPH_ENABLED = False
                print("[Neo4j] Graph features automatically disabled due to connection failure.")

    def close(self):
        if self._driver:
            self._driver.close()
            self._driver = None
            print("[Neo4j] Connection closed.")

    def get_driver(self) -> Driver:
        if self._driver is None:
            self.connect()
        return self._driver

    def is_connected(self) -> bool:
        return self._driver is not None


neo4j_conn = Neo4jConnection()
