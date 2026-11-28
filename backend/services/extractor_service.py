import os
import fitz  # PyMuPDF
import docx
import pandas as pd
import re

def clean_text(text: str) -> str:
    # Remove extra spaces, newlines, and unwanted characters
    text = re.sub(r'\n+', '\n', text)
    text = re.sub(r'\s{2,}', ' ', text)
    return text.strip()

def extract_text(file_path: str, ext: str) -> str:
    ext = ext.lower()
    text = ""
    
    if ext == ".pdf":
        doc = fitz.open(file_path)
        for page in doc:
            text += page.get_text("text") + "\n"
        doc.close()
    elif ext == ".docx":
        doc = docx.Document(file_path)
        for para in doc.paragraphs:
            text += para.text + "\n"
    elif ext == ".csv":
        df = pd.read_csv(file_path)
        text = df.to_string()
    elif ext == ".txt":
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            text = f.read()
    else:
        raise ValueError(f"Unsupported file type: {ext}")
        
    return clean_text(text)
