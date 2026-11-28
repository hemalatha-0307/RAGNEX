import { useState } from 'react';
import { Target, CheckCircle, Search, FileText, ArrowUpRight, ArrowDownRight, Activity, Zap } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, AreaChart, Area, Legend } from 'recharts';
import { motion } from 'framer-motion';
import { cn } from '../lib/utils';

// Mock Data
const TREND_DATA = [
  { name: 'Mon', faithfulness: 75, relevancy: 80, precision: 70 },
  { name: 'Tue', faithfulness: 78, relevancy: 82, precision: 74 },
  { name: 'Wed', faithfulness: 82, relevancy: 85, precision: 76 },
  { name: 'Thu', faithfulness: 85, relevancy: 87, precision: 80 },
  { name: 'Fri', faithfulness: 89, relevancy: 89, precision: 85 },
  { name: 'Sat', faithfulness: 91, relevancy: 92, precision: 88 },
  { name: 'Sun', faithfulness: 94, relevancy: 95, precision: 91 },
];

const COMPARISON_DATA = [
  { name: 'Naive RAG', precision: 65, recall: 70 },
  { name: 'Hybrid (BM25+Dense)', precision: 88, recall: 85 },
  { name: 'Production (Hybrid+RRF+Rerank)', precision: 95, recall: 94 },
];

