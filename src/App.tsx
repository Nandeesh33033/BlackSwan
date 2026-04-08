import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, TrendingDown, AlertTriangle, CheckCircle, 
  Globe, BarChart3, Bell, ShieldCheck, Zap, ArrowRight,
  Search, RefreshCw, Info, LayoutDashboard, Newspaper,
  Briefcase, PieChart, Activity, Plus, Trash2, X,
  ArrowUpRight, ArrowDownRight, Loader2, MessageSquare, Send, User as UserIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area,
  BarChart, Bar, Cell
} from 'recharts';
import { auth, db, googleProvider, OperationType, handleFirestoreError } from './firebase';
import { signInWithPopup, onAuthStateChanged, User, signOut } from 'firebase/auth';
import { 
  collection, addDoc, onSnapshot, query, orderBy, limit, 
  Timestamp, deleteDoc, doc, setDoc, getDocs 
} from 'firebase/firestore';
import { 
  analyzeNews, NewsArticle, AnalysisResult, 
  getStockIntelligence, StockIntelligence, aggregateMarketSentiment, MarketSentiment as SentimentData,
  chatWithAI, ChatMessage
} from './services/geminiService';
import axios from 'axios';

// --- Types ---
interface AlertData extends AnalysisResult {
  id: string;
  headline: string;
  source: string;
  timestamp: string;
  alert_type: "ALERT" | "WARNING" | "IGNORE";
}

interface PortfolioItem {
  id: string;
  symbol: string;
  addedAt: string;
  analysis?: StockIntelligence;
}

type Page = 'dashboard' | 'portfolio' | 'sentiment' | 'alerts';

// --- Components ---

