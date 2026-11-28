import React, { useState } from 'react';
import { Zap, Lock, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { motion } from 'framer-motion';

export type Role = 'admin' | 'user';
export type UserData = { email: string; role: Role };

interface LoginProps {
  onLogin: (user: UserData) => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (email === 'admin@ragnex.com' && password === 'admin123') {
      onLogin({ email, role: 'admin' });
    } else if (email === 'user1@ragnex.com' && password === 'user123') {
      onLogin({ email, role: 'user' });
    } else if (email === 'user2@ragnex.com' && password === 'user123') {
      onLogin({ email, role: 'user' });
    } else {
      setError('Invalid credentials. Please try again.');
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0a0a0c] flex items-center justify-center relative overflow-hidden font-sans">
      {/* Background decorations */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary-indigo/20 rounded-full blur-[120px]" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-primary-neon/20 rounded-full blur-[120px]" />

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md p-8 bg-[#131317]/80 backdrop-blur-xl border border-white/10 rounded-3xl shadow-2xl"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="h-14 w-14 rounded-2xl bg-gradient-primary flex items-center justify-center shadow-glow mb-4">
            <Zap size={28} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Welcome to RAGNEX</h1>
          <p className="text-sm text-gray-400 mt-2 text-center">Enter your credentials to access the workspace.</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <div className="relative group">
              <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary-neon transition-colors" />
              <input 
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-11 py-3.5 text-white placeholder-gray-500 outline-none focus:border-primary-neon/50 focus:bg-white/10 transition-all text-sm font-medium"
              />
            </div>
          </div>
          
          <div>
            <div className="relative group">
              <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 group-focus-within:text-primary-neon transition-colors" />
              <input 
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-12 py-3.5 text-white placeholder-gray-500 outline-none focus:border-primary-neon/50 focus:bg-white/10 transition-all text-sm font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors outline-none"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-red-400 text-sm font-medium text-center bg-red-400/10 py-2 rounded-lg border border-red-400/20">
              {error}
            </div>
          )}

          <button 
            type="submit"
            className="w-full relative group overflow-hidden rounded-xl bg-white/10 border border-white/10 p-px mt-2 hover:shadow-glow transition-all active:scale-[0.98]"
          >
            <div className="absolute inset-0 bg-gradient-primary opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative flex items-center justify-center gap-2 bg-[#131317] group-hover:bg-transparent px-6 py-3.5 rounded-[11px] transition-colors duration-300">
              <span className="text-sm font-bold text-white tracking-wide">Sign In</span>
              <ArrowRight size={16} className="text-white" />
            </div>
          </button>
        </form>
        
        <div className="mt-8 text-center border-t border-white/5 pt-6">
          <p className="text-xs text-gray-500 font-medium">
            Admin: admin@ragnex.com / admin123<br/>
            User: user1@ragnex.com / user123
          </p>
        </div>
      </motion.div>
    </div>
  );
}
