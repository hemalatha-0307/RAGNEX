import { useEffect, useState, useMemo } from 'react';
import { 
  CheckCircle, FileText, Activity, Zap, Info, Clock, Hash, AlertTriangle, 
  Database, Layers, Cpu, Globe, ArrowUpRight, RefreshCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Label
} from 'recharts';
import { cn } from '../lib/utils';
import { useInsightsRail } from '../context/InsightsRailContext';

const API_BASE = 'http://localhost:8000/insights';

// --- Components ---

const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("animate-pulse bg-white/5 rounded-xl", className)} />
);

const KPIItemSkeleton = () => (
  <div className="bg-[#12121a] border border-white/5 rounded-xl p-6 flex items-center gap-5">
    <Skeleton className="h-10 w-10" />
    <div className="flex flex-col gap-2">
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-3 w-32" />
    </div>
  </div>
);

const ChartSkeleton = () => (
  <div className="bg-[#12121a] border border-white/5 rounded-2xl p-8 h-[300px] flex flex-col gap-6">
    <Skeleton className="h-4 w-48" />
    <Skeleton className="flex-1 w-full" />
  </div>
);

// --- Helpers ---

/**
 * Diagnostic helper for null-safe property access with logging.
 */
const getVal = (obj: any, path: string, fallback: any = 0) => {
  const keys = path.split('.');
  let current = obj;
  for (const key of keys) {
    if (current && typeof current === 'object' && key in current) {
      current = current[key];
    } else {
      if (obj !== null) {
        console.warn(`[Insights Audit] Missing backend field: "${path}"`, { source: obj });
      }
      return fallback;
    }
  }
  return current ?? fallback;
};

// --- Page ---

