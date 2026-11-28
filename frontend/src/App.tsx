import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Zap, Database, Layers, User, Activity, Workflow, Search, TerminalSquare, PanelRightClose, PanelRightOpen, X, Network, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from './lib/utils';
import { InsightsRailProvider, useInsightsRail } from './context/InsightsRailContext';

import Pipeline from './pages/Pipeline';
import Workspace from './pages/Workspace';
import Insights from './pages/Insights';
import Ops from './pages/Ops';
import KnowledgeGraph from './pages/KnowledgeGraph';
import Login, { type UserData } from './pages/Login';

function TopNav({ onLogout }: { onLogout: () => void }) {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Database', icon: <Workflow size={18} /> },
    { path: '/insights', label: 'Insights', icon: <Activity size={18} /> },
    { path: '/ops', label: 'Ops', icon: <TerminalSquare size={18} /> },
  ];

  return (
    <nav className="h-[60px] w-full border-b border-white/10 bg-[#0a0a0c]/90 backdrop-blur-md sticky top-0 z-50 flex items-center justify-between px-6">
      <div className="flex items-center gap-10 h-full">
        <Link to="/" className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-gradient-primary flex items-center justify-center shadow-glow">
            <Zap size={14} className="text-white" />
          </div>
          <span className="font-bold text-white tracking-wide text-lg">RAGNEX</span>
        </Link>

        <div className="flex items-center gap-1 h-full">
          {navItems.map(item => {
            const isActive = location.pathname === item.path || (location.pathname === '/' && item.path === '/');
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "relative flex items-center gap-2 px-3 h-full text-sm font-medium transition-colors",
                  isActive ? "text-white" : "text-gray-400 hover:text-gray-200"
                )}
              >
                {item.icon}
                {item.label}
                {isActive && (
                  <motion.div layoutId="navIndicator" className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary-neon rounded-t-full shadow-glow" />
                )}
              </Link>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-4">


        <div 
          onClick={onLogout}
          className="h-8 w-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white cursor-pointer hover:shadow-glow transition-all"
          title="Sign Out"
        >
          <User size={16} />
        </div>
      </div>
    </nav>
  );
}

function RightRail() {
  const { content, isOpen, setIsOpen } = useInsightsRail();

  if (!content) return null;

  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: isOpen ? 320 : 0, opacity: isOpen ? 1 : 0 }}
        className="shrink-0 h-full border-l border-white/10 bg-[#0c0c0f]/80 backdrop-blur-xl overflow-hidden flex flex-col relative z-20"
      >
        <div className="h-12 w-full border-b border-white/5 flex items-center justify-between px-4 sticky top-0 bg-[#0c0c0f]/90 z-10">
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Insights Rail</span>
          <button onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-white transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 w-[320px]">
          {content}
        </div>
      </motion.aside>

      {!isOpen && content && (
        <button
          onClick={() => setIsOpen(true)}
          className="absolute right-0 top-1/2 -translate-y-1/2 bg-white/10 border-y border-l border-white/20 p-2 rounded-l-xl text-primary-neon shadow-glow hover:bg-white/20 transition-all z-30"
        >
          <PanelRightOpen size={20} />
        </button>
      )}
    </>
  );
}

function AppLayout({ onLogout, userEmail }: { onLogout: () => void; userEmail: string }) {
  const [isChatOpen, setIsChatOpen] = useState(false);

  return (
    <div className="flex flex-col h-screen w-full bg-background overflow-hidden text-gray-100 font-sans">
      <TopNav onLogout={onLogout} />
      <div className="flex flex-1 overflow-hidden relative">
        <main className="flex-1 min-w-0 overflow-auto relative custom-scrollbar">

          <div className="max-w-[1400px] mx-auto min-h-full">

            <AnimatePresence mode="wait">
              <Routes>
                <Route path="/" element={<Pipeline />} />
                <Route path="/knowledge" element={<KnowledgeGraph />} />
                <Route path="/insights" element={<Insights />} />
                <Route path="/ops" element={<Ops />} />
              </Routes>
            </AnimatePresence>
          </div>
        </main>
        <RightRail />
        
        <AnimatePresence>
          {isChatOpen && (
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="absolute bottom-24 right-6 w-[850px] max-w-[90vw] h-[600px] max-h-[80vh] bg-white border border-white/10 rounded-2xl shadow-[0_0_40px_rgba(0,0,0,0.8)] overflow-hidden z-50 flex flex-col"
            >
              <div className="h-10 bg-white border-b border-white/10 flex items-center justify-between px-4 shrink-0">
                <span className="text-xs font-bold text-black tracking-wider flex items-center gap-2">
                  <MessageSquare size={14} className="text-primary-neon" /> Workspace Chat
                </span>
                <button onClick={() => setIsChatOpen(false)} className="text-gray-400 hover:text-white transition-colors">
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 relative">
                <Workspace key={userEmail} userEmail={userEmail} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button 
          onClick={() => setIsChatOpen(!isChatOpen)}
          className="absolute bottom-6 right-6 h-14 w-14 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] hover:shadow-[0_0_25px_rgba(99,102,241,0.8)] hover:scale-105 transition-all z-50"
        >
          {isChatOpen ? <X size={24} /> : <MessageSquare size={24} />}
        </button>
      </div>
    </div>
  );
}

function UserLayout({ onLogout, userEmail }: { onLogout: () => void; userEmail: string }) {
  const [isChatOpen, setIsChatOpen] = useState(false);

  return (
    <div className="flex flex-col h-screen w-full bg-[#0a0a0c] overflow-hidden text-gray-100 font-sans relative">
      <button 
        onClick={onLogout}
        className="absolute top-6 right-6 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-sm font-semibold text-gray-300 hover:text-white transition-all z-40"
      >
        Sign Out
      </button>

      <AnimatePresence>
        {isChatOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="absolute bottom-24 right-6 w-[850px] max-w-[90vw] h-[600px] max-h-[80vh] bg-white border border-white/10 rounded-2xl shadow-[0_0_40px_rgba(0,0,0,0.8)] overflow-hidden z-50 flex flex-col"
          >
            <div className="h-10 bg-white border-b border-white/10 flex items-center justify-between px-4 shrink-0">
              <span className="text-xs font-bold text-black tracking-wider flex items-center gap-2">
                <MessageSquare size={14} className="text-primary-neon" /> Workspace Chat
              </span>
              <button onClick={() => setIsChatOpen(false)} className="text-gray-400 hover:text-white transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 relative">
              <Workspace key={userEmail} userEmail={userEmail} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button 
        onClick={() => setIsChatOpen(!isChatOpen)}
        className="absolute bottom-6 right-6 h-14 w-14 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] hover:shadow-[0_0_25px_rgba(99,102,241,0.8)] hover:scale-105 transition-all z-50"
      >
        {isChatOpen ? <X size={24} /> : <MessageSquare size={24} />}
      </button>
    </div>
  );
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserData | null>(() => {
    const saved = localStorage.getItem('ragnex_auth');
    return saved ? JSON.parse(saved) : null;
  });

  const handleLogin = (user: UserData) => {
    localStorage.setItem('ragnex_auth', JSON.stringify(user));
    setCurrentUser(user);
  };

  const handleLogout = () => {
    localStorage.removeItem('ragnex_auth');
    setCurrentUser(null);
  };

  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <Router>
      <InsightsRailProvider>
        {currentUser.role === 'admin' ? (
          <AppLayout onLogout={handleLogout} userEmail={currentUser.email} />
        ) : (
          <UserLayout onLogout={handleLogout} userEmail={currentUser.email} />
        )}
      </InsightsRailProvider>
    </Router>
  );
}
