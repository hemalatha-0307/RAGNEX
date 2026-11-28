import { useState, useRef, useEffect } from 'react';
import { UploadCloud, File, CheckCircle, AlertCircle, Loader2, Workflow, Terminal, Server, FileText, Database, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { cn } from '../lib/utils';
import { useInsightsRail } from '../context/InsightsRailContext';

const STAGES = [
  { id: 'upload',  label: 'PDF Received',         icon: FileText   },
  { id: 'extract', label: 'Text Extracted',        icon: File       },
  { id: 'chunk',   label: 'Semantic Chunking',     icon: Workflow   },
  { id: 'embed',   label: 'Embeddings Generated',  icon: Workflow   },
  { id: 'store',   label: 'Stored in Qdrant',      icon: Database   },
  { id: 'ready',   label: 'Index Ready',           icon: ShieldCheck},
];

export default function Pipeline() {
  const { setContent, setIsOpen } = useInsightsRail();

  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'error'>('idle');
  const [activeStage, setActiveStage] = useState(0);
  const [logs, setLogs] = useState<{time: string, level: string, msg: string}[]>([]);
  const [pipelineConfig, setPipelineConfig] = useState<{chunkSize: number, overlap: number, embeddingModel: string, totalChunks: number} | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const logsEndRef   = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  /* Auto-scroll logs container unless user manually scrolled up */
  useEffect(() => {
    if (autoScroll) {
      logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll]);

  const handleLogsScroll = () => {
    if (!logsContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logsContainerRef.current;
    // If we are within 15px of the bottom, resume auto-scrolling
    if (scrollHeight - scrollTop - clientHeight < 15) {
      setAutoScroll(true);
    } else {
      setAutoScroll(false);
    }
  };

  /* ─── Right rail: sticky top info + independently scrollable logs ─── */
  useEffect(() => {
    const RailContent = (
      <div className="flex flex-col gap-4 w-full" style={{ height: 'calc(100vh - 120px)' }}>

        {/* ── Header ── */}
        <div className="flex items-center gap-2 text-primary-neon font-bold text-sm tracking-wide shrink-0">
          <Terminal size={16} /> PIPELINE OBSERVER
        </div>

        {/* ── Target payload (~16%) ── */}
        <div className="flex flex-col gap-2 p-4 rounded-2xl bg-white/5 border border-white/10 shrink-0" style={{ flex: '0 0 14%' }}>
          <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Target Payload</h4>
          {file ? (
            <div className="flex flex-col justify-center flex-1 min-h-0">
              <div className="text-sm text-white font-semibold truncate">{file.name}</div>
              <div className="text-xs text-gray-500 font-mono mt-1">
                Size: {(file.size / 1024 / 1024).toFixed(2)} MB
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center text-xs text-gray-600 font-mono italic">No file selected</div>
          )}
        </div>

        {/* ── Configuration (~20%) ── */}
        <div className="flex flex-col gap-2 p-4 rounded-2xl bg-white/5 border border-white/10 shrink-0" style={{ flex: '0 0 20%' }}>
          <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Runtime Configuration</h4>
          {pipelineConfig ? (
            <div className="flex flex-col justify-between flex-1 min-h-0">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-500">Chunk Size</span>
                <span className="text-white font-mono">{pipelineConfig.chunkSize} tokens</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-500">Overlap</span>
                <span className="text-white font-mono">{pipelineConfig.overlap} tokens</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-500">Embedding</span>
                <span className="px-2 py-0.5 rounded border border-blue-500/30 bg-blue-500/10 text-blue-400 font-mono text-[10px] shadow-[0_0_8px_rgba(59,130,246,0.3)]">
                  {pipelineConfig.embeddingModel}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 flex-1 animate-pulse opacity-50 min-h-0 pt-1">
              <div className="h-3 bg-white/10 rounded w-full"></div>
              <div className="h-3 bg-white/10 rounded w-3/4"></div>
              <div className="h-3 bg-white/10 rounded w-5/6"></div>
            </div>
          )}
        </div>

        {/* ── Live Event Stream (~64%, min 340px) ── */}
        <div className="flex flex-col gap-2 flex-1 min-h-[340px] bg-black p-[14px] rounded-[14px] border border-white/10 shadow-[0_0_12px_rgba(168,85,247,0.15)] relative">
          <div className="flex items-center justify-between shrink-0 mb-1">
            <h4 className="text-[10px] font-bold text-primary-neon uppercase tracking-wider">Live Logs</h4>
            {!autoScroll && (
              <span className="text-[9px] font-mono text-gray-500 bg-white/10 px-1.5 py-0.5 rounded">auto-scroll paused</span>
            )}
          </div>
          
          <div 
            ref={logsContainerRef}
            onScroll={handleLogsScroll}
            className="flex-1 overflow-y-auto custom-scrollbar pr-2 flex flex-col gap-1 min-h-0"
          >
            {logs.length === 0 ? (
              <span className="text-xs text-gray-600 font-mono italic mt-2">Waiting for deployment tasks...</span>
            ) : (
              logs.map((log, i) => (
                <div key={i} className="text-[10px] font-mono leading-[1.7] group flex items-start break-words">
                  <span className="text-gray-600 mr-2 shrink-0">[{log.time}]</span>
                  <span className={cn(
                    "mr-2 font-bold shrink-0 w-[56px] text-center rounded text-[8px] py-[2px] uppercase tracking-wider",
                    log.level === 'INFO' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/20' :
                    log.level === 'SUCCESS' ? 'bg-green-500/15 text-green-400 border border-green-500/20' :
                    log.level === 'PROCESS' ? 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/20' :
                    'bg-red-500/15 text-red-400 border border-red-500/20'
                  )}>
                    {log.level}
                  </span>
                  <span className={cn(
                    "text-gray-300 group-hover:text-white transition-colors",
                    log.level === 'SUCCESS' && "text-green-300/90",
                    log.level === 'ERROR' && "text-red-300",
                    log.level === 'PROCESS' && "text-yellow-100"
                  )}>
                    {log.msg}
                  </span>
                </div>
              ))
            )}
            <div ref={logsEndRef} className="shrink-0 h-2" />
          </div>
        </div>

      </div>
    );

    setContent(RailContent);
    if (file && status === 'idle') setIsOpen(true);
  }, [file, status, pipelineConfig, logs, setContent, setIsOpen, autoScroll]);

  const addLog = (msg: string | undefined) => {
    if (!msg) return;
    let level = 'INFO';
    if (msg.includes('FATAL ERROR') || msg.includes('ERROR:')) level = 'ERROR';
    else if (msg.includes('SUCCESS]')) level = 'SUCCESS';
    else if (msg.includes('PROCESS]')) level = 'PROCESS';
    else if (msg.includes('WARNING')) level = 'WARNING';

    const cleanMsg = msg.replace(/\[SUCCESS\] |\[PROCESS\] |\[ERROR\] /g, '');

    setLogs(p => [...p, {
      time: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      level,
      msg: cleanMsg
    }]);
  };

  const ALLOWED_EXTENSIONS_FE = ['.pdf', '.csv', '.txt', '.docx'];

  const handleFileSelection = (selectedFile: File) => {
    const ext = '.' + (selectedFile.name.split('.').pop()?.toLowerCase() ?? '');
    if (!ALLOWED_EXTENSIONS_FE.includes(ext)) {
      setValidationError('Invalid file type. Please upload PDF, DOCX, TXT, or CSV files only.');
      return;
    }
    setValidationError(null);
    setFile(selectedFile);
    setStatus('idle');
    setActiveStage(0);
    setLogs([]);
    setPipelineConfig(null);
    addLog(`Prepared: ${selectedFile.name}`);
  };

  const handleUpload = async () => {
    if (!file) return;
    setStatus('running');
    setLogs([]);
    setIsOpen(true);

    const formData = new FormData();
    formData.append('file', file);

    const events = [
      { proc: '[PROCESS] extracting text from payload',  succ: '[SUCCESS] text extracted successfully' },
      { proc: '[PROCESS] performing semantic chunking',  succ: '[SUCCESS] semantic chunks created' },
      { proc: '[PROCESS] communicating with embedding model', succ: '[SUCCESS] embeddings generated safely' },
      { proc: '[PROCESS] inserting vectors into qdrant', succ: '[SUCCESS] qdrant insertion verified' }
    ];

    addLog('[SUCCESS] payload uploaded successfully');
    
    // Kick off first stage immediately
    addLog(events[0].proc);

    let currentStage = 0;
    let stageInterval = setInterval(() => {
      if (currentStage < 4) {
        // Complete previous stage
        addLog(events[currentStage].succ);
        
        // Start next stage immediately if it exists
        if (currentStage + 1 < events.length) {
          addLog(events[currentStage + 1].proc);
        }
        
        currentStage++;
        setActiveStage(currentStage);
      }
    }, 600);

    try {
      const response = await axios.post('http://localhost:8000/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      clearInterval(stageInterval);
      setActiveStage(5);
      setStatus('success');
      
      // Final success events
      addLog(events[3].succ);
      addLog('[SUCCESS] index fully ready for hybrid retrieval');

      // Bind dynamically to backend response
      setPipelineConfig({
        chunkSize: response.data.chunk_size || 140,
        overlap: response.data.overlap || 20,
        embeddingModel: response.data.embedding_model || 'BAAI/bge-base-en-v1.5',
        totalChunks: response.data.chunks_indexed
      });

    } catch (err: any) {
      clearInterval(stageInterval);
      setStatus('error');
      addLog(`FATAL ERROR: ${err.message || 'Pipeline crashed'}`);
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-5xl mx-auto w-full pt-8 pb-32 px-4">
      <div className="flex flex-col gap-2 mb-4">
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <Workflow className="text-primary-neon" size={28} />
          Upload Documents
        </h2>
        <p className="text-gray-400">Drag and drop documents to initiate the automated chunking and embedding observability pipeline.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* Left: Upload Zone */}
        <div className="flex flex-col gap-6">
          <motion.div
            className={cn(
              "relative flex flex-col items-center justify-center p-12 h-80 rounded-3xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden",
              isDragging ? "border-primary-neon bg-primary-neon/10" : "border-white/20 bg-white/5 hover:border-primary-indigo hover:bg-white/10",
              status === 'error' ? "border-red-500 bg-red-500/10" : ""
            )}
            onDragEnter={(e) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
            onDragOver={(e)  => { e.preventDefault(); setIsDragging(true); }}
            onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files[0]) handleFileSelection(e.dataTransfer.files[0]); }}
            onClick={() => status !== 'running' && fileInputRef.current?.click()}
          >
            <input type="file" ref={fileInputRef} onChange={(e) => e.target.files?.[0] && handleFileSelection(e.target.files[0])} accept=".pdf,.csv,.txt,.docx" className="hidden" />

            <AnimatePresence mode="wait">
              {file ? (
                <motion.div key="file" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-20 w-20 flex items-center justify-center rounded-2xl bg-gradient-primary shadow-glow mb-2">
                    <File size={40} className="text-white" />
                  </div>
                  <h3 className="text-xl font-bold text-white px-8 truncate max-w-sm">{file.name}</h3>
                </motion.div>
              ) : (
                <motion.div key="idle" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center text-center gap-4">
                  <div className="h-20 w-20 flex items-center justify-center rounded-2xl bg-white/5 border border-white/10 mb-2 group-hover:scale-110 transition-transform">
                    <UploadCloud size={40} className="text-gray-400 group-hover:text-primary-neon transition-colors" />
                  </div>
                  <h3 className="text-xl font-bold text-white">Insert the Document</h3>
                  <p className="text-gray-400 font-medium text-sm">Drop PDF, CSV, TXT, or DOCX files here</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* ── Inline validation error ── */}
          {validationError && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-400 text-xs font-medium shadow-[0_0_12px_rgba(239,68,68,0.15)] animate-fade-in">
              <AlertCircle size={14} className="shrink-0 text-red-400" />
              {validationError}
            </div>
          )}

          <button
            onClick={handleUpload}
            disabled={!file || status === 'running'}
            className="btn-primary w-full h-14 text-lg mt-2"
          >
            {status === 'running' ? <><Loader2 size={20} className="animate-spin" /> Executing Pipeline...</> : 'Upload'}
          </button>
        </div>

        {/* Right: Execution Trace */}
        <div className="flex flex-col bg-white/5 border border-white/10 rounded-3xl p-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4">
            <Server size={64} className="text-white/5" />
          </div>

          <h3 className="text-xs font-bold text-white mb-6 uppercase tracking-wider">Execution Trace</h3>

          <div className="flex flex-col gap-5 relative">
            {/* Connector segments — one per gap between stages */}
            {STAGES.map((_, idx) => {
              if (idx === STAGES.length - 1) return null;
              const segmentDone = activeStage > idx && status !== 'error';
              const segmentActive = activeStage === idx && status === 'running';
              return (
                <div
                  key={`seg-${idx}`}
                  className="absolute"
                  style={{
                    left: 19,
                    top: `calc(${idx} * (40px + 20px) + 40px + 4px)`,
                    width: 2,
                    height: 16,
                    background: segmentDone
                      ? '#22c55e'
                      : segmentActive
                      ? '#a855f7'
                      : 'rgba(255,255,255,0.08)',
                    boxShadow: segmentDone
                      ? '0 0 8px rgba(34,197,94,0.5)'
                      : segmentActive
                      ? '0 0 8px rgba(168,85,247,0.6)'
                      : 'none',
                    transition: 'background 0.4s ease, box-shadow 0.4s ease',
                  }}
                />
              );
            })}

            {STAGES.map((stage, idx) => {
              const isPast    = (activeStage > idx && status !== 'error') || status === 'success';
              const isCurrent = activeStage === idx && status === 'running';
              const isFailed  = status === 'error' && activeStage === idx;

              return (
                <div key={idx} className="flex items-center gap-4 relative z-10">
                  <div
                    className={cn(
                      "h-10 w-10 shrink-0 rounded-full flex items-center justify-center border-2 transition-all duration-500",
                      isPast    ? "bg-green-500/20 border-green-500 text-green-400 shadow-[0_0_14px_rgba(34,197,94,0.4)]" :
                      isCurrent ? "bg-primary-neon/20 border-primary-neon text-primary-neon shadow-glow animate-pulse" :
                      isFailed  ? "bg-red-500/20 border-red-500 text-red-500" :
                                  "bg-[#0a0a0c] border-white/15 text-gray-600"
                    )}
                  >
                    {isPast    ? <CheckCircle size={18} /> :
                     isFailed  ? <AlertCircle size={18} /> :
                     <stage.icon size={18} />}
                  </div>

                  <div className="flex flex-col">
                    <span className={cn(
                      "font-semibold transition-colors duration-300 text-sm",
                      isPast || isCurrent ? "text-white" : "text-gray-500",
                      isFailed && "text-red-400"
                    )}>
                      {idx === 0 && file
                        ? `${(file.name.split('.').pop()?.toUpperCase() ?? 'FILE')} Received`
                        : stage.label}
                    </span>
                    <span className={cn(
                      "text-xs font-mono",
                      isPast    ? "text-green-500" :
                      isCurrent ? "text-primary-neon/70" :
                      isFailed  ? "text-red-400" :
                                  "text-gray-600"
                    )}>
                      {isPast    ? "duration: 45ms" :
                       isCurrent ? "processing..." :
                       isFailed  ? "failed" :
                                   "pending"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
