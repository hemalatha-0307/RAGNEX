import { useEffect, useState } from 'react';
import { Network, Database, Layers, Activity } from 'lucide-react';
import { fetchGraphStats, fetchGraphHealth, type GraphStats } from '../lib/graphApi';

export default function KnowledgeGraph() {
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('checking...');

  useEffect(() => {
    const loadData = async () => {
      try {
        const health = await fetchGraphHealth();
        setStatus(health.status);
        
        if (health.status === 'connected') {
            const data = await fetchGraphStats();
            setStats(data);
        } else {
            setError(health.message || "Neo4j is not connected.");
        }
      } catch (err) {
        setError('Failed to load graph data');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex items-center gap-2 text-gray-400">
          <Activity className="animate-spin text-primary-neon" size={20} />
          Loading Knowledge Graph...
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
          <Network className="text-primary-neon" size={28} />
          Knowledge Graph Overview
        </h1>
        <p className="text-gray-400 flex items-center gap-2">
            Status: <span className={status === 'connected' ? 'text-emerald-400' : 'text-red-400'}>{status}</span>
        </p>
      </div>

      {error && status !== 'connected' && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl text-red-400 mb-8">
          {error}. Please ensure Neo4j is running at neo4j://127.0.0.1:7687 and credentials match backend/.env.
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white/5 border border-white/10 p-6 rounded-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Layers size={80} />
            </div>
            <p className="text-sm text-gray-400 font-medium mb-1">Documents Indexed</p>
            <p className="text-4xl font-bold text-white">{stats.documents}</p>
          </div>
          
          <div className="bg-white/5 border border-white/10 p-6 rounded-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Database size={80} />
            </div>
            <p className="text-sm text-gray-400 font-medium mb-1">Extracted Entities</p>
            <p className="text-4xl font-bold text-emerald-400">{stats.entities}</p>
          </div>
          
          <div className="bg-white/5 border border-white/10 p-6 rounded-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Network size={80} />
            </div>
            <p className="text-sm text-gray-400 font-medium mb-1">Semantic Relationships</p>
            <p className="text-4xl font-bold text-primary-neon">{stats.relationships}</p>
          </div>
        </div>
      )}

      {stats?.top_types && stats.top_types.length > 0 && (
          <div className="bg-[#0f1115] border border-white/10 p-6 rounded-xl">
              <h2 className="text-xl font-bold text-white mb-6 border-b border-white/10 pb-4">Top Entity Types</h2>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  {stats.top_types.map((type, idx) => (
                      <div key={idx} className="bg-white/5 border border-white/10 p-4 rounded-lg flex flex-col items-center justify-center text-center">
                          <span className="text-2xl font-bold text-white mb-1">{type.count}</span>
                          <span className="text-xs text-gray-400 uppercase tracking-wider">{type.type || 'Unknown'}</span>
                      </div>
                  ))}
              </div>
          </div>
      )}

      <div className="mt-8 bg-[#0f1115] border border-white/10 p-6 rounded-xl h-64 flex items-center justify-center text-center">
          <div>
              <Network className="mx-auto mb-4 text-gray-500 opacity-50" size={48} />
              <h3 className="text-lg font-medium text-gray-300">Graph Visualization</h3>
              <p className="text-gray-500 mt-2 text-sm max-w-md mx-auto">
                  To explore the graph visually, open the <a href="http://localhost:7474" target="_blank" rel="noreferrer" className="text-primary-neon hover:underline">Neo4j Browser</a> and log in with your credentials.
              </p>
          </div>
      </div>
    </div>
  );
}
