import { useState, useRef, useEffect } from 'react';
import { Send, User, Sparkles, FileText, ArrowRight, ArrowUpRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { cn } from '../lib/utils';

type Citation = {
  source: string;
  page: number;
  text: string;
};

type Message = {
  id: string;
  role: 'user' | 'ai';
  content: string;
  citations?: Citation[];
  isLoading?: boolean;
};

const SUGGESTIONS = [
  "Summarize the main findings",
  "What is the key methodology?",
  "Extract the core metrics",
  "Explain the conclusion"
];

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    { 
      id: '1', 
      role: 'ai', 
      content: 'Hello! I am your Ask My Document AI. I have access to your indexed knowledge base.\n\nHow can I help you today?' 
    }
  ]);
  const [input, setInput] = useState('');
  const [activeDocument, setActiveDocument] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (text: string = input) => {
    if (!text.trim()) return;

    console.log("ACTIVE DOCUMENT:", activeDocument);

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    const loadingAiMsg: Message = { id: (Date.now() + 1).toString(), role: 'ai', content: '', isLoading: true };

    setMessages([...messages, userMsg, loadingAiMsg]);
    setInput('');

    try {
      const response = await axios.post('http://localhost:8000/ask', { 
        query: userMsg.content,
        selected_document: activeDocument
      });
      
      setMessages(prev => prev.map(msg => 
        msg.id === loadingAiMsg.id 
          ? { ...msg, content: response.data.answer, citations: response.data.citations, isLoading: false }
          : msg
      ));
    } catch (err: any) {
      console.error(err);
      setMessages(prev => prev.map(msg => 
        msg.id === loadingAiMsg.id 
          ? { ...msg, content: 'Sorry, I encountered an error communicating with the server.', isLoading: false }
          : msg
      ));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full relative max-w-4xl mx-auto w-full pt-8 pb-32">
      
      <div className="flex-1 overflow-y-auto px-4 pb-12 flex flex-col gap-6 custom-scrollbar">
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div 
              key={msg.id} 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("flex gap-4 max-w-[85%]", msg.role === 'user' ? "ml-auto flex-row-reverse" : "")}
            >
              <div className="shrink-0 mt-1">
                {msg.role === 'user' ? (
                  <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-glow">
                    <User size={18} className="text-white" />
                  </div>
                ) : (
                  <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center">
                    <Sparkles size={18} className="text-primary-neon" />
                  </div>
                )}
              </div>
              
              <div className="flex flex-col gap-2 min-w-0">
                <div className={cn(
                  "px-5 py-3.5 rounded-2xl text-[15px] leading-relaxed shadow-sm w-fit",
                  msg.role === 'user' 
                    ? "bg-white/10 border border-white/10 text-white rounded-tr-sm" 
                    : "bg-transparent text-gray-200"
                )}>
                  {msg.isLoading ? (
                    <div className="flex items-center gap-1.5 h-6 px-1">
                      <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1 }} className="w-1.5 h-1.5 bg-primary-neon rounded-full" />
                      <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-primary-neon rounded-full" />
                      <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-primary-neon rounded-full" />
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>

                {msg.citations && msg.citations.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {msg.citations.map((cit, idx) => (
                      <div key={idx} onClick={() => setActiveDocument(cit.source)} className="group relative cursor-pointer">
                        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-neon/10 border border-primary-neon/20 hover:bg-primary-neon/20 transition-colors">
                          <FileText size={14} className="text-primary-neon" />
                          <span className="text-xs font-medium text-primary-neon/80">Page {cit.page}</span>
                        </div>
                        {/* Tooltip on hover */}
                        <div className="absolute top-full left-0 mt-2 w-72 p-3 bg-gray-900 border border-white/10 rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-20 pointer-events-none">
                          <p className="text-xs text-gray-300 italic">"{cit.text}"</p>
                          <div className="text-[10px] text-gray-500 mt-2 font-mono break-all">{cit.source}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={messagesEndRef} className="h-4" />
      </div>

      <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#0a0a0c] via-[#0a0a0c] to-transparent pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto flex flex-col gap-3">
          
          {messages.length === 1 && (
            <div className="flex flex-wrap gap-2 px-2">
              {SUGGESTIONS.map((sug, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(sug)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-gray-400 hover:bg-white/10 hover:text-white transition-all transform hover:-translate-y-0.5"
                >
                  <ArrowUpRight size={14} className="text-primary-neon" />
                  {sug}
                </button>
              ))}
            </div>
          )}

          <div className="relative group">
            <div className="absolute -inset-0.5 bg-gradient-to-r from-primary-indigo to-primary-neon rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-500"></div>
            <div className="relative flex items-end bg-[#131317] border border-white/10 rounded-2xl shadow-xl overflow-hidden px-4 py-3">
              <textarea
                className="flex-1 max-h-48 min-h-[44px] bg-transparent text-white outline-none resize-none pt-2.5 placeholder-gray-500 font-medium text-[15px]"
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${e.target.scrollHeight}px`;
                }}
                onKeyDown={handleKeyDown}
                placeholder="Ask anything about your documents..."
              />
              <button 
                onClick={() => handleSend(input)}
                disabled={!input.trim()}
                className="mb-1 ml-3 h-10 w-10 flex shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-white disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-glow transition-all active:scale-95"
              >
                <ArrowRight size={20} strokeWidth={2.5} />
              </button>
            </div>
          </div>
          <div className="text-center text-[11px] text-gray-500 font-medium">
            AI can make mistakes. Verify important information with citations.
          </div>
        </div>
      </div>
    </div>
  );
}
