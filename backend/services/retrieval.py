from typing import List, Dict, Any, Tuple
from groq import Groq
from sentence_transformers import CrossEncoder

from services.store import document_store
from core.config import settings

groq_client = Groq(api_key=settings.GROQ_API_KEY)
reranker = CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2', max_length=512)

def correct_query(query: str) -> str:
    """Fix typos and spelling errors in the user query before retrieval."""
    
    # Extract unique base names from corpus to guide the LLM
    available_docs = list(set([doc.get("source", "") for doc in document_store.corpus if doc.get("source")]))
    context_hint = ""
    if available_docs:
        # Clean up names for the prompt (e.g., remove extensions and uuid-like strings if possible)
        clean_names = [d.replace(".pdf", "").replace(".docx", "").replace(".csv", "").replace("_", " ") for d in available_docs[:20]]
    prompt = f"""You are an expert spelling and grammar checker. Your only job is to fix typos, spelling mistakes, and grammatical errors in the user's query.

[CONTEXT HINT]
The user is querying a repository with documents related to these topics: {', '.join(clean_names) if available_docs else 'general information'}.
If a typo resembles a word from these topics, favor that word (e.g., 'solr' -> 'solar').

[RULES]
1. Return ONLY the corrected query.
2. DO NOT include any explanations.
3. DO NOT include quotes.
4. DO NOT add any extra information from the context hint to the query. Just fix the typos.
5. If the query is already correct, return it exactly as is.

[USER QUERY]
{query}"""
    try:
        response = groq_client.chat.completions.create(
            model=settings.MODEL_NAME,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.0,
            max_tokens=100
        )
        corrected = response.choices[0].message.content.strip().strip('"').strip("'")
        print(f"[Query Correction] '{query}' → '{corrected}'")
        return corrected if corrected else query
    except Exception as e:
        print(f"Query correction failed, using original: {e}")
        return query

def generate_query_variations(query: str) -> List[str]:
    prompt = f"""You are an AI assistant tasked with generating 3 different search queries to improve retrieval for the given user query.
    Return ONLY the 3 queries separated by newlines, with no additional text or numbering.
    Original query: {query}"""
    
    try:
        response = groq_client.chat.completions.create(
            model=settings.MODEL_NAME,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            max_tokens=150
        )
        variations = response.choices[0].message.content.strip().split('\n')
        # Clean up variations
        variations = [v.strip("- 1234567890.") for v in variations if v.strip()]
        return [query] + variations[:3]
    except Exception as e:
        print(f"Query expansion failed: {e}")
        return [query]

def reciprocal_rank_fusion(dense_results: List[List[Dict]], sparse_results: List[List[Dict]], k: int = 60) -> Tuple[List[Dict], Dict]:
    rrf_scores = {}
    doc_map = {}
    
    # Insights: track origins
    dense_ids = set()
    sparse_ids = set()
    
    # Define "Top-10" intersection for Insights overlap metric
    # We take the first list from variations (usually the original query) or flatten and take top 10
    flat_dense_top10 = [doc.get("id", doc.get("text")) for res in dense_results for doc in res[:10]]
    flat_sparse_top10 = [doc.get("id", doc.get("text")) for res in sparse_results for doc in res[:10]]
    overlap_ids = set(flat_dense_top10) & set(flat_sparse_top10)
    
    # Process Dense Results
    for rank_list in dense_results:
        for rank, doc in enumerate(rank_list):
            doc_id = doc.get("id", doc.get("text"))
            dense_ids.add(doc_id)
            if doc_id not in rrf_scores:
                rrf_scores[doc_id] = 0.0
                doc_map[doc_id] = doc.copy()
                doc_map[doc_id]["retrieval_origin"] = "dense"
            else:
                doc_map[doc_id]["retrieval_origin"] = "hybrid"
            rrf_scores[doc_id] += 1.0 / (k + rank + 1)

    # Process Sparse Results
    for rank_list in sparse_results:
        for rank, doc in enumerate(rank_list):
            doc_id = doc.get("id", doc.get("text"))
            sparse_ids.add(doc_id)
            if doc_id not in rrf_scores:
                rrf_scores[doc_id] = 0.0
                doc_map[doc_id] = doc.copy()
                doc_map[doc_id]["retrieval_origin"] = "sparse"
            else:
                doc_map[doc_id]["retrieval_origin"] = "hybrid"
            rrf_scores[doc_id] += 1.0 / (k + rank + 1)
            
    # Sort docs by RRF score
    sorted_docs = sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True)
    fused_results = [doc_map[doc_id] for doc_id, score in sorted_docs]
    
    # Pack distribution metadata
    metadata = {
        "dense_hits": len(dense_ids),
        "sparse_hits": len(sparse_ids),
        "hybrid_overlap": len(overlap_ids),
        "total_fused": len(fused_results)
    }
    
    return fused_results, metadata

def hybrid_search(query: str, top_k: int = 5, filter_source: str = None) -> Tuple[List[Dict], Dict]:
    # Step 1: Correct typos/spelling errors before any retrieval
    query = correct_query(query)
    queries = generate_query_variations(query)
    
    all_dense_results = []
    all_sparse_results = []
    
    for q in queries:
        all_dense_results.append(document_store.search_dense(q, limit=10, filter_source=filter_source))
        all_sparse_results.append(document_store.search_sparse(q, limit=10, filter_source=filter_source))
        
    fused_results, retrieval_metadata = reciprocal_rank_fusion(all_dense_results, all_sparse_results)
    
    if not fused_results:
        return [], {"dense_hits": 0, "sparse_hits": 0, "hybrid_overlap": 0, "total_fused": 0}
        
    # OPTIMIZATION: Limit reranker candidate pool (latency improvement)
    fused_results = fused_results[:20]
        
    # Reranking using Cross-Encoder
    corpus_texts = [doc["text"] for doc in fused_results]
    pairs = [[query, text] for text in corpus_texts]
    
    scores = reranker.predict(pairs)
    
    for i, doc in enumerate(fused_results):
        doc["rerank_score"] = float(scores[i])
        
    # Sort by rerank score
    fused_results.sort(key=lambda x: x["rerank_score"], reverse=True)
    
    # Return top_k unique results based on text to remove duplicates
    seen = set()
    final_results = []
    for doc in fused_results:
        if doc["text"] not in seen:
            seen.add(doc["text"])
            final_results.append(doc)
            if len(final_results) >= top_k:
                break
                
    return final_results, retrieval_metadata