export default function EvalDashboard() {
  
  const MetricCard = ({ title, value, delta, isPositive, icon: Icon, delay }: any) => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      className="glass-panel p-6 relative overflow-hidden group"
    >
      <div className="absolute -inset-0.5 bg-gradient-to-br from-primary-neon/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
      
      <div className="flex justify-between items-start mb-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center pointer-events-none">
            <Icon size={20} className="text-gray-300 group-hover:text-primary-neon transition-colors" />
          </div>
          <span className="font-semibold text-gray-300 text-sm tracking-wide uppercase">{title}</span>
        </div>
        <div className={cn("flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full", isPositive ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400")}>
          {isPositive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {delta}
        </div>
      </div>
      
      <div className="flex items-end gap-2">
        <div className="text-4xl font-extrabold text-white tracking-tighter">{value}<span className="text-2xl text-gray-500">%</span></div>
      </div>

      {/* Mini Trend Area */}
      <div className="h-16 w-full mt-4 -mb-2">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={TREND_DATA}>
            <defs>
              <linearGradient id={`grad-${title}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={isPositive ? "#10b981" : "#8b5cf6"} stopOpacity={0.3}/>
                <stop offset="95%" stopColor={isPositive ? "#10b981" : "#8b5cf6"} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="faithfulness" stroke={isPositive ? "#10b981" : "#8b5cf6"} strokeWidth={2} fill={`url(#grad-${title})`} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </motion.div>
  );

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#131317] border border-white/10 p-4 rounded-xl shadow-2xl">
          <p className="text-sm font-bold text-white mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-xs font-medium mb-1">
              <div className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-gray-400 capitalize">{entry.name}:</span>
              <span className="text-white">{entry.value}%</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="flex flex-col gap-8 w-full pt-8 pb-32 px-4 max-w-7xl mx-auto">
      
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
          <Activity className="text-primary-neon" size={28} />
          Telemetry & Evaluation
        </h2>
        <p className="text-gray-400">RAGAS benchmark scores testing context retrieval quality and generative correctness across your synthetic dataset.</p>
      </div>

      {/* Top 4 Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <MetricCard title="Faithfulness" value="94" delta="+4.2%" isPositive={true} icon={CheckCircle} delay={0.1} />
        <MetricCard title="Answer Relevancy" value="95" delta="+2.1%" isPositive={true} icon={Target} delay={0.2} />
        <MetricCard title="Context Precision" value="91" delta="+12.4%" isPositive={true} icon={Search} delay={0.3} />
        <MetricCard title="Context Recall" value="88" delta="-1.2%" isPositive={false} icon={FileText} delay={0.4} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Trend Chart */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="glass-panel p-6 flex flex-col gap-6 h-[400px]">
          <div>
            <h3 className="text-lg font-bold text-white">Metric Trends Over Time</h3>
            <p className="text-sm text-gray-400">Continuous evaluation running post-deployment</p>
          </div>
          <div className="flex-1 w-full min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={TREND_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                <RechartsTooltip content={<CustomTooltip />} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <Line type="smooth" dataKey="faithfulness" name="Faithfulness" stroke="#10b981" strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
                <Line type="smooth" dataKey="relevancy" name="Relevancy" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
                <Line type="smooth" dataKey="precision" name="Precision" stroke="#a855f7" strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Architecture Comparison */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="glass-panel p-6 flex flex-col gap-6 h-[400px]">
          <div>
            <h3 className="text-lg font-bold text-white">Architecture A/B Testing</h3>
            <p className="text-sm text-gray-400">Comparing Retrieval Performance</p>
          </div>
          <div className="flex-1 w-full min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={COMPARISON_DATA} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barSize={32}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="precision" name="Precision" fill="#a855f7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="recall" name="Recall" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      </div>

      {/* Benchmarking Table */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="glass-panel overflow-hidden border border-white/10">
        <div className="p-6 border-b border-white/10 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white mb-1">Retrieval Latency & Chunking Benchmarks</h3>
            <p className="text-sm text-gray-400">System latency profiling against 50 concurrent QA evaluation threads.</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-primary-neon/10 border border-primary-neon/20 rounded-full text-xs font-semibold text-primary-neon">
            <Zap size={14} /> Production Cluster Active
          </div>
        </div>
        
        <div className="w-full overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-white/5 text-gray-400 text-xs uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4 font-semibold">Architecture Profile</th>
                <th className="px-6 py-4 font-semibold">Chunk Size</th>
                <th className="px-6 py-4 font-semibold">Top-K Docs</th>
                <th className="px-6 py-4 font-semibold">Retrieval Latency</th>
                <th className="px-6 py-4 font-semibold">Rerank Latency</th>
                <th className="px-6 py-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-gray-300">
              <tr className="hover:bg-white/5 transition-colors">
                <td className="px-6 py-4 font-medium text-white flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-gray-500"></div> Naive (Dense Only)</td>
                <td className="px-6 py-4">1000 tokens</td>
                <td className="px-6 py-4">3</td>
                <td className="px-6 py-4 font-mono text-xs">~45ms</td>
                <td className="px-6 py-4 font-mono text-xs text-gray-500">N/A</td>
                <td className="px-6 py-4 text-right"><span className="px-2 py-1 bg-gray-500/20 text-gray-400 rounded text-xs font-bold">Deprecated</span></td>
              </tr>
              <tr className="hover:bg-white/5 transition-colors">
                <td className="px-6 py-4 font-medium text-white flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-blue-500"></div> Hybrid (Dense + BM25)</td>
                <td className="px-6 py-4">500 tokens</td>
                <td className="px-6 py-4">5</td>
                <td className="px-6 py-4 font-mono text-xs text-yellow-400">~120ms</td>
                <td className="px-6 py-4 font-mono text-xs text-gray-500">N/A</td>
                <td className="px-6 py-4 text-right"><span className="px-2 py-1 bg-blue-500/20 text-blue-400 rounded text-xs font-bold">Staging</span></td>
              </tr>
              <tr className="hover:bg-white/5 transition-colors bg-primary-neon/5">
                <td className="px-6 py-4 font-medium text-primary-neon flex items-center gap-2"><div className="h-2 w-2 rounded-full bg-primary-neon shadow-glow"></div> Production (Hybrid + Rerank)</td>
                <td className="px-6 py-4 text-white">500 tokens (50 overlap)</td>
                <td className="px-6 py-4 text-white">RRF(10) → CrossEnc(5)</td>
                <td className="px-6 py-4 font-mono text-xs text-yellow-400">~120ms</td>
                <td className="px-6 py-4 font-mono text-xs text-red-400">~250ms</td>
                <td className="px-6 py-4 text-right"><span className="px-2 py-1 bg-green-500/20 text-green-400 border border-green-500/30 rounded text-xs font-bold shadow-[0_0_10px_rgba(34,197,94,0.2)]">Active</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </motion.div>

    </div>
  );
}
