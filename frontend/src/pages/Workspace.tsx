import { useState, useRef, useEffect } from 'react';
import {
  Send, User, Sparkles, FileText, ArrowUpRight, Zap, Target, Search,
  Clock, MessageSquare, ChevronRight, BookOpen, BadgeCheck, Menu, Trash2, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { cn } from '../lib/utils';
import { useInsightsRail } from '../context/InsightsRailContext';

type Citation = {
  source: string;
  page: number;
  text: string;
  similarity_score: number;
  confidence_score: number;
};

type Message = {
  id: string;
  role: 'user' | 'ai';
  content: string;
  citations?: Citation[];
  isLoading?: boolean;
  metadata?: { latency: number; confidence: number };
};

type ChatSession = {
  id: string;
  title: string;
  messages: Message[];
  activeCitations: Citation[] | null;
  timestamp: number;
};

const SUGGESTIONS = [
  "How many active satellites are in Earth orbit?",
  "What is the role of SpaceX in the launch market?",
  "Explain the booting process",
];

function Loader2({ size, className }: { size: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

function getSessions(userEmail: string): ChatSession[] {
  try {
    const key = `ragnex_sessions_v2_${userEmail}`;
    const data = window.localStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function saveSessions(userEmail: string, sessions: ChatSession[]) {
  try {
    const key = `ragnex_sessions_v2_${userEmail}`;
    window.localStorage.setItem(key, JSON.stringify(sessions));
  } catch (e) {
    console.error("Failed to save sessions to localStorage", e);
  }
}

export default function Workspace({ userEmail }: { userEmail: string }) {
  const { setContent, setIsOpen } = useInsightsRail();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; sessionId: string } | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [activeCitations, setActiveCitations] = useState<Citation[] | null>(null);
  const [activeDocument, setActiveDocument] = useState<string | null>(null);
  
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* Close global rail on this page — evidence is inlined right */
  useEffect(() => {
    setContent(null);
    setIsOpen(false);
  }, [setContent, setIsOpen]);

  // Click outside to close context menu
  useEffect(() => {
    const handleGlobalClick = () => setContextMenu(null);
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  // Init sessions on mount (Persistence and Backend Sync)
  useEffect(() => {
    const init = async () => {
      // Clear ALL old shared keys and other users' keys
      const allKeys = Object.keys(window.localStorage);
      for (const key of allKeys) {
        const isSharedOld = key === 'ragnex_chat_sessions';
        const isOtherUser = key.startsWith('ragnex_sessions_v2_') && key !== `ragnex_sessions_v2_${userEmail}`;
        if (isSharedOld || isOtherUser) {
          window.localStorage.removeItem(key);
        }
      }

      const localLoaded = getSessions(userEmail);
      let finalSessions = [...localLoaded];

      try {
        const res = await axios.get('http://localhost:8000/workspace/history', {
          params: { user_id: userEmail }
        });
        const backendHistory = res.data;

        if (backendHistory && backendHistory.length > 0) {
          const sessionMap = new Map<string, ChatSession>();
          const sortedBackend = [...backendHistory].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

          for (const item of sortedBackend) {
            if (!sessionMap.has(item.session_id)) {
              let tentativeTitle = item.query.split(' ').slice(0, 5).join(' ');
              tentativeTitle = tentativeTitle.charAt(0).toUpperCase() + tentativeTitle.slice(1);
              sessionMap.set(item.session_id, {
                id: item.session_id,
                title: tentativeTitle,
                messages: [
                  {
                    id: '1',
                    role: 'ai',
                    content: 'RAGNEX Hybrid Workspace initialized. Query the vector database or construct complex analytical prompts below.',
                  }
                ],
                activeCitations: null,
                timestamp: new Date(item.timestamp).getTime()
              });
            }
            const session = sessionMap.get(item.session_id)!;
            session.messages.push({
              id: 'user-' + item.timestamp,
              role: 'user',
              content: item.query
            });
            session.messages.push({
              id: 'ai-' + item.timestamp,
              role: 'ai',
              content: item.response_preview + (item.response_preview.endsWith('...') ? '' : '...'),
              metadata: { latency: item.latency_ms, confidence: item.confidence }
            });
            session.timestamp = new Date(item.timestamp).getTime();
          }

          const recoveredSessions = Array.from(sessionMap.values());
          const localIds = new Set(localLoaded.map(s => s.id));

          for (const rs of recoveredSessions) {
            if (!localIds.has(rs.id)) {
              finalSessions.push(rs);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load backend history", err);
      }

      if (finalSessions.length > 0) {
        finalSessions.sort((a, b) => b.timestamp - a.timestamp);
        setSessions(finalSessions);
        setCurrentSessionId(finalSessions[0].id);
        setMessages(finalSessions[0].messages);
        setActiveCitations(finalSessions[0].activeCitations);
        saveSessions(userEmail, finalSessions);
      } else {
        createNewSession();
      }
    };
    init();
  }, [userEmail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Session',
      messages: [
        {
          id: '1',
          role: 'ai',
          content: 'RAGNEX Hybrid Workspace initialized. Query the vector database or construct complex analytical prompts below.',
        }
      ],
      activeCitations: null,
      timestamp: Date.now(),
    };
    
    setSessions(prev => {
        const next = [newSession, ...prev];
        saveSessions(userEmail, next);
        return next;
    });
    setCurrentSessionId(newSession.id);
    setMessages(newSession.messages);
    setActiveCitations(null);
  };

  const updateCurrentSession = (updatedMessages: Message[], updatedCitations: Citation[] | null, newTitle?: string) => {
    setMessages(updatedMessages);
    setActiveCitations(updatedCitations);

    setSessions(prev => {
      const next = prev.map(s => {
        if (s.id === currentSessionId) {
          return {
            ...s,
            messages: updatedMessages,
            activeCitations: updatedCitations,
            title: newTitle || s.title,
            timestamp: Date.now()
          };
        }
        return s;
      });
      next.sort((a, b) => b.timestamp - a.timestamp);
      saveSessions(userEmail, next);
      return next;
    });
  };

  const switchSession = (id: string) => {
    const target = sessions.find(s => s.id === id);
    if (target) {
      setCurrentSessionId(target.id);
      setMessages(target.messages);
      setActiveCitations(target.activeCitations);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, sessionId: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, sessionId });
  };

  const handleConfirmDelete = async () => {
    if (!sessionToDelete) return;
    const id = sessionToDelete;

    try {
      await axios.delete(`http://localhost:8000/workspace/history/${id}`, { params: { user_id: userEmail } });
      
      setSessions(prev => {
        const next = prev.filter(s => s.id !== id);
        saveSessions(userEmail, next);
        
        // Handle active session switching
        if (id === currentSessionId) {
          if (next.length > 0) {
            setCurrentSessionId(next[0].id);
            setMessages(next[0].messages);
            setActiveCitations(next[0].activeCitations);
          } else {
            // This is slightly tricky - we calling createNewSession which also sets state.
            // Better to return the new state directly or use the setter.
            return next; 
          }
        }
        return next;
      });

      if (id === currentSessionId && sessions.length === 1) {
          createNewSession();
      }

    } catch (err) {
      console.error("Failed to delete session", err);
    } finally {
      setSessionToDelete(null);
    }
  };

  /* ─── Send handler ─────────────────────────────────────────── */
  const handleSend = async (text: string = input) => {
    if (!text.trim()) return;

    console.log("ACTIVE DOCUMENT:", activeDocument);

    const isFirstUserMessage = messages.length === 1 && messages[0].role === 'ai';

    const userMsg: Message     = { id: Date.now().toString(), role: 'user', content: text };
    const loadingMsg: Message  = { id: (Date.now() + 1).toString(), role: 'ai', content: '', isLoading: true };

    const intermediateMessages = [...messages, userMsg, loadingMsg];
    
    let tentativeTitle = sessions.find(s => s.id === currentSessionId)?.title;
    if (isFirstUserMessage) {
      const words = text.trim().split(/\s+/);
      tentativeTitle = words.slice(0, 5).join(' ');
      tentativeTitle = tentativeTitle.charAt(0).toUpperCase() + tentativeTitle.slice(1);
    }

    // IMMEDIATELY reset all stale states before the API call!
    updateCurrentSession(intermediateMessages, null, tentativeTitle);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      const t0 = performance.now();
      const res = await axios.post('http://localhost:8000/ask', { 
        query: text,
        selected_document: activeDocument
      });
      const latency = Math.round(performance.now() - t0);

      const answerText = res.data.answer || "";
      const isFallback = 
        !res.data.citations || 
        res.data.citations.length === 0 || 
        answerText.includes("Not enough information");

      const finalMsg: Message = {
        ...loadingMsg,
        content: answerText,
        citations: isFallback ? [] : res.data.citations,
        isLoading: false,
        metadata: isFallback ? undefined : { latency, confidence: res.data.confidence_score || 0 },
      };

      const finalMessages = intermediateMessages.map(m => m.id === loadingMsg.id ? finalMsg : m);
      const finalCitations = isFallback ? [] : res.data.citations;

      updateCurrentSession(finalMessages, finalCitations, tentativeTitle);

      // Sync to backend with user_id for strict isolation
      axios.post('http://localhost:8000/workspace/history', {
        session_id: currentSessionId,
        query: text,
        response_preview: res.data.answer.substring(0, 50),
        confidence: isFallback ? 0 : (res.data.confidence_score || 0),
        latency_ms: latency,
        sources: isFallback ? 0 : res.data.citations.length,
        timestamp: new Date().toISOString(),
        user_id: userEmail
      }).catch(err => console.error('Error syncing history to backend:', err));

    } catch (err: any) {
      const errorMsg: Message = { 
        ...loadingMsg, 
        content: 'Error querying the RAGNEX pipeline.', 
        isLoading: false 
      };
      const finalMessages = intermediateMessages.map(m => m.id === loadingMsg.id ? errorMsg : m);
      updateCurrentSession(finalMessages, activeCitations, tentativeTitle);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  return (
    <div className="absolute inset-0 flex overflow-hidden">

      {/* ════════════════════════════════════════════════════
          LEFT — Session / query history (ChatGPT Style)
      ════════════════════════════════════════════════════ */}
      <aside className={cn(
        "hidden lg:flex flex-col border-r border-white/8 bg-white backdrop-blur-xl shrink-0 transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
        isSidebarOpen ? "w-56 xl:w-64 opacity-100" : "w-0 opacity-0 border-r-0 overflow-hidden"
      )}>
        <div className="w-56 xl:w-64 flex flex-col h-full flex-1">
          <div className="h-12 border-b border-white/8 flex items-center px-4 gap-2 shrink-0">
            <Clock size={14} className="text-gray-500" />
            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Query History</span>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-1">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => switchSession(s.id)}
                onContextMenu={(e) => handleContextMenu(e, s.id)}
                className={cn(
                  "w-full text-left flex items-start gap-2 px-3 py-2.5 rounded-xl transition-all duration-200 group",
                  s.id === currentSessionId
                    ? "bg-primary-neon/10 border border-primary-neon/20"
                    : "hover:bg-white/5 border border-transparent"
                )}
              >
                <MessageSquare
                  size={13}
                  className={cn("mt-0.5 shrink-0", s.id === currentSessionId ? "text-primary-neon" : "text-gray-600 group-hover:text-gray-400")}
                />
                <div className="flex flex-col min-w-0">
                  <span className={cn(
                    "text-xs font-medium leading-tight truncate",
                    s.id === currentSessionId ? "text-black" : "text-gray-700 group-hover:text-black"
                  )}>
                    {s.title}
                  </span>
                  <span className="text-[10px] text-gray-600 mt-0.5">
                    {new Date(s.timestamp).toLocaleString(undefined, {
                      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    })}
                  </span>
                </div>
                {s.id === currentSessionId && <ChevronRight size={12} className="text-primary-neon ml-auto mt-0.5 shrink-0" />}
              </button>
            ))}
          </div>

          {/* New session button */}
          <div className="p-3 border-t border-white/8 shrink-0">
            <button 
              onClick={createNewSession}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-gray-400 hover:text-white transition-all"
            >
              <Sparkles size={13} /> New Session
            </button>
          </div>
        </div>
      </aside>

      {/* ════════════════════════════════════════════════════
          CENTER — Main conversation workspace
      ════════════════════════════════════════════════════ */}
      <main className="flex-1 flex flex-col min-w-0 bg-white h-full overflow-hidden">

        {/* Top strip */}
        <div className="h-12 border-b border-white/8 flex items-center justify-between px-5 shrink-0 bg-white">
          <div className="flex items-center gap-3 text-xs font-bold text-gray-500 uppercase tracking-wider">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1 rounded-md hover:bg-white/10 text-gray-400 hover:text-white transition-colors flex items-center justify-center -ml-1.5"
              title="Toggle Sidebar"
            >
              <Menu size={16} />
            </button>
            <span className="flex items-center gap-2"><Sparkles size={13} className="text-gray-500" /> Workspace Session</span>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-5 pb-6 flex flex-col gap-5">
          <AnimatePresence initial={false}>
            {messages.map(msg => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col w-full"
              >
                {msg.role === 'user' ? (
                  /* ── User message ── */
                  <div className="flex items-start gap-3 justify-end">
                    <div className="max-w-[80%] bg-gray-50 border border-black/20 rounded-2xl rounded-tr-sm px-4 py-3">
                      <p className="text-[15px] text-black font-medium leading-relaxed">{msg.content}</p>
                    </div>
                    <div className="h-8 w-8 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5">
                      <User size={15} className="text-gray-300" />
                    </div>
                  </div>
                ) : (
                  /* ── AI message ── */
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-xl bg-gradient-primary shadow-glow flex items-center justify-center shrink-0">
                      <Zap size={15} className="text-white" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="border border-black rounded-2xl rounded-tl-sm p-4 shadow-sm bg-white">
                        {msg.isLoading ? (
                          <div className="flex items-center gap-2">
                            <Loader2 size={16} className="animate-spin text-primary-neon" />
                            <span className="text-sm text-primary-neon animate-pulse font-medium">Finding Answer...</span>
                          </div>
                        ) : (
                          <div className="prose text-black max-w-none break-words">
                            {msg.content.split('\n').map((line, i) => (
                              <p key={i} className="mb-2 last:mb-0 text-black text-[14px] leading-relaxed">{line}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={messagesEndRef} className="h-2 shrink-0" />
        </div>

        {/* Sticky Form container (No absolute positioning - completely fixes layout shifts) */}
        <div className="w-full shrink-0 px-5 pb-6 pt-2 bg-white relative z-20">
          <div className="flex flex-col max-w-3xl mx-auto w-full relative">
            <AnimatePresence>
              {messages.length === 1 && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute bottom-full mb-3 left-0 w-full flex flex-wrap gap-2 z-10 px-2 lg:px-0">
                  {SUGGESTIONS.map((sug, i) => (
                    <button
                      key={i}
                      onClick={() => handleSend(sug)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-700 hover:bg-white/10 hover:text-black shadow-xl backdrop-blur-sm transition-all"
                    >
                      <ArrowUpRight size={12} className="text-primary-neon" /> {sug}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="relative group w-full mt-auto">
              <div className="absolute -inset-0.5 bg-gradient-to-r from-primary-indigo to-primary-neon rounded-2xl blur opacity-15 group-hover:opacity-35 transition duration-500" />
              <div className="relative flex items-center bg-white border border-white/10 rounded-2xl shadow-2xl overflow-hidden px-4 py-2">
                <Sparkles size={18} className="text-gray-600 shrink-0" />
                <textarea
                  ref={textareaRef}
                  className="flex-1 max-h-40 min-h-[42px] bg-transparent text-black outline-none resize-none px-3 pt-2.5 pb-2 placeholder-gray-600 font-medium text-[14px]"
                  rows={1}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${e.target.scrollHeight}px`;
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Message RAGNEX..."
                />
                <button
                  onClick={() => handleSend(input)}
                  disabled={!input.trim()}
                  className="h-9 w-9 flex shrink-0 items-center justify-center rounded-xl bg-white/10 text-white disabled:opacity-25 disabled:cursor-not-allowed hover:bg-gradient-primary hover:shadow-glow transition-all active:scale-95 border border-white/10 hover:border-transparent"
                >
                  <Send size={16} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>
        </div>

      </main>



      {/* ───── Context Menu ───────────────────────────────────── */}
      <AnimatePresence>
        {contextMenu && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.1 }}
            style={{ top: contextMenu.y, left: contextMenu.x }}
            className="fixed z-[999] min-w-[160px] bg-[#131317] border border-white/10 rounded-xl shadow-2xl p-1.5 backdrop-blur-xl"
          >
            <button
              onClick={() => {
                setSessionToDelete(contextMenu.sessionId);
                setContextMenu(null);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <Trash2 size={13} />
              Delete chat
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ───── Confirmation Modal ──────────────────────────────── */}
      <AnimatePresence>
        {sessionToDelete && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSessionToDelete(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-sm bg-[#131317] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="p-6">
                <h3 className="text-lg font-bold text-white mb-2">Delete this chat?</h3>
                <p className="text-sm text-gray-400 leading-relaxed">
                  This thread and all its associated context will be permanently removed from your history. This action cannot be undone.
                </p>
              </div>
              <div className="flex border-t border-white/5">
                <button
                  onClick={() => setSessionToDelete(null)}
                  className="flex-1 px-4 py-4 text-xs font-bold text-gray-400 hover:text-white hover:bg-white/5 transition-all outline-none border-r border-white/5"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmDelete}
                  className="flex-1 px-4 py-4 text-xs font-bold text-red-500 hover:bg-red-500/10 transition-all outline-none"
                >
                  Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
