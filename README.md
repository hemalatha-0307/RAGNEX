# RAGNEX

**A retrieval-augmented generation platform built to give answers you can check.**

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white) ![Neo4j](https://img.shields.io/badge/Neo4j-4581C3?logo=neo4j&logoColor=white) ![Qdrant](https://img.shields.io/badge/Qdrant-DC244C?logo=qdrant&logoColor=white) ![Groq](https://img.shields.io/badge/Groq-F55036?logoColor=white) ![Hugging Face](https://img.shields.io/badge/Hugging_Face-FFD21E?logo=huggingface&logoColor=black)

Every answer comes with its sources and a confidence score, and retrieval keeps working when one search method misses.

Most RAG demos run one vector search and hope the right chunk comes back. RAGNEX layers several retrieval methods, fuses them, reranks the result, and shows exactly where each answer came from. On top of that, it builds a **knowledge graph** of every document, so it knows how documents relate to each other, not just what each one says.

🏆 **1st place, Synthetix 4.0 (VIT Chennai), out of 350+ teams.** Hybrid RAG (vector + graph database) with verified citations.

## 📸 Screenshots

<p align="center"><b>Workspace: answers with citations and an evidence rail</b><br/><img src="docs/screenshots/2_workspace.jpg" alt="Workspace with cited answer" width="100%"/></p>

| Ingestion pipeline | Insights dashboard |
|---|---|
| ![Ingestion pipeline](docs/screenshots/1_pipeline.jpg) | ![Insights dashboard](docs/screenshots/3_insights.jpg) |

---

## ⚙️ How it works

```mermaid
%%{init: {'theme':'base','themeVariables':{'lineColor':'#9AA5B1','fontFamily':'Inter, sans-serif','clusterBkg':'#FAFBFC','clusterBorder':'#D8DEE4'},'flowchart':{'nodeSpacing':18,'rankSpacing':34,'curve':'basis'}}}%%
flowchart LR
    subgraph ING["📥 Ingestion"]
      direction LR
      UP([Upload PDF / DOCX / CSV / TXT]):::user --> EX[Extract]:::ing --> CH[Token-aware<br/>chunking]:::ing --> EM[Embed]:::ing
      CH --> KG[(Neo4j<br/>knowledge graph)]:::store
    end
    subgraph QRY["💬 Question"]
      direction LR
      U([User question]):::user --> QC[Query correction]:::llm --> QE[Query expansion<br/>3 variations]:::llm
    end
    subgraph SRCH["🔍 Hybrid search"]
      direction TB
      D[Dense search<br/>Qdrant]:::ret
      S[Sparse search<br/>BM25]:::ret
      GE[🕸️ Graph expansion<br/>Neo4j links]:::store
    end
    subgraph ANS["✅ Answer"]
      direction TB
      F[Reciprocal Rank<br/>Fusion]:::fuse --> R[Cross-encoder<br/>rerank]:::fuse --> G[Answer generation<br/>Groq LLM]:::llm --> A([Answer + citations<br/>+ confidence]):::out
    end
    ING -- indexes --> SRCH
    QRY -- queries --> SRCH
    SRCH --> ANS

    classDef user fill:#FDE2E4,stroke:#F4A6AE,color:#333
    classDef llm fill:#E2ECFD,stroke:#A7C4F2,color:#333
    classDef ret fill:#E3F6EC,stroke:#9ED9B8,color:#333
    classDef fuse fill:#FFF4DC,stroke:#F2D28B,color:#333
    classDef ing fill:#EFE7FB,stroke:#C6B1EE,color:#333
    classDef store fill:#E6F4F8,stroke:#9CCFDD,color:#333
    classDef out fill:#E3F6EC,stroke:#7CC79F,color:#333
```

### 🔍 Retrieval pipeline
1. **Query correction:** fixes typos using the names of the indexed documents as hints.
2. **Query expansion:** the LLM writes 3 alternative phrasings of the question.
3. **Hybrid search:** dense (semantic) search in Qdrant plus sparse (keyword) search with BM25, run for every phrasing.
4. **Graph expansion:** from the top chunks, follows `SIMILAR_TO` and shared-entity links in Neo4j to add related evidence from connected documents.
5. **Reciprocal Rank Fusion:** merges all the ranked lists without depending on any one scoring scale.
6. **Cross-encoder reranking:** `ms-marco-MiniLM-L-6-v2` scores each query–chunk pair to set the final order.
7. **Grounded generation:** the LLM answers only from the top chunks and returns citations and a confidence score.

### 💡 Why hybrid
Semantic search alone misses exact terms: table values, IDs, product names. Keyword search alone misses paraphrases. Running both and fusing them closes each other's blind spots.

---

## 🕸️ The knowledge graph: how documents relate to each other

Vector search treats every chunk as an isolated piece of text. It can tell you a chunk *looks like* your question, but not that a battery report and an EV-policy document talk about the same supplier. RAGNEX builds a **Neo4j knowledge graph** of every uploaded document so those connections are explicit.

**📥 What happens when a document is uploaded:**
1. A `Document` node is created, and each chunk becomes a `Chunk` node linked by `HAS_CHUNK`.
2. An LLM reads every chunk and extracts **entities** (people, organisations, products, machines, metrics, places, events) and the **relationships** between them.
3. Entities are merged across the whole corpus (`name + type` key). "Tesla" in one file and "Tesla" in another become one node that tracks how often it's mentioned.
4. Relationships are stored as `RELATED_TO` edges with their type, the sentence they came from, and a weight that grows each time the link is seen again.
5. After each upload, the graph links the corpus together:
   - `SHARES_ENTITIES` connects **documents** that mention 2+ of the same entities.
   - `SIMILAR_TO` connects **chunks from different documents** that talk about the same entities.

```mermaid
%%{init: {'theme':'base','themeVariables':{'lineColor':'#9AA5B1','fontFamily':'Inter, sans-serif'}}}%%
flowchart LR
    D1[Document A]:::doc -- HAS_CHUNK --> C1[Chunk]:::chunk
    D2[Document B]:::doc -- HAS_CHUNK --> C2[Chunk]:::chunk
    C1 -- MENTIONS --> E1((Entity)):::ent
    C2 -- MENTIONS --> E1
    E1 -- RELATED_TO --> E2((Entity)):::ent
    C1 <-. SIMILAR_TO .-> C2
    D1 <-. SHARES_ENTITIES .-> D2

    classDef doc fill:#FDE2E4,stroke:#F4A6AE,color:#333
    classDef chunk fill:#E2ECFD,stroke:#A7C4F2,color:#333
    classDef ent fill:#FFF4DC,stroke:#F2D28B,color:#333
```

**🎯 Why it matters:** the system knows which documents are connected, through which entities, and how strongly. This is the cross-document view that plain vector RAG doesn't have, and it's browsable in the **Knowledge Graph** page and through the `/graph` API.

**🔗 Graph-aware retrieval:** after hybrid search finds the top chunks, RAGNEX follows their `SIMILAR_TO` and shared-entity links in Neo4j to pull in related evidence from other documents before reranking. Answers can draw on connected documents, not just the closest text match.

Graph sync runs as a background task, so uploads stay fast. Unique constraints and indexes on documents, chunks and entities keep merges cheap as the corpus grows.

---

## ✨ Features
- **Document ingestion:** PDF, DOCX, CSV and TXT, with each stage's output saved (raw → extracted → chunks → embeddings) so it can be inspected and debugged.
- **Knowledge graph:** LLM entity and relationship extraction into Neo4j, used during retrieval to bring in evidence from connected documents, with a graph explorer in the UI.
- **Workspace:** chat over all documents or a single one, with an evidence panel for every answer.
- **Insights dashboard:** retrieval quality, dense vs sparse vs hybrid hit breakdown, chunk quality, and per-document contribution.
- **Ops dashboard:** live request count, error and latency telemetry from `/metrics`.
- **Evaluation:** RAGAS evaluation script, plus a GitHub Actions workflow that builds the frontend and checks the backend on every push.
- **Self-cleaning index:** a file watcher removes a deleted document's artifacts and index entries.

## 🛠️ Tech stack
| Layer | Tools |
|---|---|
| Backend | Python, FastAPI, Uvicorn |
| Retrieval | Qdrant, BM25 (`rank-bm25`), SentenceTransformers (`bge-base-en-v1.5`), cross-encoder reranker |
| LLM | Groq (`llama-3.1-8b-instant`) |
| Graph | Neo4j |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Recharts |
| Eval / CI | RAGAS, GitHub Actions |

---

## 🚀 Run it locally

**Requirements:** Python 3.10+, Node 18+, a [Groq API key](https://console.groq.com), and optionally Neo4j for the knowledge graph.

```bash
# Backend
cd backend
python -m venv venv
venv\Scripts\activate          # Windows  (macOS/Linux: source venv/bin/activate)
pip install -r requirements.txt
cp .env.example .env           # then add your own keys
uvicorn main:app --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev                    # http://localhost:5173
```

> The login screen uses demo accounts defined in `frontend/src/pages/Login.tsx`. It's a UI role switch (admin / user), not real authentication.

## 🔌 API
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/upload` | Ingest a document (streams pipeline progress as SSE) |
| `POST` | `/ask` | Ask a question → answer, citations, confidence |
| `GET` | `/insights/*` | Retrieval quality, trends, document stats |
| `GET` | `/graph/*` | Knowledge-graph health, stats, subgraph |
| `GET` | `/health`, `/metrics` | Health check and live telemetry |

## 📁 Project structure
```
backend/
  api/        route modules (upload, insights, workspace, graph)
  services/   chunking, embedding, retrieval, generation, storage, observer
  graph/      Neo4j connection, schema, entity extraction, sync
  scripts/    RAGAS evaluation
frontend/
  src/pages/  Overview, Pipeline, Workspace, Insights, Knowledge Graph, Ops, Eval
docs/         architecture, system design, backend and frontend notes
```

## 📐 Design notes and known limits
Full write-ups are in [`docs/architecture.md`](docs/architecture.md) and [`docs/system-design.md`](docs/system-design.md).
- Qdrant runs in local embedded mode, so it's single-instance. Scaling out means moving to Qdrant server.
- Analytics and history are stored as JSON files, which works for a single instance but not for many concurrent users.
- The confidence score is a heuristic (reranker score + similarity + source dominance), not a calibrated model.

---

## 👩‍💻 Author
**Hemalatha M**  
*I build AI that people rely on, and the systems that keep it honest.*

[GitHub](https://github.com/hemalatha-0307) · [LinkedIn](https://www.linkedin.com/in/hemalatha-m07)
