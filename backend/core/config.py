import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "mock-key-for-testing")
    MODEL_NAME: str = "llama-3.1-8b-instant"
    EMBEDDING_MODEL: str = "BAAI/bge-base-en-v1.5"
    QDRANT_PATH: str = "./qdrant_db"
    UPLOAD_DIR: str = "./uploads"

    # ── Neo4j Knowledge Graph ──────────────────────────────────────────────────
    NEO4J_URI: str = os.getenv("NEO4J_URI", "neo4j://127.0.0.1:7687")
    NEO4J_USER: str = os.getenv("NEO4J_USER", "neo4j")
    NEO4J_PASSWORD: str = os.getenv("NEO4J_PASSWORD", "")
    NEO4J_DATABASE: str = os.getenv("NEO4J_DATABASE", "analysis")
    GRAPH_ENABLED: bool = True
    # Set FORCE_REBUILD_GRAPH=True in .env to wipe and rebuild the graph on every startup
    FORCE_REBUILD_GRAPH: bool = False

    class Config:
        env_file = ".env"

settings = Settings()
