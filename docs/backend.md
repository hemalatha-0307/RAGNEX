# RAGNEX Backend

## Stack
- FastAPI
- Uvicorn
- SentenceTransformers
- Groq API
- Qdrant local
- BM25 (`rank_bm25`)
- Watchdog
- PyMuPDF
- python-docx
- pandas
- Neo4j

## Backend Responsibilities
The backend handles four major jobs:

1. Ingest documents into a searchable index and the knowledge graph.
2. Answer questions from retrieved context.
3. Expose analytics and telemetry data.
4. Maintain local filesystem and index consistency.

## Entry Point
`backend/main.py` creates the FastAPI app, wires middleware, starts the upload observer, and mounts all route modules.

Mounted routes:

- `pipeline_router`
- `workspace_router`
- `insights_router`
- `graph_router`

Standalone endpoints:

- `POST /ask`
- `GET /health`
- `GET /metrics`

## Configuration
`backend/core/config.py` defines runtime settings:

- `GROQ_API_KEY`
- `MODEL_NAME`
- `EMBEDDING_MODEL`
- `QDRANT_PATH`
- `UPLOAD_DIR`
- `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`, `NEO4J_DATABASE`

Defaults make the app runnable locally, but productionizing would need stronger environment separation.

## Route Modules
### `api/pipeline_routes.py`
Handles `POST /upload`.

Responsibilities:

- validate file type
- persist raw upload
- extract text
- chunk text
- generate embeddings
- store vectors and BM25 data
- return pipeline progress as SSE events

Artifacts written during ingestion:

- `uploads/raw/*`
- `uploads/extracted/*`
- `uploads/chunks/*`
- `uploads/embeddings/*`

### `api/workspace_routes.py`
Handles workspace history.

Endpoints:

- `GET /workspace/history`
- `POST /workspace/history`
- `DELETE /workspace/history/{session_id}`

Persistence:

- `workspace_history.json`

### `api/insights_routes.py`
Exposes dashboard analytics.

Endpoints:

- `GET /insights/summary`
- `GET /insights/retrieval-quality`
- `GET /insights/doc-intelligence`
- `GET /insights/chunk-quality`
- `GET /insights/trends`
- `GET /insights/document-stats`
- `GET /insights/outcome-breakdown`

Data sources:

- `workspace_history.json`
- `insights_log.json`
- live `DocumentStore` state

## Core Services
### Extraction
`services/extractor_service.py`

Dispatches extraction by extension:

- PDF -> PyMuPDF page text
- DOCX -> paragraph text
- CSV -> pandas DataFrame string
- TXT -> plain text read

Then normalizes whitespace.

### Chunking
`services/chunking_service.py`

Uses `RecursiveCharacterTextSplitter.from_tiktoken_encoder` with:

- `cl100k_base`
- chunk size `140`
- overlap `20`

Important design points:

- token-aware chunking, not character-only chunking
- real start indices preserved
- whitespace normalization
- duplicate filtering
- tail-chunk merge for small final fragments

### Embedding
`services/embedding_service.py`

Loads the sentence-transformer embedding model once and converts chunk texts into vectors.

Outputs:

- `DocumentEmbeddings` metadata
- vector list for storage

### Storage
`services/store.py`

`DocumentStore` is the core retrieval state holder.

It owns:

- the embedding encoder
- the Qdrant local client
- the BM25 index
- the in-memory corpus metadata

Dense storage:

- vectors are stored in Qdrant collection `documents`

Sparse storage:

- corpus records are held in memory and persisted to `bm25.pkl` and `corpus.pkl`

Search methods:

- `search_dense`
- `search_sparse`
- `delete_document`

### Retrieval
`services/retrieval.py`

Pipeline stages:

1. query correction using indexed document names
2. query expansion via Groq
3. dense retrieval for each variation
4. sparse retrieval for each variation
5. reciprocal rank fusion
6. graph expansion through Neo4j (`SIMILAR_TO` and shared-entity links)
7. candidate pool truncation
8. cross-encoder reranking
9. top-k unique chunk selection

Metadata produced:

- `dense_hits`
- `sparse_hits`
- `hybrid_overlap`
- `total_fused`

### Generation
`services/generation.py`

Builds a context-bounded prompt and asks the Groq model to answer using only the provided chunks.

Guardrail:

- if the answer cannot be derived, the model is instructed to return exactly `Not enough information`

### Insights Logging
`services/insights_logger.py`

Stores per-query retrieval metadata in `insights_log.json`.

Logged fields include:

- timestamp
- query
- confidence
- latency
- retrieval distribution
- cited documents
- response preview

### Upload Observer
`services/observer.py`

A filesystem watcher monitors `uploads/raw`.

On deletion of a raw file it:

- deletes extracted text
- deletes chunk metadata
- deletes embedding metadata
- removes the document from Qdrant and BM25 state

This keeps the index aligned with file deletion events.

### Knowledge Graph
`graph/`

- `neo4j_connection.py`: driver setup and health checks
- `graph_schema.py`: unique constraints and indexes for documents, chunks and entities
- `entity_extractor.py`: LLM extraction of entities and relationships from each chunk
- `graph_sync_service.py`: writes documents, chunks, entities and `SIMILAR_TO` links after each upload, as a background task
- `historical_sync.py`: backfills the graph from documents indexed before it was enabled

`api/graph_routes.py` exposes `/graph/health`, `/graph/stats`, `/graph/subgraph` and `/graph/rebuild`.

## `/ask` Execution Path
The `POST /ask` handler performs:

1. optional document inference from query text
2. explicit document override from `selected_document`
3. hybrid retrieval with graph expansion
4. citation assembly
5. answer generation
6. confidence calculation
7. analytics logging

Confidence currently combines:

- semantic similarity between answer and concatenated context
- top reranker confidence
- source dominance across retrieved chunks

## Metrics and Telemetry
`MetricsMiddleware` wraps requests and records:

- request count
- error count
- latency

`GET /metrics` returns:

- per-window requests, errors, and avg latency
- cumulative totals
- uptime
- status

The window resets on every `/metrics` read, which is well-suited to polling dashboards.

## Backend Strengths
- Clean service decomposition.
- Solid hybrid retrieval architecture, with a knowledge graph for cross-document context.
- Good local debuggability through persisted artifacts.
- Useful separation between user-facing history and retrieval analytics.
- Observer-based cleanup helps prevent stale index state.

## Backend Constraints
- Qdrant local storage is not friendly to concurrent backend instances.
- JSON file persistence is simple but not transactional.
- Analytics are computed on read from flat files, which will not scale far.
- Retrieval quality for tables and CSVs is limited by plain text conversion.
- Several heavy ML models load at startup.