const Navbar = ({ 
  user, onLogin, onLogout, currentPage, setCurrentPage, isLive 
}: { 
  user: User | null, onLogin: () => void, onLogout: () => void, 
  currentPage: Page, setCurrentPage: (p: Page) => void,
  isLive: boolean
}) => (
  <nav className="border-b border-gray-800 bg-black/50 backdrop-blur-md sticky top-0 z-50">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="flex justify-between h-16 items-center">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setCurrentPage('dashboard')}>
            <div className="bg-blue-600 p-2 rounded-lg">
              <Zap className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">Black Swan</span>
            {isLive && (
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/20 text-[10px] font-bold text-red-500 animate-pulse">
                <div className="w-1.5 h-1.5 rounded-full bg-red-500" /> LIVE
              </span>
            )}
          </div>
          
          {user && (
            <div className="hidden md:flex items-center gap-1">
              {[
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
                { id: 'alerts', label: 'Alerts', icon: Bell },
                { id: 'sentiment', label: 'Sentiment', icon: Activity },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setCurrentPage(item.id as Page)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    currentPage === item.id 
                      ? 'bg-blue-600/10 text-blue-400' 
                      : 'text-gray-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-4">
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-white">{user.displayName}</p>
                <p className="text-xs text-gray-400">{user.email}</p>
              </div>
              <img src={user.photoURL || ''} alt="avatar" className="w-8 h-8 rounded-full border border-gray-700" referrerPolicy="no-referrer" />
              <button 
                onClick={onLogout}
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button 
              onClick={onLogin}
              className="bg-white text-black px-4 py-2 rounded-full text-sm font-semibold hover:bg-gray-200 transition-all"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </div>
    </div>
  </nav>
);

const SeverityBadge = ({ severity }: { severity: number }) => {
  const color = severity > 7 ? 'bg-red-500/20 text-red-400 border-red-500/30' : 
                severity > 4 ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' : 
                'bg-green-500/20 text-green-400 border-green-500/30';
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${color}`}>
      SEVERITY {severity}/10
    </span>
  );
};

const CredibilityBadge = ({ label }: { label: string }) => {
  const icon = label === 'Verified' ? <ShieldCheck className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />;
  const color = label === 'Verified' ? 'text-blue-400' : label === 'Uncertain' ? 'text-yellow-400' : 'text-red-400';
  return (
    <div className={`flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${color}`}>
      {icon} {label}
    </div>
  );
};

const AlertCard: React.FC<{ alert: AlertData }> = ({ alert }) => {
  const isUp = alert.impact.direction === 'UP';
  
  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[#111] border border-gray-800 rounded-2xl p-6 hover:border-gray-700 transition-all group"
    >
      <div className="flex justify-between items-start mb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <CredibilityBadge label={alert.credibility.credibility_label} />
            <SeverityBadge severity={alert.event.severity} />
          </div>
          <h3 className="text-lg font-bold text-white leading-tight mt-2 group-hover:text-blue-400 transition-colors">
            {alert.headline}
          </h3>
          <p className="text-xs text-gray-500 uppercase tracking-widest mt-1">
            {alert.source} • {new Date(alert.timestamp).toLocaleTimeString()}
          </p>
        </div>
        <div className={`p-3 rounded-xl ${isUp ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
          {isUp ? <TrendingUp className="text-green-400 w-6 h-6" /> : <TrendingDown className="text-red-400 w-6 h-6" />}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="bg-black/40 rounded-xl p-3 border border-gray-800/50">
          <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Impact Prediction</p>
          <p className={`text-xl font-black ${isUp ? 'text-green-400' : 'text-red-400'}`}>
            {alert.impact.direction} {alert.impact.impact_range}
          </p>
          <p className="text-[10px] text-gray-400 mt-1">Horizon: {alert.impact.time_horizon}</p>
        </div>
        <div className="bg-black/40 rounded-xl p-3 border border-gray-800/50">
          <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Confidence</p>
          <div className="flex items-end gap-2">
            <p className="text-xl font-black text-white">{alert.impact.confidence}%</p>
            <div className="flex-1 h-1 bg-gray-800 rounded-full mb-2 overflow-hidden">
              <div 
                className="h-full bg-blue-500" 
                style={{ width: `${alert.impact.confidence}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-[10px] text-gray-500 uppercase font-bold mb-2 flex items-center gap-1">
            <Globe className="w-3 h-3" /> Affected Entities
          </p>
          <div className="flex flex-wrap gap-2">
            {alert.affected_stocks.map(stock => (
              <span key={stock} className="px-2 py-1 bg-gray-800/50 text-gray-300 rounded text-[10px] font-mono border border-gray-700">
                ${stock}
              </span>
            ))}
          </div>
        </div>
        
        <div className="pt-4 border-t border-gray-800">
          <p className="text-xs text-gray-400 italic line-clamp-2 group-hover:line-clamp-none transition-all">
            "{alert.impact.causal_chain}"
          </p>
        </div>
      </div>
    </motion.div>
  );
};

const MarketOverview = () => {
  const data = [
    { time: '09:00', value: 4200 },
    { time: '10:00', value: 4250 },
    { time: '11:00', value: 4230 },
    { time: '12:00', value: 4280 },
    { time: '13:00', value: 4310 },
    { time: '14:00', value: 4290 },
    { time: '15:00', value: 4350 },
  ];

  return (
    <div className="bg-[#111] border border-gray-800 rounded-2xl p-6 h-full">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-white">Market Sentiment</h2>
          <p className="text-xs text-gray-500 uppercase tracking-widest">S&P 500 Real-time Index</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-green-400">+1.24%</p>
          <p className="text-[10px] text-gray-500">LAST 24 HOURS</p>
        </div>
      </div>
      
      <div className="h-[200px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
            <XAxis dataKey="time" stroke="#444" fontSize={10} tickLine={false} axisLine={false} />
            <YAxis hide domain={['dataMin - 100', 'dataMax + 100']} />
            <Tooltip 
              contentStyle={{ backgroundColor: '#000', border: '1px solid #333', borderRadius: '8px' }}
              itemStyle={{ color: '#fff' }}
            />
            <Area type="monotone" dataKey="value" stroke="#3b82f6" fillOpacity={1} fill="url(#colorValue)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-gray-800">
        <div className="text-center">
          <p className="text-[10px] text-gray-500 uppercase font-bold">Volatility</p>
          <p className="text-sm font-bold text-white">LOW</p>
        </div>
        <div className="text-center border-x border-gray-800">
          <p className="text-[10px] text-gray-500 uppercase font-bold">Trend</p>
          <p className="text-sm font-bold text-green-400">BULLISH</p>
        </div>
        <div className="text-center">
          <p className="text-[10px] text-gray-500 uppercase font-bold">Volume</p>
          <p className="text-sm font-bold text-white">1.2B</p>
        </div>
      </div>
    </div>
  );
};

const ChatBot = ({ context }: { context: any }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{ role: 'user' | 'model', text: string }[]>([
    { role: 'model', text: 'Hello! I am the Black Swan Intelligence Engine. How can I help you navigate the markets today?' }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isTyping) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMessage }]);
    setIsTyping(true);

    try {
      const history: ChatMessage[] = messages.map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));

      const response = await chatWithAI(history, userMessage, context);
      setMessages(prev => [...prev, { role: 'model', text: response }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev => [...prev, { role: 'model', text: "I encountered an error processing your request. Please try again." }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100]">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="bg-[#0a0a0a] border border-gray-800 rounded-3xl w-[350px] sm:w-[400px] h-[500px] shadow-2xl flex flex-col overflow-hidden mb-4"
          >
            <div className="p-4 border-b border-gray-800 bg-blue-600/10 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <div className="bg-blue-600 p-1.5 rounded-lg">
                  <Zap className="text-white w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Intelligence Engine</h3>
                  <p className="text-[10px] text-blue-400 font-bold uppercase">AI Assistant</p>
                </div>
              </div>
              <button onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-hide">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
                    msg.role === 'user' 
                      ? 'bg-blue-600 text-white rounded-tr-none' 
                      : 'bg-white/5 text-gray-300 border border-white/5 rounded-tl-none'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-white/5 text-gray-300 border border-white/5 p-3 rounded-2xl rounded-tl-none">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleSend} className="p-4 border-t border-gray-800 bg-black/50">
              <div className="relative">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about market trends..."
                  className="w-full bg-[#111] border border-gray-800 rounded-full py-2.5 pl-4 pr-12 text-xs text-white focus:outline-none focus:border-blue-500 transition-all"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isTyping}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-blue-600 rounded-full text-white disabled:opacity-50 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`p-4 rounded-full shadow-2xl transition-all hover:scale-110 active:scale-95 flex items-center justify-center ${
          isOpen ? 'bg-gray-800 text-white' : 'bg-blue-600 text-white'
        }`}
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </button>
    </div>
  );
};

export default function App() {
  const [error, setError] = useState<any>(null);

  if (error) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center p-4">
        <div className="bg-red-500/10 border border-red-500/30 p-8 rounded-2xl max-w-md w-full text-center">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">System Error</h2>
          <p className="text-gray-400 text-sm mb-6">
            An unexpected error occurred in the intelligence engine.
          </p>
          <pre className="text-[10px] bg-black p-4 rounded border border-gray-800 text-red-400 overflow-auto text-left mb-6 max-h-40">
            {error?.message || String(error)}
          </pre>
          <button 
            onClick={() => window.location.reload()}
            className="bg-white text-black px-6 py-2 rounded-full font-bold hover:bg-gray-200 transition-all"
          >
            Restart System
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppContent onError={setError} />
  );
}

function AppContent({ onError }: { onError: (err: any) => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [alerts, setAlerts] = useState<AlertData[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [sentiment, setSentiment] = useState<SentimentData | null>(null);
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLive, setIsLive] = useState(true);
  const [status, setStatus] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResult, setSearchResult] = useState<StockIntelligence | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Ensure user document exists
        try {
          await setDoc(doc(db, "users", u.uid), {
            email: u.email,
            role: u.email === 'nandeesh.as.2005@gmail.com' ? 'admin' : 'user'
          }, { merge: true });
        } catch (error) {
          console.error("Failed to sync user profile", error);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    // Alerts listener
    const alertsQ = query(collection(db, "alerts"), orderBy("timestamp", "desc"), limit(20));
    const unsubAlerts = onSnapshot(alertsQ, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AlertData));
      setAlerts(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "alerts"));

    // Portfolio listener
    const portfolioQ = query(collection(db, `users/${user.uid}/portfolio`), orderBy("addedAt", "desc"));
    const unsubPortfolio = onSnapshot(portfolioQ, async (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as PortfolioItem));
      setPortfolio(items);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "portfolio"));

    // Sentiment listener
    const sentimentQ = query(collection(db, "sentiment"), orderBy("timestamp", "desc"), limit(1));
    const unsubSentiment = onSnapshot(sentimentQ, (snapshot) => {
      if (!snapshot.empty) {
        setSentiment(snapshot.docs[0].data() as SentimentData);
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, "sentiment"));

    return () => {
      unsubAlerts();
      unsubPortfolio();
      unsubSentiment();
    };
  }, [user]);

  // Real-time News Stream Simulation
  useEffect(() => {
    if (!user || !isLive) return;

    const interval = setInterval(async () => {
      try {
        const { data: newsFeed } = await axios.get('/api/news-feed');
        // Pick a random news item and "ingest" it if it's new
        const randomNews = newsFeed[Math.floor(Math.random() * newsFeed.length)];
        
        // Check if already processed (simple check against current alerts)
        const isDuplicate = alerts.some(a => a.headline === randomNews.headline);
        if (!isDuplicate) {
          console.log("New news detected, processing...", randomNews.headline);
          processSingleArticle(randomNews);
        }
      } catch (error) {
        console.error("Stream error", error);
      }
    }, 15000); // Check every 15 seconds

    return () => clearInterval(interval);
  }, [user, isLive, alerts]);

  const processSingleArticle = async (article: any) => {
    try {
      const analysis = await analyzeNews(article);
      
      if (analysis.credibility.credibility_label === "Verified" || analysis.event.severity > 6) {
        const alertData = {
          ...analysis,
          eventId: article.headline.substring(0, 20) + Date.now(), // Generate a simple ID
          message: article.headline,
          headline: article.headline,
          source: article.source,
          timestamp: new Date().toISOString(),
          alert_type: analysis.credibility.credibility_label === "Verified" ? "ALERT" : "WARNING"
        };
        
        const alertDoc = await addDoc(collection(db, "alerts"), alertData);
      }
    } catch (error) {
      console.error("Single article processing failed", error);
    }
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setCurrentPage('dashboard');
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const processNews = async () => {
    if (!user) return;
    setIsProcessing(true);
    setStatus("Ingesting raw news feed...");
    
    try {
      const { data: newsFeed } = await axios.get('/api/news-feed');
      
      // Analyze sentiment
      setStatus("Aggregating global sentiment...");
      const marketSentiment = await aggregateMarketSentiment(newsFeed);
      await addDoc(collection(db, "sentiment"), {
        ...marketSentiment,
        timestamp: new Date().toISOString()
      });

      for (const article of newsFeed) {
        setStatus(`Analyzing: ${article.headline.substring(0, 30)}...`);
        await processSingleArticle(article);
      }
      
      setStatus("Processing complete.");
      setTimeout(() => setStatus(""), 3000);
    } catch (error) {
      console.error("Processing failed", error);
      setStatus("Error processing news.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    
    setIsSearching(true);
    try {
      const analysis = await getStockIntelligence(searchQuery.toUpperCase());
      setSearchResult(analysis);
    } catch (error) {
      console.error("Search failed", error);
    } finally {
      setIsSearching(false);
    }
  };

  const [isAdding, setIsAdding] = useState(false);
  const [addSuccess, setAddSuccess] = useState(false);

  const addToPortfolio = async (analysis: StockIntelligence) => {
    if (!user) return;
    setIsAdding(true);
    try {
      await setDoc(doc(db, `users/${user.uid}/portfolio`, analysis.stock), {
        symbol: analysis.stock,
        addedAt: new Date().toISOString(),
        analysis: analysis
      });
      setAddSuccess(true);
      setTimeout(() => {
        setSearchResult(null);
        setSearchQuery("");
        setAddSuccess(false);
      }, 1500);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/portfolio/${analysis.stock}`);
    } finally {
      setIsAdding(false);
    }
  };

  const removeFromPortfolio = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/portfolio`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/portfolio/${id}`);
    }
  };

  return (
    <div className="min-h-screen bg-black text-gray-100 font-sans selection:bg-blue-500/30">
      <Navbar 
        user={user} 
        onLogin={handleLogin} 
        onLogout={handleLogout} 
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        isLive={isLive}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!user ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-blue-600/10 p-6 rounded-full mb-8"
            >
              <ShieldCheck className="w-16 h-16 text-blue-500" />
            </motion.div>
            <h1 className="text-4xl sm:text-6xl font-black text-white mb-6 tracking-tight">
              Institutional Grade <br />
              <span className="text-blue-500">Financial Intelligence</span>
            </h1>
            <p className="text-xl text-gray-400 max-w-2xl mb-10">
              Transform global news into verified, explainable, and actionable stock market alerts in real time.
            </p>
            <button 
              onClick={handleLogin}
              className="bg-blue-600 text-white px-8 py-4 rounded-full text-lg font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20 flex items-center gap-2"
            >
              Get Started <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Search & Status Bar */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="flex-1 w-full md:max-w-xl">
                <form onSubmit={handleSearch} className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500" />
                  <input 
                    type="text" 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search stock (e.g. AAPL, TSLA)..."
                    className="w-full bg-[#111] border border-gray-800 rounded-full py-3 pl-12 pr-4 text-white focus:outline-none focus:border-blue-500 transition-all shadow-xl"
                  />
                  {isSearching && (
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    </div>
                  )}
                </form>
              </div>
              
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsLive(!isLive)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all border ${
                    isLive 
                      ? 'bg-red-500/10 border-red-500/30 text-red-500' 
                      : 'bg-gray-800 border-gray-700 text-gray-400'
                  }`}
                >
                  <Activity className="w-4 h-4" />
                  {isLive ? 'LIVE STREAMING' : 'STREAMING OFF'}
                </button>
                <button 
                  onClick={processNews}
                  disabled={isProcessing}
                  className="bg-blue-600 text-white px-6 py-2 rounded-full text-sm font-bold hover:bg-blue-700 transition-all disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-blue-600/20"
                >
                  {isProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                  {isProcessing ? 'Processing...' : 'Refresh Intelligence'}
                </button>
              </div>
            </div>

            {status && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-xl flex items-center gap-3"
              >
                <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                <span className="text-sm text-blue-400 font-medium">{status}</span>
              </motion.div>
            )}

            {/* Search Result Overlay */}
            <AnimatePresence>
              {searchResult && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md overflow-y-auto"
                >
                  <motion.div 
                    initial={{ scale: 0.9, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    className="bg-[#0a0a0a] border border-gray-800 rounded-[2.5rem] p-8 max-w-2xl w-full relative shadow-2xl shadow-blue-500/10 my-auto"
                  >
                    <button 
                      onClick={() => setSearchResult(null)}
                      className="absolute top-6 right-6 p-2 text-gray-500 hover:text-white transition-colors bg-white/5 rounded-full"
                    >
                      <X className="w-6 h-6" />
                    </button>
                    
                    <div className="flex justify-between items-start mb-8">
                      <div>
                        <div className="flex items-center gap-3 mb-2">
                          <h2 className="text-4xl font-black text-white tracking-tighter">{searchResult.stock}</h2>
                          <span className={`px-3 py-1 rounded-full text-[10px] font-black border ${
                            searchResult.trend === 'Rising' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'
                          }`}>
                            {searchResult.trend.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-gray-500 uppercase tracking-widest text-[10px] font-bold">Deep Intelligence Report</p>
                      </div>
                      <div className="text-right">
                        <p className="text-4xl font-black text-white tracking-tighter">${searchResult.live_price}</p>
                        <p className="text-[10px] text-gray-500 font-bold uppercase mt-1">Real-time Quote</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                      <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">1Y Trend</p>
                        <p className="text-sm font-bold text-white">{searchResult.one_year_analysis.trend}</p>
                      </div>
                      <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Volatility</p>
                        <p className={`text-sm font-bold ${
                          searchResult.one_year_analysis.volatility === 'High' ? 'text-red-400' : 'text-green-400'
                        }`}>{searchResult.one_year_analysis.volatility}</p>
                      </div>
                      <div className="bg-white/5 rounded-2xl p-4 border border-white/5">
                        <p className="text-[10px] text-gray-500 uppercase font-bold mb-1">Sentiment</p>
                        <p className={`text-sm font-bold ${
                          searchResult.market_sentiment === 'Bullish' ? 'text-green-400' : 'text-red-400'
                        }`}>{searchResult.market_sentiment}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                      <div className="bg-white/5 rounded-3xl p-6 border border-white/5">
                        <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <BarChart3 className="w-3 h-3 text-blue-500" /> 1-Year Performance
                        </h4>
                        <div className="h-[180px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={searchResult.one_year_analysis.graph_data}>
                              <defs>
                                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                              <XAxis dataKey="time" stroke="#444" fontSize={8} tickLine={false} axisLine={false} />
                              <YAxis hide domain={['auto', 'auto']} />
                              <Tooltip 
                                contentStyle={{ backgroundColor: '#000', border: '1px solid #333', borderRadius: '8px', fontSize: '10px' }}
                                itemStyle={{ color: '#fff' }}
                              />
                              <Area type="monotone" dataKey="price" stroke="#3b82f6" fillOpacity={1} fill="url(#colorPrice)" strokeWidth={2} />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="bg-white/5 rounded-3xl p-6 border border-white/5">
                        <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                          <TrendingUp className="w-3 h-3 text-purple-500" /> Future Projection
                        </h4>
                        <div className="h-[180px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={searchResult.future_impact.projection_graph}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                              <XAxis dataKey="time" stroke="#444" fontSize={8} tickLine={false} axisLine={false} />
                              <YAxis hide domain={['auto', 'auto']} />
                              <Tooltip 
                                contentStyle={{ backgroundColor: '#000', border: '1px solid #333', borderRadius: '8px', fontSize: '10px' }}
                              />
                              <Line type="monotone" dataKey="best_case" stroke="#22c55e" strokeWidth={1} strokeDasharray="5 5" dot={false} />
                              <Line type="monotone" dataKey="worst_case" stroke="#ef4444" strokeWidth={1} strokeDasharray="5 5" dot={false} />
                              <Line type="monotone" dataKey="likely_case" stroke="#a855f7" strokeWidth={2} dot={{ r: 2, fill: '#a855f7' }} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-6 mb-8">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-3">
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                            <Zap className="w-3 h-3 text-blue-500" /> Future Impact
                          </h4>
                          <div className="space-y-4">
                            <div>
                              <p className="text-[10px] text-blue-400 font-bold uppercase mb-1">Short Term</p>
                              <p className="text-xs text-gray-300 leading-relaxed">{searchResult.future_impact.short_term}</p>
                            </div>
                            <div>
                              <p className="text-[10px] text-blue-400 font-bold uppercase mb-1">Medium Term</p>
                              <p className="text-xs text-gray-300 leading-relaxed">{searchResult.future_impact.medium_term}</p>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-3">
                          <h4 className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-2">
                            <Info className="w-3 h-3 text-blue-500" /> Key Events
                          </h4>
                          <ul className="space-y-2">
                            {searchResult.one_year_analysis.key_events.map((event, i) => (
                              <li key={i} className="text-xs text-gray-400 flex items-start gap-2">
                                <div className="w-1 h-1 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                                {event}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="bg-blue-600/5 border border-blue-500/20 rounded-2xl p-6">
                        <div className="flex justify-between items-center mb-4">
                          <div>
                            <p className="text-[10px] text-blue-400 font-bold uppercase mb-1">Final Prediction</p>
                            <p className="text-2xl font-black text-white">{searchResult.prediction} ({searchResult.confidence}%)</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] text-blue-400 font-bold uppercase mb-1">Risk Level</p>
                            <p className={`text-lg font-bold ${
                              searchResult.risk_level === 'High' ? 'text-red-400' : 'text-green-400'
                            }`}>{searchResult.risk_level}</p>
                          </div>
                        </div>
                        <p className="text-xs text-gray-400 leading-relaxed italic">
                          "{searchResult.explanation}"
                        </p>
                      </div>
                    </div>

                    <button 
                      onClick={() => addToPortfolio(searchResult)}
                      disabled={isAdding || addSuccess}
                      className={`w-full py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg ${
                        addSuccess 
                          ? 'bg-green-500 text-white shadow-green-500/20' 
                          : 'bg-blue-600 text-white hover:bg-blue-700 shadow-blue-600/20'
                      }`}
                    >
                      {addSuccess ? (
                        <>
                          <ShieldCheck className="w-5 h-5" /> Added to Portfolio
                        </>
                      ) : isAdding ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Plus className="w-5 h-5" /> Add to Portfolio
                        </>
                      )}
                    </button>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Page Content */}
            <AnimatePresence mode="wait">
              {currentPage === 'dashboard' && (
                <motion.div 
                  key="dashboard"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="space-y-8"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2">
                      <MarketOverview />
                    </div>
                    <div className="space-y-6">
                      <div className="bg-[#111] border border-gray-800 rounded-2xl p-6">
                        <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                          <Activity className="w-5 h-5 text-blue-500" /> System Status
                        </h3>
                        <div className="space-y-4">
                          <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-400">News Stream</span>
                            <span className="text-xs font-bold text-green-500 flex items-center gap-1">
                              <div className="w-1.5 h-1.5 rounded-full bg-green-500" /> ACTIVE
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-400">AI Engine</span>
                            <span className="text-xs font-bold text-green-500 flex items-center gap-1">
                              <div className="w-1.5 h-1.5 rounded-full bg-green-500" /> OPTIMIZED
                            </span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-sm text-gray-400">Latency</span>
                            <span className="text-xs font-bold text-blue-400">142ms</span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="bg-[#111] border border-gray-800 rounded-2xl p-6">
                        <h3 className="text-lg font-bold text-white mb-4">Sector Sensitivity</h3>
                        <div className="space-y-3">
                          {['Technology', 'Energy', 'Finance', 'Healthcare'].map(sector => (
                            <div key={sector} className="space-y-1">
                              <div className="flex justify-between text-xs">
                                <span className="text-gray-400">{sector}</span>
                                <span className="text-white font-bold">{Math.floor(Math.random() * 40) + 60}%</span>
                              </div>
                              <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 w-[75%]" style={{ width: `${Math.floor(Math.random() * 40) + 60}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div className="flex justify-between items-end">
                      <div>
                        <h2 className="text-2xl font-bold text-white">Critical Alerts</h2>
                        <p className="text-sm text-gray-400">Real-time verified market intelligence</p>
                      </div>
                      <button 
                        onClick={() => setCurrentPage('alerts')}
                        className="text-sm text-blue-400 font-bold hover:underline"
                      >
                        View Feed
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {alerts.slice(0, 4).map(alert => (
                        <AlertCard key={alert.id} alert={alert} />
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {currentPage === 'portfolio' && (
                <motion.div 
                  key="portfolio"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-3xl font-black text-white">Your Portfolio</h2>
                      <p className="text-gray-500 uppercase tracking-widest text-xs mt-1">Manage and track your assets</p>
                    </div>
                  </div>

                  {portfolio.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {portfolio.map(item => (
                        <div key={item.id} className="bg-[#111] border border-gray-800 rounded-2xl p-6 relative group hover:border-blue-500/30 transition-all">
                          <button 
                            onClick={() => removeFromPortfolio(item.id)}
                            className="absolute top-4 right-4 p-2 text-gray-600 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                          <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-4">
                              <div className="bg-blue-600/10 p-3 rounded-xl">
                                <PieChart className="text-blue-500 w-6 h-6" />
                              </div>
                              <div>
                                <h3 className="text-xl font-black text-white">${item.symbol}</h3>
                                <p className="text-[10px] text-gray-500 uppercase font-bold">Active Asset</p>
                              </div>
                            </div>
                            {item.analysis && (
                              <div className="text-right">
                                <p className="text-lg font-black text-white">${item.analysis.live_price}</p>
                                <p className={`text-[10px] font-bold ${item.analysis.trend === 'Rising' ? 'text-green-400' : 'text-red-400'}`}>
                                  {item.analysis.trend.toUpperCase()}
                                </p>
                              </div>
                            )}
                          </div>
                          
                          <div className="space-y-4">
                            {item.analysis && (
                              <div className="grid grid-cols-2 gap-2">
                                <div className="bg-white/5 rounded-lg p-2 border border-white/5">
                                  <p className="text-[8px] text-gray-500 uppercase font-bold">Risk</p>
                                  <p className={`text-xs font-bold ${item.analysis.risk_level === 'High' ? 'text-red-400' : 'text-green-400'}`}>
                                    {item.analysis.risk_level}
                                  </p>
                                </div>
                                <div className="bg-white/5 rounded-lg p-2 border border-white/5">
                                  <p className="text-[8px] text-gray-500 uppercase font-bold">Confidence</p>
                                  <p className="text-xs font-bold text-white">{item.analysis.confidence}%</p>
                                </div>
                              </div>
                            )}
                            
                            <div className="flex justify-between text-[10px]">
                              <span className="text-gray-500">Added On</span>
                              <span className="text-gray-300">{new Date(item.addedAt).toLocaleDateString()}</span>
                            </div>
                            
                            <div className="pt-4 border-t border-gray-800">
                              <button 
                                onClick={() => {
                                  setSearchQuery(item.symbol);
                                  handleSearch({ preventDefault: () => {} } as any);
                                }}
                                className="w-full py-2 bg-blue-600/10 text-blue-400 rounded-xl text-[10px] font-bold hover:bg-blue-600 hover:text-white transition-all"
                              >
                                Run Deep Analysis
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-20 text-center bg-[#111] border border-dashed border-gray-800 rounded-3xl">
                      <Briefcase className="w-16 h-16 text-gray-800 mx-auto mb-4" />
                      <h3 className="text-xl font-bold text-white mb-2">Portfolio Empty</h3>
                      <p className="text-gray-500 mb-8">Search for a stock and add it to your portfolio to start tracking.</p>
                    </div>
                  )}
                </motion.div>
              )}

              {currentPage === 'alerts' && (
                <motion.div 
                  key="alerts"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-3xl font-black text-white">Intelligence Alerts</h2>
                      <p className="text-gray-500 uppercase tracking-widest text-xs mt-1">Verified Market-Moving Events</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {alerts.map(alert => (
                      <AlertCard key={alert.id} alert={alert} />
                    ))}
                  </div>
                </motion.div>
              )}

              {currentPage === 'sentiment' && (
                <motion.div 
                  key="sentiment"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-8"
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-3xl font-black text-white">Market Sentiment</h2>
                      <p className="text-gray-500 uppercase tracking-widest text-xs mt-1">Global News-Driven Sentiment Analysis</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <div className="bg-[#111] border border-gray-800 rounded-3xl p-8">
                      <h3 className="text-xl font-bold text-white mb-8 flex items-center gap-2">
                        <Activity className="text-blue-500" /> Sentiment Distribution
                      </h3>
                      <div className="h-[300px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={[
                            { name: 'Bearish', value: sentiment?.sentiment === 'Bearish' ? 80 : 20, color: '#ef4444' },
                            { name: 'Neutral', value: sentiment?.sentiment === 'Neutral' ? 80 : 40, color: '#6b7280' },
                            { name: 'Bullish', value: sentiment?.sentiment === 'Bullish' ? 80 : 30, color: '#22c55e' },
                          ]}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#222" vertical={false} />
                            <XAxis dataKey="name" stroke="#444" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis hide />
                            <Tooltip 
                              cursor={{ fill: 'transparent' }}
                              contentStyle={{ backgroundColor: '#000', border: '1px solid #333', borderRadius: '8px' }}
                            />
                            <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                              { [0, 1, 2].map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={index === 0 ? '#ef4444' : index === 1 ? '#6b7280' : '#22c55e'} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="space-y-8">
                      <div className="bg-[#111] border border-gray-800 rounded-3xl p-8">
                        <h3 className="text-xl font-bold text-white mb-6">Sentiment Insights</h3>
                        <div className="space-y-6">
                          <div>
                            <p className="text-[10px] text-gray-500 uppercase font-bold mb-2">Current Mood</p>
                            <p className={`text-3xl font-black ${
                              sentiment?.sentiment === 'Bullish' ? 'text-green-400' : 'text-red-400'
                            }`}>
                              {sentiment?.sentiment || 'Neutral'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-gray-500 uppercase font-bold mb-2">Top Trending Topics</p>
                            <div className="flex flex-wrap gap-3">
                              {sentiment?.top_trends.map(trend => (
                                <span key={trend} className="px-4 py-2 bg-blue-600/10 text-blue-400 rounded-xl text-sm font-bold border border-blue-500/20">
                                  #{trend}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="bg-blue-600/5 border border-blue-500/20 rounded-3xl p-8">
                        <h3 className="font-bold text-white mb-2">How it works</h3>
                        <p className="text-sm text-gray-400 leading-relaxed">
                          Our sentiment engine processes thousands of news headlines in real-time using natural language processing to detect emotional tone, factual weight, and market urgency.
                        </p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </main>
      
      <footer className="border-t border-gray-900 py-8 mt-20">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-gray-600 text-xs uppercase tracking-widest">
            © 2026 Black Swan Intelligence Systems • Data provided for informational purposes only.
          </p>
        </div>
      </footer>

      <ChatBot context={{ sentiment, alertsCount: alerts.length }} />
    </div>
  );
}
