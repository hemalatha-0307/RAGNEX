import os
import uuid
import pickle
from typing import List, Dict, Any, Tuple
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, VectorParams, PointStruct, Filter, FieldCondition, MatchValue
from sentence_transformers import SentenceTransformer
from rank_bm25 import BM25Okapi

from core.config import settings

class DocumentStore:
    def __init__(self):
        # Dense Model
        self.encoder = SentenceTransformer(settings.EMBEDDING_MODEL)
        self.vector_size = self.encoder.get_sentence_embedding_dimension()
        
        # Qdrant Client
        os.makedirs(settings.QDRANT_PATH, exist_ok=True)
        self.qdrant = QdrantClient(path=settings.QDRANT_PATH)
        self.collection_name = "documents"
        
        # Initialize Qdrant Collection
        try:
            col_info = self.qdrant.get_collection(self.collection_name)
            
            # Compatibility handling: verify dimension
            vectors_config = col_info.config.params.vectors
            existing_size = getattr(vectors_config, "size", None)
            
            if existing_size and existing_size != self.vector_size:
                print("Embedding model dimension changed.")
                print("Recreating Qdrant collection for compatibility.")
                self.qdrant.delete_collection(self.collection_name)
                raise ValueError("Dimension mismatch")
                
        except Exception:
            self.qdrant.create_collection(
                collection_name=self.collection_name,
                vectors_config=VectorParams(size=self.vector_size, distance=Distance.COSINE)
            )
        
        # BM25 State
        self.bm25 = None
        self.corpus: List[Dict[str, Any]] = []
        self._load_bm25()

    def _load_bm25(self):
        bm25_path = os.path.join(settings.QDRANT_PATH, "bm25.pkl")
        corpus_path = os.path.join(settings.QDRANT_PATH, "corpus.pkl")
        if os.path.exists(bm25_path) and os.path.exists(corpus_path):
            with open(bm25_path, "rb") as f:
                self.bm25 = pickle.load(f)
            with open(corpus_path, "rb") as f:
                self.corpus = pickle.load(f)

    def _save_bm25(self):
        with open(os.path.join(settings.QDRANT_PATH, "bm25.pkl"), "wb") as f:
            pickle.dump(self.bm25, f)
        with open(os.path.join(settings.QDRANT_PATH, "corpus.pkl"), "wb") as f:
            pickle.dump(self.corpus, f)

    def add_documents(self, chunks: List[str], metadata: List[Dict[str, Any]], embeddings: List[List[float]] = None):
        if not chunks:
            return

        points = []
        if embeddings is None:
            embeddings = self.encoder.encode(chunks).tolist()
        
        for chunk, emb, meta in zip(chunks, embeddings, metadata):
            doc_id = str(uuid.uuid4())
            meta["text"] = chunk
            # Qdrant Point
            points.append(
                PointStruct(
                    id=doc_id,
                    vector=emb,
                    payload=meta
                )
            )
            # BM25 Corpus Element
            doc_record = {"id": doc_id, "text": chunk, **meta}
            self.corpus.append(doc_record)

        # Update Qdrant
        self.qdrant.upsert(
            collection_name=self.collection_name,
            points=points
        )
        
        # Update BM25
        tokenized_corpus = [doc["text"].lower().split(" ") for doc in self.corpus]
        self.bm25 = BM25Okapi(tokenized_corpus)
        self._save_bm25()

    def search_dense(self, query: str, limit: int = 5, filter_source: str = None) -> List[Dict[str, Any]]:
        query_vector = self.encoder.encode(query).tolist()
        
        qdrant_filter = None
        if filter_source:
            qdrant_filter = Filter(
                must=[
                    FieldCondition(
                        key="source",
                        match=MatchValue(value=filter_source)
                    )
                ]
            )
            
        results = self.qdrant.query_points(
            collection_name=self.collection_name,
            query=query_vector,
            query_filter=qdrant_filter,
            limit=limit
        )
        docs = []
        for res in results.points:
            doc = res.payload.copy() if res.payload else {}
            doc["id"] = str(res.id)
            doc["similarity"] = res.score
            docs.append(doc)
        return docs

    def search_sparse(self, query: str, limit: int = 5, filter_source: str = None) -> List[Dict[str, Any]]:
        if not self.bm25:
            return []
            
        target_corpus = self.corpus
        target_bm25 = self.bm25
        
        if filter_source:
            target_corpus = [doc for doc in self.corpus if doc.get("source") == filter_source]
            if not target_corpus:
                return []
            tokenized_corpus = [doc["text"].lower().split(" ") for doc in target_corpus]
            target_bm25 = BM25Okapi(tokenized_corpus)
            
        tokenized_query = query.lower().split(" ")
        scores = target_bm25.get_scores(tokenized_query)
        top_n = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)[:limit]
        return [target_corpus[i] for i in top_n if scores[i] > 0]

    def delete_document(self, source: str):
        # Delete from Qdrant
        self.qdrant.delete(
            collection_name=self.collection_name,
            points_selector=Filter(
                must=[
                    FieldCondition(
                        key="source",
                        match=MatchValue(value=source)
                    )
                ]
            )
        )
        
        # Delete from BM25 corpus
        filtered_corpus = [doc for doc in self.corpus if doc.get("source") != source]
        
        # Rebuild BM25 if corpus changed
        if len(filtered_corpus) != len(self.corpus):
            self.corpus = filtered_corpus
            if self.corpus:
                tokenized_corpus = [doc["text"].lower().split(" ") for doc in self.corpus]
                self.bm25 = BM25Okapi(tokenized_corpus)
            else:
                self.bm25 = None
            self._save_bm25()

document_store = DocumentStore()
