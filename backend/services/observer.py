import os
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from services.store import document_store

class UploadsHandler(FileSystemEventHandler):
    def on_deleted(self, event):
        if event.is_directory:
            return
            
        filepath = event.src_path
        filename = os.path.basename(filepath)
        
        name_part, ext = os.path.splitext(filename)
        prefix = name_part
        parts = prefix.split("_")
        
        # format: YYYYMMDD_HHMMSS_original_filename_uuid
        if len(parts) >= 4:
            original_filename_no_ext = "_".join(parts[2:-1])
            original_source = f"{original_filename_no_ext}{ext}"
            
            # Cascade delete filesystem artifacts
            # 1. extracted text
            ext_path = os.path.join("uploads", "extracted", f"{prefix}.txt")
            if os.path.exists(ext_path):
                try:
                    os.remove(ext_path)
                except Exception:
                    pass
            
            # 2. chunks
            chunks_path = os.path.join("uploads", "chunks", f"{prefix}_chunks.json")
            if os.path.exists(chunks_path):
                try:
                    os.remove(chunks_path)
                except Exception:
                    pass
            
            # 3. embeddings metadata
            embed_path = os.path.join("uploads", "embeddings", f"{prefix}_embeddings.json")
            if os.path.exists(embed_path):
                try:
                    os.remove(embed_path)
                except Exception:
                    pass
            
            # Remove from Vector Store (Qdrant & BM25)
            document_store.delete_document(original_source)

_observer = None

def start_observer():
    global _observer
    if _observer is None:
        path = os.path.join("uploads", "raw")
        os.makedirs(path, exist_ok=True)
        event_handler = UploadsHandler()
        _observer = Observer()
        _observer.schedule(event_handler, path, recursive=False)
        _observer.start()

def stop_observer():
    global _observer
    if _observer is not None:
        _observer.stop()
        _observer.join()
        _observer = None
