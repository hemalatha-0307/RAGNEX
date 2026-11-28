import { useState, useRef } from 'react';
import { UploadCloud, File, CheckCircle, AlertCircle, Loader2, FileText, Check, Clock, Layers } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { cn } from '../lib/utils';

// Mock data for previously indexed documents
const MOCK_DOCS = [
  { id: 1, name: 'Q4_Financial_Report.pdf', chunks: 142, status: 'Indexed', time: '2 hours ago' },
  { id: 2, name: 'Employee_Handbook_2024.pdf', chunks: 89, status: 'Indexed', time: '1 day ago' },
  { id: 3, name: 'Architecture_System_Design.pdf', chunks: 315, status: 'Indexed', time: '3 days ago' },
];

export default function UploadPage() {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [docs, setDocs] = useState(MOCK_DOCS);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragging(true);
    } else if (e.type === 'dragleave') {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (selectedFile: File) => {
    if (selectedFile.type !== 'application/pdf') {
      setStatus('error');
      setMessage('Configuration Error: Only PDF files are supported.');
      return;
    }
    setFile(selectedFile);
    setStatus('idle');
    setMessage('');
  };

  const handleUpload = async () => {
    if (!file) return;
    
    setStatus('uploading');
    setMessage('Uploading and indexing document...');
    
    const formData = new FormData();
    formData.append('file', file);
    
    try {
      const response = await axios.post('http://localhost:8000/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setStatus('success');
      setMessage(`Successfully embedded ${response.data.chunks_indexed} document chunks.`);
      
      // Add to recent docs list
      setDocs(prev => [{
        id: Date.now(),
        name: file.name,
        chunks: response.data.chunks_indexed,
        status: 'Indexed',
        time: 'Just now'
      }, ...prev]);
      
      setTimeout(() => {
        setFile(null);
        setStatus('idle');
        setMessage('');
      }, 3000);
    } catch (err: any) {
      console.error(err);
      setStatus('error');
      setMessage(err.response?.data?.detail || 'An error occurred during vector embedding.');
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-5xl mx-auto w-full pt-8 pb-32 px-4">
      
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight text-white">Knowledge Base Setup</h2>
        <p className="text-gray-400">Ingest PDF documents to expand the vector database. The system automatically extracts, chunks, and creates dense embeddings using SentenceTransformers.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        
        {/* Left Column: Upload Zone */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "relative flex flex-col items-center justify-center p-12 rounded-3xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden",
              isDragging ? "border-primary-neon bg-primary-neon/10" : "border-white/20 bg-white/5 hover:border-primary-indigo hover:bg-white/10",
              status === 'success' ? "border-green-500 bg-green-500/10" : "",
              status === 'error' ? "border-red-500 bg-red-500/10" : ""
            )}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => status !== 'uploading' && fileInputRef.current?.click()}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleChange}
              accept=".pdf" 
              className="hidden"
            />

            <AnimatePresence mode="wait">
              {status === 'success' ? (
                <motion.div key="success" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-16 w-16 rounded-full bg-green-500/20 flex items-center justify-center text-green-400 mb-2">
                    <CheckCircle size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-white">Processing Complete</h3>
                  <p className="text-green-400 font-medium">{message}</p>
                </motion.div>
              ) : status === 'error' ? (
                <motion.div key="error" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-16 w-16 rounded-full bg-red-500/20 flex items-center justify-center text-red-400 mb-2">
                    <AlertCircle size={32} />
                  </div>
                  <h3 className="text-xl font-bold text-white">Ingestion Failed</h3>
                  <p className="text-red-400 font-medium">{message}</p>
                </motion.div>
              ) : file ? (
                <motion.div key="file" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-20 w-20 flex items-center justify-center rounded-2xl bg-gradient-primary shadow-glow mb-2">
                    <File size={40} className="text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-white px-8 truncate max-w-md">{file.name}</h3>
                  <p className="text-gray-400 font-medium font-mono">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                </motion.div>
              ) : (
                <motion.div key="idle" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-20 w-20 flex items-center justify-center rounded-2xl bg-white/5 border border-white/10 mb-2 group-hover:scale-110 transition-transform">
                    <UploadCloud size={40} className="text-gray-400 group-hover:text-primary-neon transition-colors" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Drag & Drop PDF</h3>
                  <p className="text-gray-400 font-medium">Click to browse or drop your file here</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Upload Progress Bar (Fake animation while uploading) */}
            {status === 'uploading' && (
              <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-white/10 overflow-hidden">
                <motion.div 
                  initial={{ width: "0%" }}
                  animate={{ width: "90%" }}
                  transition={{ duration: 10, ease: "easeOut" }}
                  className="h-full bg-gradient-to-r from-primary-indigo to-primary-neon"
                />
              </div>
            )}
          </motion.div>

          <div className="flex justify-between items-center bg-white/5 border border-white/10 rounded-2xl p-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-white">Production Cluster</span>
              <span className="text-xs text-gray-400">Targeting: Qdrant Index - ms-marco-MiniLM</span>
            </div>
            <button 
              onClick={handleUpload}
              disabled={!file || status === 'uploading' || status === 'success'}
              className="btn-primary"
            >
              {status === 'uploading' ? (
                <><Loader2 size={18} className="animate-spin" /> Ingesting...</>
              ) : 'Run Pipeline'}
            </button>
          </div>
        </div>

        {/* Right Column: Indexed Documents */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg font-bold text-white">Indexed Sources</h3>
            <span className="text-xs font-semibold px-2.5 py-1 bg-white/10 rounded-full text-gray-300">Total: {docs.length}</span>
          </div>

          <div className="flex flex-col gap-3">
            <AnimatePresence>
              {docs.map((doc, idx) => (
                <motion.div 
                  key={doc.id}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="flex items-start gap-4 p-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                >
                  <div className="shrink-0 mt-0.5">
                    <div className="h-10 w-10 rounded-xl bg-primary-neon/10 border border-primary-neon/20 flex flex-col items-center justify-center">
                      <FileText size={18} className="text-primary-neon" />
                    </div>
                  </div>
                  
                  <div className="flex flex-col flex-1 min-w-0">
                    <span className="text-sm font-semibold text-white truncate mb-1">{doc.name}</span>
                    <div className="flex items-center gap-3 text-xs text-gray-400">
                      <div className="flex items-center gap-1">
                        <Layers size={12} className="text-gray-500" />
                        <span>{doc.chunks} chunks</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock size={12} className="text-gray-500" />
                        <span>{doc.time}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="shrink-0 flex items-center justify-center">
                    <div className="h-6 w-6 rounded-full bg-green-500/20 flex items-center justify-center">
                      <Check size={12} className="text-green-500" strokeWidth={3} />
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

      </div>
    </div>
  );
}
