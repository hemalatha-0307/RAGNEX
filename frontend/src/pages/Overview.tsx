import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Layers, Database, Zap, Target, ArrowUpRight, Code, Server, Brain, FileText, Search } from 'lucide-react';
import { useInsightsRail } from '../context/InsightsRailContext';

export default function Overview() {
  const { setContent, setIsOpen } = useInsightsRail();

  useEffect(() => {
    setContent(null);
    setIsOpen(false);
  }, [setContent, setIsOpen]);

  const VitalsCard = ({ label, value, icon: Icon, unit = "", highlight = false }: any) => (
    <div className={`p-5 rounded-2xl border ${highlight ? 'bg-primary-neon/10 border-primary-neon/30 shadow-[0_0_20px_rgba(168,85,247,0.15)]' : 'bg-white/5 border-white/10'}`}>
      <div className="flex items-center gap-3 mb-3">
        <Icon size={18} className={highlight ? 'text-primary-neon' : 'text-gray-400'} />
        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-3xl font-bold text-white flex items-baseline gap-1">
        {value}
        <span className="text-sm font-medium text-gray-500">{unit}</span>
      </div>
    </div>
  );

  const PIPELINE_STEPS = [
    { label: 'Upload',        icon: FileText, color: 'text-blue-400',    bg: 'bg-blue-500/10',    border: 'border-blue-500/30',    glow: 'rgba(59,130,246,0.35)'   },
    { label: 'Chunking',      icon: Code,     color: 'text-indigo-400',  bg: 'bg-indigo-500/10',  border: 'border-indigo-500/30',  glow: 'rgba(99,102,241,0.35)'   },
    { label: 'Embeddings',    icon: Layers,   color: 'text-violet-400',  bg: 'bg-violet-500/10',  border: 'border-violet-500/30',  glow: 'rgba(139,92,246,0.35)'   },
    { label: 'Vector Store',  icon: Database, color: 'text-purple-400',  bg: 'bg-purple-500/10',  border: 'border-purple-500/30',  glow: 'rgba(168,85,247,0.35)'   },
    { label: 'Hybrid Ret.',   icon: Search,   color: 'text-fuchsia-400', bg: 'bg-fuchsia-500/10', border: 'border-fuchsia-500/30', glow: 'rgba(217,70,239,0.35)'   },
    { label: 'Fuse',          icon: Zap,      color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30',   glow: 'rgba(245,158,11,0.35)'   },
    { label: 'Rerank',        icon: Target,   color: 'text-pink-400',    bg: 'bg-pink-500/10',    border: 'border-pink-500/30',    glow: 'rgba(236,72,153,0.35)'   },
    { label: 'Generate',      icon: Brain,    color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', glow: 'rgba(52,211,153,0.35)'   },
  ];

  /* Animated glowing arrow connector — flex-1 so arrows share all remaining width */
  const ArrowConnector = ({ delay }: { delay: number }) => (
    <motion.div
      className="flex items-center flex-1 min-w-[28px] mx-1"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: delay + 0.1 }}
    >
      <div className="relative flex items-center w-full h-6">
        {/* Track line */}
        <div className="absolute inset-y-0 left-0 right-0 flex items-center">
          <motion.div
            className="h-px w-full bg-gradient-to-r from-primary-indigo to-primary-neon"
            initial={{ scaleX: 0, originX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.5, delay: delay + 0.15, ease: 'easeOut' }}
            style={{ boxShadow: '0 0 6px rgba(168,85,247,0.6)' }}
          />
        </div>
        {/* Animated travelling dot */}
        <motion.div
          className="absolute h-2 w-2 rounded-full bg-primary-neon shadow-[0_0_8px_rgba(168,85,247,0.9)]"
          initial={{ left: '0%', opacity: 0 }}
          animate={{ left: ['0%', '95%', '0%'], opacity: [0, 1, 0] }}
          transition={{
            duration: 2.4,
            delay: delay + 0.5,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          style={{ top: '50%', transform: 'translateY(-50%)' }}
        />
        {/* Arrowhead */}
        <div
          className="absolute right-0 top-1/2 -translate-y-1/2"
          style={{
            width: 0,
            height: 0,
            borderTop: '5px solid transparent',
            borderBottom: '5px solid transparent',
            borderLeft: '7px solid #a855f7',
            filter: 'drop-shadow(0 0 4px rgba(168,85,247,0.9))',
          }}
        />
      </div>
    </motion.div>
  );

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="p-8 max-w-7xl mx-auto flex flex-col gap-12"
    >

      {/* Hero Section */}
      <div className="flex flex-col gap-4 mt-8">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-neon/10 border border-primary-neon/20 text-xs font-semibold text-primary-neon w-fit mb-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary-neon opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary-neon"></span>
          </span>
          RAGNEX System Online
        </div>
        <h1 className="text-5xl lg:text-6xl font-extrabold text-white tracking-tight">
          Production Retrieval<br/>
          <span className="bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 via-purple-400 to-primary-neon">
            Intelligence Platform
          </span>
        </h1>
        <p className="text-lg text-gray-400 max-w-2xl mt-4 leading-relaxed">
          The enterprise standard for context-augmented generation. Featuring real-time pipelining, dual-store hybrid retrieval, reciprocal rank fusion, and cross-encoder reranking.
        </p>
      </div>

      {/* Vitals */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <VitalsCard label="Indexed Docs"   value="2,450"  icon={FileText} />
        <VitalsCard label="Vector Chunks"  value="184.2"  unit="k"  icon={Layers} />
        <VitalsCard label="Avg Latency"    value="124"    unit="ms" icon={Zap} />
        <VitalsCard label="Precision Score" value="0.94"  icon={Target} highlight={true} />
      </div>

      {/* Architecture Topology — segmented glowing arrow connectors */}
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Server size={20} className="text-primary-indigo" />
            Architecture Topology
          </h2>
        </div>

        <div className="glass-panel py-10 px-8 overflow-x-auto custom-scrollbar">
          <div className="flex items-center justify-between w-full min-w-[860px]">
            {PIPELINE_STEPS.map((step, i) => (
              <div key={i} className="flex items-center flex-1 last:flex-none">
                {/* Node Card */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.75, y: 18 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: i * 0.11, type: 'spring', stiffness: 190, damping: 17 }}
                  className="flex flex-col items-center gap-3 shrink-0"
                >
                  <div
                    className={`h-[72px] w-[72px] rounded-2xl ${step.bg} ${step.border} border-2 flex items-center justify-center backdrop-blur-xl transition-all duration-300 hover:scale-110 hover:border-opacity-80 cursor-default`}
                    style={{ boxShadow: `0 0 22px ${step.glow}, inset 0 1px 0 rgba(255,255,255,0.09)` }}
                  >
                    <step.icon size={26} className={step.color} />
                  </div>
                  <span className="text-[10px] font-bold text-gray-300 uppercase tracking-widest whitespace-nowrap">
                    {step.label}
                  </span>
                </motion.div>

                {/* Arrow connector — not after last node */}
                {i < PIPELINE_STEPS.length - 1 && (
                  <ArrowConnector delay={i * 0.11} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Benchmark Comparisons */}
      <div className="flex flex-col gap-6">
        <h2 className="text-xl font-bold text-white">System Benchmarks</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

          <div className="p-6 rounded-2xl bg-white/5 border border-white/10 opacity-70">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Naive RAG</h3>
            <div className="flex items-end justify-between">
              <div>
                <div className="text-sm text-gray-500 mb-1">Precision</div>
                <div className="text-3xl font-bold text-white">0.61</div>
              </div>
              <div className="text-xs font-mono text-gray-500">Dense Only</div>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white/5 border border-white/10">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-blue-400 uppercase tracking-wider">Hybrid RAG</h3>
              <span className="text-xs px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded">BM25 + Dense</span>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <div className="text-sm text-gray-500 mb-1">Precision</div>
                <div className="text-3xl font-bold text-white flex items-center gap-2">
                  0.75 <span className="text-sm text-green-400 flex items-center"><ArrowUpRight size={14}/> +22%</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-gradient-to-br from-primary-indigo/20 to-primary-neon/20 border border-primary-neon/30 relative overflow-hidden group">
            <div className="absolute inset-0 bg-primary-neon/5 group-hover:bg-primary-neon/10 transition-colors" />
            <div className="relative z-10 flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-primary-neon uppercase tracking-wider flex items-center gap-2">
                <Zap size={14} /> Production RAG
              </h3>
              <span className="text-xs px-2 py-0.5 bg-primary-neon/20 text-primary-neon rounded border border-primary-neon/30">RRF + Reranker</span>
            </div>
            <div className="relative z-10 flex items-end justify-between">
              <div>
                <div className="text-sm text-primary-neon/80 mb-1">Precision Score</div>
                <div className="text-4xl font-extrabold text-white flex items-center gap-2">
                  0.84 <span className="text-base text-green-400 flex items-center"><ArrowUpRight size={18}/> +38%</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>

    </motion.div>
  );
}
