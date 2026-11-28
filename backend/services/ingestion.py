import re
import fitz  # PyMuPDF
from typing import List, Dict, Any
from langchain_text_splitters import RecursiveCharacterTextSplitter

from services.store import document_store

def clean_text(text: str) -> str:
    # Remove extra spaces, newlines, and unwanted characters
    text = re.sub(r'\n+', '\n', text)
    text = re.sub(r'\s{2,}', ' ', text)
    return text.strip()

def process_and_index_pdf(file_path: str, source_name: str):
    doc = fitz.open(file_path)
    
    chunks = []
    metadata = []
    
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=50,
        separators=["\n\n", "\n", ".", " ", ""]
    )
    
    for page_num in range(len(doc)):
        page = doc[page_num]
        text = clean_text(page.get_text("text"))
        
        if not text:
            continue
            
        page_chunks = text_splitter.split_text(text)
        for i, chunk in enumerate(page_chunks):
            chunks.append(chunk)
            metadata.append({
                "source": source_name,
                "page": page_num + 1,
                "chunk_index": i
            })
            
    doc.close()
    
    if chunks:
        document_store.add_documents(chunks, metadata)
        return len(chunks)
    return 0