export default function Insights() {
  const { setContent, setIsOpen, isOpen } = useInsightsRail();

  const [summary, setSummary] = useState<any>(null);
  const [retrieval, setRetrieval] = useState<any>(null);
  const [docIntel, setDocIntel] = useState<any[]>([]);
  const [chunkQuality, setChunkQuality] = useState<any>(null);
  const [trends, setTrends] = useState<any>(null);
  const [docStats, setDocStats] = useState<any>(null);
  const [outcome, setOutcome] = useState<any>(null);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // --- Query Logs Modal State ---
  const [logsModalOpen, setLogsModalOpen] = useState(false);
  const [queryLogs, setQueryLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const fetchQueryLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await axios.get('http://localhost:8000/workspace/history');
      setQueryLogs(res.data || []);
    } catch (e) {
      console.error('[QueryLogs] Failed to fetch workspace history:', e);
      setQueryLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const openLogsModal = () => {
    setLogsModalOpen(true);
    fetchQueryLogs();
  };

  const deriveStatus = (item: any): 'SUCCESS' | 'LOW' | 'NO ANSWER' => {
    if (item.confidence === 0 || item.response_preview?.startsWith('Not enough'))
      return 'NO ANSWER';
    if (item.confidence < 0.40)
      return 'LOW';
    return 'SUCCESS';
  };

  const formatTime = (ts: string) => {
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch { return '--'; }
  };

  const truncateQuery = (q: string, max = 32) =>
    q.length > max ? q.slice(0, max) + '…' : q;

  const fetchData = async () => {
    setLoading(true);
    try {
      const timestamp = Date.now();
      const results = await Promise.allSettled([
        axios.get(`${API_BASE}/summary?t=${timestamp}`),
        axios.get(`${API_BASE}/retrieval-quality?t=${timestamp}`),
        axios.get(`${API_BASE}/doc-intelligence?t=${timestamp}`),
        axios.get(`${API_BASE}/chunk-quality?t=${timestamp}`),
        axios.get(`${API_BASE}/trends?t=${timestamp}`),
        axios.get(`${API_BASE}/document-stats?t=${timestamp}`),
        axios.get(`${API_BASE}/outcome-breakdown?t=${timestamp}`)
      ]);

      const data = results.map(r => r.status === 'fulfilled' ? r.value.data : null);
      
      // Detailed error logging for developers
      results.forEach((r, i) => {
        if (r.status === 'rejected') {
          console.error(`[Insights API Error] Endpoint ${i} failed:`, r.reason);
        }
      });

      setSummary(data[0]);
      setRetrieval(data[1]);
      setDocIntel(data[2] || []);
      setChunkQuality(data[3]);
      setTrends(data[4]);
      setDocStats(data[5]);
      setOutcome(data[6]);

      // Global error if most fundamental data fails
      if (!data[0] && !data[1]) {
        setError("Failed to reach core Insights API. Verify backend connection.");
      } else {
        setError(null);
      }
    } catch (err) {
      console.error("Critical Fetch Error:", err);
      setError("A critical system error occurred while synchronizing analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Sync Rail content whenever relevant data changes
  useEffect(() => {
    if (loading) return;

    const RailContent = (
      <div className="flex flex-col gap-6 p-2 h-full bg-[#0d0d12]">
        <div className="flex items-center gap-2 text-primary-neon font-black text-xs tracking-[.2em] mb-2 px-1">
          <Globe size={14} className="animate-pulse" /> INSIGHTS RAIL
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-purple-400 font-bold text-sm px-1">
            <Activity size={16} /> Retrieval Quality
          </div>
          <div className="flex flex-col gap-5">
            <RailProgressItem 
              label="Dense Retrieval" 
              value={getVal(retrieval, 'dense_score')} 
              color="bg-[#a855f7]" 
              subValue={`${getVal(retrieval, 'dense_score')}%`}
            />
            <RailProgressItem 
              label="BM25 Retrieval" 
              value={getVal(retrieval, 'bm25_score')} 
              color="bg-[#22d3ee]" 
              subValue={`${getVal(retrieval, 'bm25_score')}%`}
            />
            <RailProgressItem 
              label="Hybrid Overlap" 
              value={getVal(retrieval, 'hybrid_score')} 
              color="bg-[#10b981]" 
              subValue={`${getVal(retrieval, 'hybrid_score')}%`}
            />
          </div>
        </div>

        <div className="h-px bg-white/5 mx-1" />

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-blue-400 font-bold text-sm px-1">
            <Cpu size={16} /> Query Analytics
          </div>
          <div className="flex flex-col gap-3 px-1">
            <RailStatRow label="High Confidence" value={`${outcome && summary ? (getVal(outcome, 'high', 0) / Math.max(1, getVal(summary, 'queries_processed', 1)) * 100).toFixed(1) : 0}%`} />
            <RailStatRow label="Medium Confidence" value={`${outcome && summary ? (getVal(outcome, 'medium', 0) / Math.max(1, getVal(summary, 'queries_processed', 1)) * 100).toFixed(1) : 0}%`} />
            <RailStatRow label="Low Confidence" value={`${outcome && summary ? (getVal(outcome, 'low', 0) / Math.max(1, getVal(summary, 'queries_processed', 1)) * 100).toFixed(1) : 0}%`} />
          </div>
        </div>

        <div className="h-px bg-white/5 mx-1" />

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-primary-neon font-bold text-sm px-1">
            <Database size={16} /> Document Stats
          </div>
          <div className="flex flex-col gap-3 px-1">
            <RailStatRow label="Total Documents" value={getVal(docStats, 'total_documents').toLocaleString()} />
            <RailStatRow label="Indexed Chunks" value={getVal(docStats, 'indexed_chunks').toLocaleString()} />
            <RailStatRow label="Avg Chunk Size" value={`${getVal(docStats, 'avg_chunk_size')} chars`} />
            <RailStatRow label="Indexed Vectors" value={getVal(docStats, 'total_vectors').toLocaleString()} />
          </div>
        </div>
      </div>
    );
    setContent(RailContent);
  }, [setContent, docStats, summary, retrieval, outcome, loading]);

  const RailProgressItem = ({ label, value, color, subValue }: any) => (
    <div className="flex flex-col gap-2 px-1">
      <div className="flex justify-between items-end">
        <span className="text-[10px] text-gray-500 font-black uppercase tracking-widest">{label}</span>
        <span className="text-sm font-black text-white">{subValue}</span>
      </div>
      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
        <div className={cn("h-full transition-all duration-1000", color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );

  const RailStatRow = ({ label, value }: any) => (
    <div className="flex justify-between items-center py-0.5">
      <span className="text-[11px] text-gray-400 font-bold">{label}</span>
      <span className="text-xs font-black text-white">{value}</span>
    </div>
  );

  // --- Chart Data Processing ---

  // Absolute contribution scores from backend (no normalization)
  const retrievalScore = useMemo(() => {
    return Number(getVal(retrieval, 'total_score', 0)).toFixed(1);
  }, [retrieval]);

  const retrievalData = useMemo(() => {
    const dense  = getVal(retrieval, 'dense_score', 0);
    const bm25   = getVal(retrieval, 'bm25_score', 0);
    const hybrid = getVal(retrieval, 'hybrid_score', 0);
    const total  = dense + bm25 + hybrid;
    const empty  = Math.max(0, 100 - total);

    return [
      { name: 'Dense Retrieval', value: dense,  color: '#a855f7' }, // violet
      { name: 'BM25 Retrieval',  value: bm25,   color: '#22d3ee' }, // cyan
      { name: 'Hybrid Overlap',  value: hybrid, color: '#10b981' }, // emerald
      { name: 'empty',           value: empty,  color: '#1a1a2e' }, // dark muted
    ];
  }, [retrieval]);

  const outcomeData = useMemo(() => [
    { name: 'High Confidence', value: getVal(outcome, 'high'), color: '#22c55e' },
    { name: 'Medium Confidence', value: getVal(outcome, 'medium'), color: '#f59e0b' },
    { name: 'Low Confidence', value: getVal(outcome, 'low'), color: '#b91c1c' }
  ], [outcome]);

  const trendData = useMemo(() => (getVal(trends, 'dates', [])).map((date: string, i: number) => ({
    name: new Date(date).toLocaleDateString(undefined, { weekday: 'short' }),
    confidence: Math.round(getVal(trends, 'confidence', [])[i] * 100 || 0)
  })), [trends]);

  const lastSyncTime = useMemo(() => {
    const ts = getVal(summary, 'last_query_at', null);
    if (!ts) return 'Unknown';
    return new Date(ts).toLocaleString();
  }, [summary]);

  const confidenceDelta = useMemo(() => {
    const confs = getVal(trends, 'confidence', []);
    if (confs.length < 2) return null;
    const current = confs[confs.length - 1] * 100;
    const previous = confs[confs.length - 2] * 100;
    const delta = current - previous;
    return {
      value: Math.abs(delta).toFixed(1),
      isPositive: delta >= 0
    };
  }, [trends]);

  // --- Rendering Functions ---

  const MetricCard = ({ title, value, unit, icon: Icon, colorClass, delay }: any) => (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="bg-[#12121a] border border-white/5 rounded-xl p-6 min-w-0 flex-1 flex items-center gap-5 group hover:border-white/10 transition-colors"
    >
      <div className={cn("h-10 w-10 shrink-0 rounded-lg flex items-center justify-center bg-white/5", colorClass)}>
        <Icon size={18} />
      </div>
      <div className="flex flex-col min-w-0">
        <div className="flex items-baseline gap-1.5 truncate">
          <span className="text-3xl font-black text-white tracking-tighter">{value}</span>
          <span className="text-xl font-bold text-gray-500">{unit}</span>
        </div>
        <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest truncate">{title}</span>
      </div>
    </motion.div>
  );

  return (
    <div className="flex flex-col gap-8 w-full min-h-screen pt-12 pb-32 px-6 lg:px-10 bg-[#06040a]">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-5xl font-black tracking-tighter text-white">Insights</h1>
          <div className="h-1.5 w-24 bg-gradient-to-r from-purple-600 to-transparent rounded-full" />
        </div>
        
        <div className="flex flex-col lg:items-end gap-1.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Last Synchronized: <span className="text-white">{lastSyncTime}</span>
            </span>
            <button onClick={fetchData} className="ml-2 p-1 hover:bg-white/5 rounded-full transition-colors">
              <RefreshCcw size={12} className={cn("text-gray-500", loading && "animate-spin")} />
            </button>
          </div>
          <span className="text-[9px] font-black text-gray-600 uppercase tracking-tighter mr-2">
            Real-world sample count: {getVal(summary, 'queries_processed')} Production queries
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {loading ? (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-8">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
              <KPIItemSkeleton /><KPIItemSkeleton /><KPIItemSkeleton /><KPIItemSkeleton />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              <ChartSkeleton /><ChartSkeleton /><ChartSkeleton />
            </div>
          </motion.div>
        ) : error ? (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center justify-center p-20 glass-panel border-dashed border-red-500/20 h-[60vh]">
            <AlertTriangle size={48} className="text-red-500/50 mb-6" />
            <h2 className="text-2xl font-black text-white mb-2 tracking-tight">Analytics Synchronization Failed</h2>
            <p className="text-gray-500 text-sm max-w-sm text-center font-medium lowercase italic leading-relaxed">
              {error}
            </p>
            <button onClick={fetchData} className="mt-8 px-6 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-xs font-bold uppercase tracking-widest transition-all">
              Retry Connection
            </button>
          </motion.div>
        ) : (
          <motion.div key="content" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-8 min-w-0">
            
            {/* Top KPI row - Responsive 1/2/4 grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 w-full min-w-0">
              <MetricCard icon={Hash} value={getVal(summary, 'queries_processed')} title="Queries Processed" colorClass="text-gray-400" delay={0.1} />
              <MetricCard icon={CheckCircle} value={`${getVal(summary, 'success_rate')}%`} title="Successful Answers" colorClass="text-emerald-400" delay={0.2} />
              <MetricCard icon={AlertTriangle} value={`${getVal(summary, 'no_answer_rate')}%`} title="No-Answer Rate" colorClass="text-orange-400" delay={0.3} />
              <MetricCard icon={Layers} value={getVal(summary, 'avg_chunks')} title="Avg Chunks" colorClass="text-purple-400" delay={0.4} />
            </div>

            {/* Middle analytics grid - Responsive 1/3 grid */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 min-w-0">
              
              {/* Retrieval Contribution - Final Production Card */}
              <div className="relative bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-6 lg:p-8 flex flex-col gap-5 min-w-0 overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.05)]">

                {/* Title */}
                <h3 className="text-md font-bold text-white uppercase tracking-widest leading-none">Retrieval Contribution</h3>

                {/* TOP ROW: donut (left) + compact legend stack (right) */}
                <div className="grid grid-cols-[180px_1fr] gap-4 items-center min-w-0">

                  {/* Left: Donut */}
                  <div className="relative h-[180px] w-[180px] shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={retrievalData}
                          startAngle={90}
                          endAngle={-270}
                          innerRadius={65}
                          outerRadius={90}
                          paddingAngle={4}
                          dataKey="value"
                          stroke="none"
                          cornerRadius={6}
                        >
                          {retrievalData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Score overlaid at donut center — same pattern as Query Outcome Breakdown */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-3xl font-black text-white tracking-tighter">{retrievalScore}<span className="text-base text-gray-500 ml-0.5">%</span></span>
                      <span className="text-[9px] font-bold text-gray-500 uppercase tracking-widest mt-0.5">live</span>
                    </div>
                  </div>                   {/* Right: Legend — full labels, no scores */}
                  <div className="flex flex-col space-y-3 min-w-0">
                    {retrievalData.filter(d => d.name !== 'empty').map(item => (
                      <div key={item.name} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-sm font-bold text-gray-400">{item.name}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* BOTTOM STRIP: RRF badge — full-width footer, no overlap */}
                <div className="absolute bottom-4 left-6 right-6 flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-[#d946ef]/10 border border-[#d946ef]/20 backdrop-blur-md shadow-[0_0_12px_rgba(217,70,239,0.12)]">
                  <div className="h-1.5 w-1.5 rounded-full bg-[#d946ef] animate-pulse shadow-[0_0_6px_#d946ef]" />
                  <span className="text-[9px] font-black text-[#d946ef] uppercase tracking-widest">RRF ACTIVE | 100%</span>
                </div>
              </div>


              {/* Query Outcome Breakdown */}
              <div className="bg-[#12121a] border border-white/5 rounded-2xl p-6 lg:p-8 flex flex-col gap-6 min-w-0 min-h-0 overflow-hidden">
                <h3 className="text-md font-bold text-white uppercase tracking-widest leading-none">Query Outcome Breakdown</h3>
                <div className="flex flex-col sm:flex-row items-center gap-8 h-auto sm:h-[220px] min-h-0">
                  <div className="relative h-[180px] w-[180px] flex-shrink-0 min-w-0 min-h-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={outcomeData}
                          innerRadius={65}
                          outerRadius={90}
                          paddingAngle={4}
                          dataKey="value"
                          cornerRadius={6}
                        >
                          {outcomeData.map((entry, index) => (
                            <Cell 
                              key={`cell-${index}`} 
                              fill={entry.color} 
                              stroke="none" 
                            />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-4xl font-black text-white">{getVal(summary, 'success_rate')}<span className="text-lg text-gray-500 ml-0.5">%</span></span>
                    </div>
                  </div>
                  <div className="flex flex-col space-y-3 justify-center min-w-0">
                    {outcomeData.map(item => (
                      <div key={item.name} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="text-sm font-bold text-gray-400">{item.name}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Document Intelligence */}
              <div className="bg-[#12121a] border border-white/5 rounded-2xl p-6 lg:p-8 flex flex-col gap-4 min-w-0 min-h-0 overflow-hidden">
                <h3 className="text-md font-bold text-white uppercase tracking-widest leading-none mb-2">Document Intelligence</h3>
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-2">Top 5 contributing documents</span>
                <div className="flex flex-col gap-5 overflow-y-auto pr-2 custom-scrollbar min-h-0">
                  {docIntel.length > 0 ? docIntel.map((doc: any, i) => (
                    <div key={i} className="flex items-center justify-between group min-w-0 gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileText size={16} className="text-gray-600 group-hover:text-primary-neon transition-colors shrink-0" />
                        <span className="text-sm font-bold text-gray-300 truncate tracking-tight">{getVal(doc, 'name', 'Unknown Document')}</span>
                      </div>
                      <span className="text-md font-black text-white shrink-0">{getVal(doc, 'hit_count')}</span>
                    </div>
                  )) : (
                    <div className="h-40 flex flex-col items-center justify-center opacity-30 text-center gap-3">
                      <Activity size={32} />
                      <span className="text-[10px] font-black uppercase tracking-widest">No citation data analyzed</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom analytics row - Responsive [320px_1fr] grid */}
            <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-6 min-w-0">
              
              {/* Chunk Quality Metrics */}
              <div className="bg-[#12121a] border border-white/5 rounded-2xl p-8 flex flex-col gap-8 min-w-0 min-h-0">
                <h3 className="text-md font-bold text-white uppercase tracking-widest leading-none">Chunk Quality Metrics</h3>
                <div className="flex flex-col gap-10">
                  <div className="flex flex-col">
                    <div className="flex items-baseline gap-2">
                       <span className="text-5xl font-black text-white tracking-tighter truncate">{(getVal(chunkQuality, 'avg_reranker_confidence', 0) * 100).toFixed(0)}<span className="text-xl font-bold text-gray-400 ml-1">%</span></span>
                       {confidenceDelta && (
                         <span className={cn(
                           "text-[10px] font-black flex items-center gap-0.5",
                           confidenceDelta.isPositive ? "text-purple-300" : "text-[#fda4af]"
                         )}>
                           {confidenceDelta.isPositive ? '↑' : '↓'} {confidenceDelta.value} DoD
                         </span>
                       )}
                      <span className="text-[11px] font-black text-gray-500 uppercase tracking-widest">Confidence</span>
                    </div>
                    <span className="text-[10px] text-gray-600 font-bold uppercase tracking-widest -mt-1">Weighted Reranker Average</span>
                  </div>

                  <div className="flex flex-col gap-6">
                    <div className="flex flex-col gap-3">
                      <div className="flex justify-between items-end">
                        <div className="flex items-center gap-2">
                          <Activity size={14} className="text-purple-400" />
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Top-1 Similarity</span>
                        </div>
                        <span className="text-md font-black text-white">{(getVal(chunkQuality, 'avg_top1_similarity', 0) * 100).toFixed(0)}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-purple-500 transition-all duration-1000" 
                          style={{ width: `${getVal(chunkQuality, 'avg_top1_similarity', 0) * 100}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-3">
                      <div className="flex justify-between items-end">
                        <div className="flex items-center gap-2">
                          <Zap size={14} className="text-[#ff4db8]" />
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Avg Chunks Retrieved</span>
                        </div>
                        <span className="text-md font-black text-white group-hover:text-[#ff4db8] transition-colors">{getVal(chunkQuality, 'avg_chunks_per_query')}</span>
                      </div>
                      <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-[#ff4db8] transition-all duration-1000" 
                          style={{ width: `${(getVal(chunkQuality, 'avg_chunks_per_query', 0) / getVal(retrieval, 'max_capacity', 80)) * 100 || 0}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Confidence Trend Chart */}
              <div className="bg-[#12121a] border border-white/5 rounded-2xl p-8 flex flex-col gap-3 min-w-0 min-h-0 overflow-hidden">
                <div className="flex items-baseline justify-between mb-4 flex-wrap gap-4">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-md font-bold text-white uppercase tracking-widest leading-none">Confidence Trajectory</h3>
                    <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Confidence movement across query sessions</span>
                  </div>
                  <button
                    id="live-query-logs-btn"
                    onClick={openLogsModal}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 hover:bg-emerald-500/20 hover:border-emerald-400/40 transition-all duration-200 cursor-pointer group"
                  >
                    <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">LIVE QUERY LOGS</span>
                    <ArrowUpRight size={12} className="text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200" />
                  </button>
                </div>

                <div className="h-[280px] w-full min-w-0 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trendData}>
                      <defs>
                        <linearGradient id="colorConf" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#a855f7" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#a855f7" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                      <XAxis 
                        dataKey="name" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fill: '#444', fontSize: 10, fontWeight: 800 }} 
                        dy={10}
                      />
                      <YAxis 
                        domain={[0, 100]} 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fill: '#444', fontSize: 10, fontWeight: 800 }} 
                        dx={-10}
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#0d0d12', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px' }}
                        itemStyle={{ color: '#a855f7', fontWeight: 'bold' }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="confidence" 
                        stroke="#a855f7" 
                        strokeWidth={4} 
                        fillOpacity={1} 
                        fill="url(#colorConf)" 
                        dot={{ fill: '#a855f7', strokeWidth: 2, r: 4, stroke: '#12121a' }}
                        activeDot={{ r: 6, strokeWidth: 0 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>


          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Live Query Logs Modal ─────────────────────────────────────── */}
      <AnimatePresence>
        {logsModalOpen && (
          <motion.div
            key="logs-modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ backdropFilter: 'blur(8px)', backgroundColor: 'rgba(0,0,0,0.6)' }}
            onClick={(e) => { if (e.target === e.currentTarget) setLogsModalOpen(false); }}
          >
            <motion.div
              key="logs-modal-panel"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="relative w-full max-w-4xl max-h-[82vh] flex flex-col rounded-2xl border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.5)] overflow-hidden"
              style={{ background: 'rgba(18,18,26,0.97)', backdropFilter: 'blur(24px)' }}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-7 py-5 border-b border-white/5 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-sm font-black text-sky-400 uppercase tracking-widest">Live Query Logs</span>
                  {!logsLoading && (
                    <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">
                      {queryLogs.length} entries
                    </span>
                  )}
                </div>
                <button
                  id="close-query-logs-modal"
                  onClick={() => setLogsModalOpen(false)}
                  className="h-7 w-7 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 text-gray-500 hover:text-white transition-all duration-150"
                >
                  ✕
                </button>
              </div>

              {/* Column Headers */}
              <div className="grid px-7 py-3 border-b border-white/5 shrink-0"
                style={{ gridTemplateColumns: '1fr 72px 52px 100px 88px 108px' }}>
                {['Query', 'Conf', 'Src', 'Latency', 'Time', 'Status'].map(h => (
                  <span key={h} className="text-[9px] font-black text-sky-400 uppercase tracking-widest">{h}</span>
                ))}
              </div>

              {/* Modal Body */}
              <div className="overflow-y-auto flex-1 px-3 py-2 custom-scrollbar">
                {logsLoading ? (
                  <div className="flex flex-col gap-2 py-4">
                    {[...Array(6)].map((_, i) => (
                      <div key={i} className="h-10 animate-pulse bg-white/5 rounded-xl mx-4" />
                    ))}
                  </div>
                ) : queryLogs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-40 gap-3 opacity-30">
                    <Activity size={28} />
                    <span className="text-[10px] font-black uppercase tracking-widest">No query logs found</span>
                  </div>
                ) : (
                  queryLogs.map((item, i) => {
                    const status = deriveStatus(item);
                    const confPct = Math.round(item.confidence * 100);
                    const badgeClass =
                      status === 'SUCCESS'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/20'
                        : status === 'LOW'
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-400/20'
                        : 'bg-red-500/15 text-red-300 border border-red-400/20';
                    return (
                      <div
                        key={i}
                        className="grid items-center px-4 py-2.5 rounded-xl hover:bg-white/[0.03] transition-colors duration-150 group"
                        style={{ gridTemplateColumns: '1fr 72px 52px 100px 88px 108px' }}
                      >
                        {/* Query */}
                        <span
                          className="text-[11px] font-semibold text-gray-300 group-hover:text-white transition-colors truncate pr-3"
                          title={item.query}
                        >
                          {truncateQuery(item.query)}
                        </span>
                        {/* Confidence */}
                        <span className={cn(
                          'text-[11px] font-black',
                          confPct >= 70 ? 'text-emerald-400' : confPct >= 40 ? 'text-amber-400' : 'text-red-400'
                        )}>
                          {confPct}%
                        </span>
                        {/* Sources */}
                        <span className="text-[11px] font-bold text-gray-400">{item.sources}</span>
                        {/* Latency */}
                        <span className="text-[11px] font-bold text-gray-400">{item.latency_ms} ms</span>
                        {/* Time */}
                        <span className="text-[11px] font-bold text-gray-500">{formatTime(item.timestamp)}</span>
                        {/* Status Badge */}
                        <span className={cn(
                          'text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md w-fit',
                          badgeClass
                        )}>
                          {status}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-7 py-3 border-t border-white/5 shrink-0 flex items-center justify-end">
                <button
                  onClick={fetchQueryLogs}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 text-[9px] font-black text-gray-400 uppercase tracking-widest transition-all"
                >
                  <RefreshCcw size={10} className={logsLoading ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
