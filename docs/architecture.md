# RAGNEX Architecture

## Purpose
RAGNEX is a local-first Retrieval-Augmented Generation application for uploading documents, indexing them, retrieving relevant evidence with a hybrid search pipeline and a knowledge graph, and answering user questions with source-backed responses.

The system is split into:

- A React + Vite frontend for ingestion, workspace querying, the knowledge graph explorer, insights, and ops views.
- A FastAPI backend that handles upload/indexing, graph sync, retrieval, answer generation, analytics, and live metrics.
- A hybrid storage layer built from local Qdrant vectors, an in-process BM25 corpus, and a Neo4j knowledge graph.

## High-Level Topology
```text
Browser (React + Vite)
    |
    | HTTP
    v
FastAPI Backend
    |
    +--> Upload Pipeline
    |     extract -> chunk -> embed -> store
    |     -> entity extraction -> Neo4j graph sync
    |
    +--> Query Pipeline
    |     query correction -> query expansion -> dense retrieval -> sparse retrieval
    |     -> reciprocal rank fusion -> graph expansion -> cross-encoder rerank -> LLM generation
    |
    +--> Analytics
    |     workspace history -> insights logs -> metrics middleware
    |
    +--> File Observer
          upload delete -> artifact cleanup -> index cleanup

Storage
    |
    +--> uploads/raw
    +--> uploads/extracted
    +--> uploads/chunks
    +--> uploads/embeddings
    +--> qdrant_db
    +--> Neo4j (documents, chunks, entities, relationships)
    +--> workspace_history.json
    +--> insights_log.json
```

## Frontend Layer
The frontend lives in `frontend/` and is a single-page application with route-based views:

- `Pipeline`: document ingestion UI.
- `Knowledge Graph`: explorer for documents, entities and the links between them.
- `Workspace`: chat/query surface with evidence rail.
- `Insights`: analytics dashboard built from backend logs.
- `Ops`: live telemetry dashboard powered by `/metrics`.

Shared UI shell responsibilities:

- Top navigation and route switching.
- A reusable right-side insights rail via React context.
- Local session persistence for workspace conversations.

## Backend Layer
The backend lives in `backend/` and centers around `main.py`.

Core backend responsibilities:

- Accept document uploads.
- Extract text from PDF, DOCX, CSV, and TXT.
- Produce token-aware chunks with metadata.
- Generate embeddings.
- Store vectors in Qdrant and text corpus in BM25 state.
- Extract entities and relationships with the LLM and sync them into the Neo4j knowledge graph.
- Execute hybrid retrieval and answer generation.
- Log retrieval analytics and expose operational metrics.

Main runtime modules:

- `api/`: route modules.
- `services/`: ingestion, retrieval, generation, storage, logging, observer logic.
- `graph/`: Neo4j connection, schema, entity extraction, and graph sync.
- `schemas/` and `models/`: request/response and pipeline metadata models.
- `core/config.py`: environment-backed settings.

## Data Architecture
The application uses a pragmatic local storage model:

- Qdrant local database for dense vector search.
- Neo4j knowledge graph linking documents, chunks and entities (`SIMILAR_TO` and shared-entity relationships).
- Pickled BM25 corpus for sparse retrieval.
- JSON files for user-facing analytics and workspace history.
- Filesystem artifact directories for raw, extracted, chunked, and embedding outputs.

This keeps the system easy to run locally, but it also means:

- Qdrant local storage is effectively single-writer and can lock if multiple backend instances start.
- Analytics persistence is append-only JSON, not a relational or event database.
- Session history is split between frontend local storage and backend JSON logs.

## Retrieval Architecture
The retrieval path is intentionally layered:

1. Correct typos in the query, using indexed document names as hints.
2. Expand the user query with the Groq LLM.
3. Run dense retrieval against Qdrant for each variation.
4. Run sparse retrieval against BM25 for each variation.
5. Fuse results with Reciprocal Rank Fusion.
6. Expand through the knowledge graph: follow `SIMILAR_TO` and shared-entity links in Neo4j from the top chunks to add related evidence from connected documents.
7. Limit the candidate pool.
8. Rerank candidates with a cross-encoder.
9. Pass top chunks to the generator LLM.
10. Return answer, citations, and a computed confidence score.

This is the key quality differentiator in the system.

## Observability Architecture
RAGNEX has two distinct observability paths:

- Query analytics:
  `workspace_history.json` and `insights_log.json` drive the Insights dashboard.
- Live runtime telemetry:
  middleware-backed rolling counters drive the Ops dashboard through `/metrics`.

This split is simple and effective for a single-node local deployment.

## Runtime Characteristics
### Strengths
- Clear separation of frontend and backend concerns.
- Good modular decomposition in backend services.
- Hybrid retrieval plus graph expansion is more capable than naive vector-only search.
- Filesystem artifacts make debugging and auditability easy.
- Local-first setup reduces operational overhead.

### Constraints
- Local Qdrant path prevents safe multi-instance backend scaling.
- Upload and analytics persistence are file-based, not transactional.
- The upload endpoint is implemented as SSE on the backend, while the current frontend simulates progress instead of consuming the stream.
- Document scoping in the workspace depends on UI state instead of an explicit always-visible document selector.
