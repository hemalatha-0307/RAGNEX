import { useEffect, useState, useRef } from 'react';
import { TerminalSquare, Activity, Zap, ServerCrash, Cpu, Database, Network, RefreshCw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';
import { motion } from 'framer-motion';
import axios from 'axios';
import { useInsightsRail } from '../context/InsightsRailContext';

const POLL_INTERVAL_MS = 5000;   // poll every 5s
const MAX_POINTS       = 24;     // keep last 24 data-points (~2 mins of history)

interface MetricsPoint {
  time: string;
  reqs: number;
  errors: number;
  latency: number;
}

interface LiveMetrics {
  window_requests: number;
  window_errors: number;
  window_avg_latency_ms: number;
  total_requests: number;
  total_errors: number;
  error_rate_pct: number;
  uptime_seconds: number;
  status: string;
}

function formatUptime(secs: number) {
  if (secs < 60)   return `${secs}s`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ${secs % 60}s`;
  return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`;
}

function nowLabel() {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function Ops() {
  const { setContent, setIsOpen } = useInsightsRail();

  const [data,       setData]       = useState<MetricsPoint[]>([]);
  const [live,       setLive]       = useState<LiveMetrics | null>(null);
  const [apiStatus,  setApiStatus]  = useState<'ok' | 'error' | 'connecting'>('connecting');
  const [lastPoll,   setLastPoll]   = useState<string>('—');
  const logsRef = useRef<HTMLDivElement>(null);
  const [logLines, setLogLines]     = useState<{ level: string; msg: string }[]>([]);

  /* ─── Poll /metrics every 2.5 s ─────────────────────────────────── */
  useEffect(() => {
    const tick = async () => {
      try {
        const res = await axios.get<LiveMetrics>('http://localhost:8000/metrics');
        const m   = res.data;
        setLive(m);
        setApiStatus('ok');
        setLastPoll(nowLabel());

        const point: MetricsPoint = {
          time:    nowLabel(),
          reqs:    m.window_requests,
          errors:  m.window_errors,
          latency: m.window_avg_latency_ms,
        };

        setData(prev => {
          const next = [...prev, point];
          return next.length > MAX_POINTS ? next.slice(next.length - MAX_POINTS) : next;
        });

        // Build a real log line
        const level = m.window_errors > 0 ? 'ERROR' : 'INFO';
        const msg   = m.window_requests === 0
          ? 'No requests in this window'
          : `${m.window_requests} req(s) · avg ${m.window_avg_latency_ms}ms · ${m.window_errors} err(s)`;

        setLogLines(prev => {
          const next = [...prev, { level, msg }];
          return next.length > 60 ? next.slice(next.length - 60) : next;
        });

      } catch {
        setApiStatus('error');
        setLogLines(prev => [...prev, { level: 'WARN', msg: 'Cannot reach backend — retrying...' }]);
      }
    };

    tick(); // immediate first poll
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  /* Auto-scroll cluster logs */
  useEffect(() => {
    if (logsRef.current) {
      logsRef.current.scrollTop = logsRef.current.scrollHeight;
    }
  }, [logLines]);

  /* ─── Right rail cluster logs ────────────────────────────────────── */
  useEffect(() => {
    const RailContent = (
      <div className="flex flex-col gap-4 h-full">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary-neon font-bold text-sm tracking-wide">
            <ServerCrash size={16} /> CLUSTER LOGS
          </div>
          <span className="text-[10px] text-gray-600 font-mono">live · {POLL_INTERVAL_MS / 1000}s interval</span>
        </div>

        <div
          ref={logsRef}
          className="flex-1 bg-[#050505] p-3 rounded-lg border border-white/5 overflow-y-auto custom-scrollbar flex flex-col gap-1 min-h-0"
          style={{ maxHeight: 'calc(100vh - 200px)' }}
        >
          {logLines.length === 0 ? (
            <span className="text-[10px] font-mono text-gray-600">Awaiting first poll...</span>
          ) : (
            logLines.map((l, i) => (
              <div key={i} className="text-[10px] font-mono text-gray-400 leading-relaxed">
                <span className={
                  l.level === 'ERROR' ? 'text-red-400'    :
                  l.level === 'WARN'  ? 'text-yellow-400' :
                                        'text-blue-400'
                }>
                  [{l.level}]
                </span>{' '}
                {l.msg}
              </div>
            ))
          )}
        </div>
      </div>
    );

    setContent(RailContent);
    setIsOpen(true);
  }, [logLines, setContent, setIsOpen]);

  /* ─── Custom tooltip ─────────────────────────────────────────────── */
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload?.length) {
      return (
        <div className="bg-[#131317] border border-white/10 p-3 rounded-xl shadow-2xl text-xs">
          <p className="font-bold text-white mb-1.5">{label}</p>
          {payload.map((e: any, i: number) => (
            <div key={i} className="flex items-center gap-2 mb-0.5">
              <div className="h-2 w-2 rounded-full" style={{ backgroundColor: e.color }} />
              <span className="text-gray-400">{e.name}:</span>
              <span className="text-white font-mono">{e.value}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  const statusColor =
    apiStatus === 'ok'         ? 'text-green-400' :
    apiStatus === 'error'      ? 'text-red-400'   :
                                 'text-yellow-400';

  const statusLabel =
    apiStatus === 'ok'         ? '100% UP'    :
    apiStatus === 'error'      ? 'UNREACHABLE' :
                                 'CONNECTING…';

  return (
    <div className="flex flex-col gap-8 w-full pt-8 pb-32 px-4 max-w-7xl mx-auto">

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <TerminalSquare className="text-primary-neon" size={28} />
            System Telemetry
          </h2>
          <p className="text-gray-400">
            Live production metrics from the RAGNEX FastAPI cluster — polled every {POLL_INTERVAL_MS / 1000}s.
          </p>
        </div>
        {/* Last poll badge */}
        <div className="flex items-center gap-2 text-xs font-mono text-gray-500 mt-1.5 shrink-0">
          <RefreshCw size={12} className="animate-spin" style={{ animationDuration: `${POLL_INTERVAL_MS}ms` }} />
          Last poll: {lastPoll}
        </div>
      </div>

      {/* KPI Cards — real data */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-panel p-5">
          <div className="flex items-center gap-2 mb-2 text-sm font-bold text-gray-400">
            <Network size={16}/> API Health
          </div>
          <div className={`text-2xl font-bold drop-shadow-[0_0_10px_rgba(74,222,128,0.5)] ${statusColor}`}>
            {statusLabel}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-panel p-5">
          <div className="flex items-center gap-2 mb-2 text-sm font-bold text-gray-400">
            <Zap size={16}/> Avg Latency
          </div>
          <div className="text-2xl font-bold text-white">
            {live ? live.window_avg_latency_ms.toFixed(0) : '—'}
            <span className="text-sm text-gray-500">ms</span>
          </div>
          <div className="text-[10px] text-gray-600 font-mono mt-0.5">this window</div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass-panel p-5">
          <div className="flex items-center gap-2 mb-2 text-sm font-bold text-gray-400">
            <Cpu size={16}/> Total Requests
          </div>
          <div className="text-2xl font-bold text-white">
            {live ? live.total_requests.toLocaleString() : '—'}
          </div>
          <div className="text-[10px] text-gray-600 font-mono mt-0.5">
            uptime: {live ? formatUptime(live.uptime_seconds) : '—'}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-panel p-5 border-red-500/20 bg-red-500/5">
          <div className="flex items-center gap-2 mb-2 text-sm font-bold text-red-400">
            <ServerCrash size={16}/> Error Rate
          </div>
          <div className="text-2xl font-bold text-red-400">
            {live ? live.error_rate_pct.toFixed(2) : '—'}
            <span className="text-sm">%</span>
          </div>
          <div className="text-[10px] text-gray-600 font-mono mt-0.5">
            {live ? `${live.total_errors} total errors` : '—'}
          </div>
        </motion.div>

      </div>

      {/* Live Throughput Chart — REAL data */}
      <div className="glass-panel p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Activity size={18} className="text-primary-neon" />
              Live Request Throughput
              <span className="text-[10px] font-mono font-normal text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-0.5 rounded-full ml-1">
                ● Live
              </span>
            </h3>
            <p className="text-sm text-gray-400 mt-0.5">
              Actual requests &amp; errors captured by FastAPI middleware · {data.length} data-points
            </p>
          </div>
          <div className="text-[10px] font-mono text-gray-600">
            window size: {POLL_INTERVAL_MS / 1000}s
          </div>
        </div>

        <div className="h-[340px] w-full">
          {data.length === 0 ? (
            <div className="h-full flex items-center justify-center text-gray-600 text-sm font-mono animate-pulse">
              Awaiting first metric snapshot…
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorReqs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#6366f1" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorErrors" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.5}/>
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorLatency" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="time"
                  stroke="#6b7280"
                  fontSize={10}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                <RechartsTooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="reqs"
                  name="Requests"
                  stroke="#6366f1"
                  strokeWidth={2}
                  fill="url(#colorReqs)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="errors"
                  name="Errors"
                  stroke="#ef4444"
                  strokeWidth={2}
                  fill="url(#colorErrors)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="latency"
                  name="Avg Latency (ms)"
                  stroke="#f59e0b"
                  strokeWidth={1.5}
                  strokeDasharray="4 2"
                  fill="url(#colorLatency)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

    </div>
  );
}
