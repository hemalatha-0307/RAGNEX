"""
chunking_service.py
────────────────────────────────────────────────────────────────────────────────
Production-grade chunking layer — token-aware upgrade (v2).

Changes from v1 (character-based):
  1. Token-aware splitting   — RecursiveCharacterTextSplitter.from_tiktoken_encoder
                               splits by TOKEN COUNT (cl100k_base / GPT-4 family),
                               not raw character length.
                               chunk_size = 140 tokens, overlap = 20 tokens.
  2. Actual token counts     — estimated_tokens is now the REAL tiktoken length of
                               each chunk, not the word × 1.3 approximation.
  3. Tail-chunk merge        — unchanged logic; threshold still 70 tokens, but now
                               compared against real token counts.

Unchanged:
  - Separator cascade:  \\n\\n → \\n → . → space → ""
  - add_start_index=True  (real char offsets from LangChain)
  - Validation pass: normalize, min-length drop, dedup
  - All output fields: chunk_id, start_index, end_index,
    estimated_tokens, total_chunks
"""

import re
import tiktoken
from langchain_text_splitters import RecursiveCharacterTextSplitter
from models.pipeline_models import DocumentChunks, ChunkMeta

# ─── Tokenizer ────────────────────────────────────────────────────────────────
# cl100k_base = GPT-4 / text-embedding-3 family tokenizer
_ENCODING_NAME: str = "cl100k_base"
_ENCODER = tiktoken.get_encoding(_ENCODING_NAME)

# ─── Tuning constants ─────────────────────────────────────────────────────────
_CHUNK_SIZE_TOKENS: int   = 140   # max tokens per chunk
_CHUNK_OVERLAP_TOKENS: int = 20   # token overlap between adjacent chunks
_MIN_CHUNK_CHARS: int      = 40   # discard stray lines shorter than this (chars)
_TAIL_MERGE_THRESHOLD: int = 70   # merge final chunk if it has fewer tokens than this


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _normalize_whitespace(text: str) -> str:
    """
    Collapse internal whitespace noise while preserving paragraph intent.
    - 3+ consecutive newlines → 2 (one blank line max)
    - Tabs / multiple spaces per line → single space
    - Strip leading/trailing whitespace
    """
    text = re.sub(r'\n{3,}', '\n\n', text)      # excessive blank lines
    text = re.sub(r'[ \t]{2,}', ' ', text)       # tabs / double-spaces
    return text.strip()


def _count_tokens(text: str) -> int:
    """Return the ACTUAL tiktoken token count for *text*."""
    return len(_ENCODER.encode(text))


def _validate_chunks(
    raw_pairs: list[tuple[str, int]],
) -> list[tuple[str, int]]:
    """
    Validation pass over (text, start_index) pairs extracted from LangChain.

    Steps (in order):
      1. Normalize whitespace per chunk
      2. Drop chunks shorter than _MIN_CHUNK_CHARS  (noise / header fragments)
      3. Remove exact-duplicate chunks that can arise from very aggressive overlap
      4. Return cleaned list in original document order

    Overlap boundary consistency is maintained because:
      - We do NOT alter start_index values (they are sourced from the splitter)
      - We only REMOVE chunks, never merge or reorder them
    """
    seen_norms: set[str] = set()
    validated: list[tuple[str, int]] = []

    for text, start in raw_pairs:
        # Step 1 — normalize
        text = _normalize_whitespace(text)

        # Step 2 — minimum useful size
        if len(text) < _MIN_CHUNK_CHARS:
            continue

        # Step 3 — deduplicate (case-insensitive exact match)
        key = text.lower()
        if key in seen_norms:
            continue
        seen_norms.add(key)

        validated.append((text, start))

    return validated


# ─── Public API ───────────────────────────────────────────────────────────────

def generate_chunks(
    text: str,
    document_id: str,
    chunk_size: int = _CHUNK_SIZE_TOKENS,
    overlap: int = _CHUNK_OVERLAP_TOKENS,
) -> DocumentChunks:
    """
    Split *text* into validated, metadata-enriched chunks using token-aware splitting.

    Args:
        text:          Clean extracted text from the document.
        document_id:   Unique document identifier (used in the output model).
        chunk_size:    Maximum TOKENS per chunk (default 140).
        overlap:       TOKEN overlap between consecutive chunks (default 20).

    Returns:
        DocumentChunks with validated ChunkMeta objects, each carrying:
          - chunk_id        : 1-based sequential ID within this document
          - text            : validated, whitespace-normalised chunk content
          - start_index     : actual character offset in the source text
          - end_index       : start_index + len(text) after normalisation
          - estimated_tokens: ACTUAL tiktoken token count (not an approximation)
    """
    # ── 1. Build token-aware splitter ────────────────────────────────────────
    #   from_tiktoken_encoder uses cl100k_base to measure chunk size in tokens,
    #   not characters.  add_start_index=True preserves real char offsets.
    splitter = RecursiveCharacterTextSplitter.from_tiktoken_encoder(
        encoding_name=_ENCODING_NAME,
        chunk_size=chunk_size,
        chunk_overlap=overlap,
        separators=["\n\n", "\n", ".", " ", ""],
        add_start_index=True,
    )

    docs = splitter.create_documents([text])

    # ── 2. Extract (text, real_start_offset) pairs ───────────────────────────
    raw_pairs: list[tuple[str, int]] = [
        (doc.page_content, doc.metadata.get("start_index", 0))
        for doc in docs
    ]

    # ── 3. Validation pass ───────────────────────────────────────────────────
    validated = _validate_chunks(raw_pairs)

    # ── 4. Build ChunkMeta objects with REAL token counts ───────────────────
    chunks_meta: list[ChunkMeta] = []
    for i, (chunk_text, start) in enumerate(validated):
        chunks_meta.append(
            ChunkMeta(
                chunk_id=i + 1,
                text=chunk_text,
                start_index=start,
                end_index=start + len(chunk_text),
                estimated_tokens=_count_tokens(chunk_text),   # ← actual, not approximated
            )
        )

    # ── 5. Final Tail-Chunk Check ────────────────────────────────────────────
    #   If the last chunk is too small (< _TAIL_MERGE_THRESHOLD tokens),
    #   merge it into the previous chunk to avoid orphan micro-chunks.
    if len(chunks_meta) >= 2:
        if chunks_meta[-1].estimated_tokens < _TAIL_MERGE_THRESHOLD:
            last_chunk = chunks_meta.pop()
            prev_chunk = chunks_meta[-1]

            prev_chunk.text = prev_chunk.text + "\n" + last_chunk.text
            prev_chunk.end_index = last_chunk.end_index
            # Re-count tokens on the merged text for accuracy
            prev_chunk.estimated_tokens = _count_tokens(prev_chunk.text)

    return DocumentChunks(
        document_id=document_id,
        chunk_size=chunk_size,
        overlap=overlap,
        total_chunks=len(chunks_meta),
        chunks=chunks_meta,
    )
