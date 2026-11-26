import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Header } from './components/common/Header';
import { FileTree } from './components/repo/FileTree';
import { CodeModal } from './components/viewer/CodeModal';
import { CitationBadge } from './components/chat/CitationBadge';
import {
  checkHealth,
  indexRepository,
  getRepoStatus,
  getRepoFiles,
  queryChat,
} from './services/api';
import { RepoStatus, FileTreeNode, Citation, ChatMessage } from './types';
import {
  Send,
  Bot,
  User,
  Code2,
  FolderGit2,
  Sparkles,
  Loader2,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  ChevronRight,
  GitPullRequest,
  Search,
} from 'lucide-react';

export function App() {
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [isBackendOnline, setIsBackendOnline] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [repoStatus, setRepoStatus] = useState<RepoStatus | null>(null);
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [query, setQuery] = useState('');
  const [isQuerying, setIsQuerying] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        '👋 Welcome to **GitContext**! Enter any public GitHub repository URL above (e.g. `https://github.com/octocat/Hello-World` or your favorite framework) to index its source code.\n\nOnce indexed, ask architectural questions, discover where functions are implemented, or trace dependencies with **Hybrid Dense + BM25 RAG**.',
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);

  // Code Viewer Modal State
  const [viewerFile, setViewerFile] = useState<{
    path: string;
    startLine?: number;
    endLine?: number;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isQuerying]);

  // Health check polling
  useEffect(() => {
    const pingBackend = async () => {
      try {
        await checkHealth();
        setIsBackendOnline(true);
      } catch (err) {
        setIsBackendOnline(false);
      }
    };
    pingBackend();
    const interval = setInterval(pingBackend, 8000);
    return () => clearInterval(interval);
  }, []);

  // Repository status polling while indexing
  useEffect(() => {
    if (!repoStatus || repoStatus.status === 'ready' || repoStatus.status === 'error') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const updated = await getRepoStatus(repoStatus.repo_id);
        setRepoStatus(updated);

        if (updated.status === 'ready') {
          setIsIndexing(false);
          // Fetch file tree
          try {
            const files = await getRepoFiles(updated.repo_id);
            setFileTree(files);
          } catch (treeErr) {
            console.error('Failed to load file tree:', treeErr);
          }

          setMessages((prev) => [
            ...prev,
            {
              id: Date.now().toString(),
              role: 'assistant',
              content: `🎉 Repository **${updated.repo_name}** is fully indexed!\n\n- **Files Indexed**: ${updated.total_files}\n- **Code Chunks**: ${updated.total_chunks}\n\nYou can now ask any question about this codebase below.`,
              timestamp: new Date().toLocaleTimeString(),
            },
          ]);
        } else if (updated.status === 'error') {
          setIsIndexing(false);
          alert(`Indexing failed: ${updated.error_message || 'Unknown error'}`);
        }
      } catch (err) {
        console.error('Status check error:', err);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [repoStatus]);

  const handleIndexRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;

    try {
      setIsIndexing(true);
      const res = await indexRepository(repoUrl.trim(), branch.trim() || undefined);
      setRepoStatus(res);

      if (res.status === 'ready') {
        setIsIndexing(false);
        const files = await getRepoFiles(res.repo_id);
        setFileTree(files);
      }
    } catch (err: any) {
      console.error(err);
      alert(
        err.response?.data?.detail ||
          'Failed to initiate repository indexing. Ensure backend is running.'
      );
      setIsIndexing(false);
    }
  };

  const handleSendMessage = async (userPrompt?: string) => {
    const textToSend = userPrompt || query.trim();
    if (!textToSend || isQuerying) return;

    if (!repoStatus || repoStatus.status !== 'ready') {
      alert('Please analyze a repository first and wait until indexing is ready.');
      return;
    }

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!userPrompt) setQuery('');
    setIsQuerying(true);

    try {
      const response = await queryChat(repoStatus.repo_id, textToSend);
      const botMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response.answer,
        citations: response.citations,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      console.error(err);
      const errorMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `❌ **Query Failed**: ${
          err.response?.data?.detail || 'Unable to retrieve codebase answer. Check backend logs.'
        }`,
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsQuerying(false);
    }
  };

  const handleOpenCitation = (citation: Citation) => {
    if (!repoStatus) return;
    setViewerFile({
      path: citation.file_path,
      startLine: citation.start_line,
      endLine: citation.end_line,
    });
  };

  const handleSelectTreeFile = (filePath: string) => {
    if (!repoStatus) return;
    setViewerFile({
      path: filePath,
    });
  };

  const starterQuestions = [
    'Explain the high-level architecture of this codebase.',
    'Where is the main entry point defined and how does it execute?',
    'What external libraries or dependencies does this project rely on?',
    'Find potential performance bottlenecks or security improvements.',
  ];

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans">
      <Header
        isBackendOnline={isBackendOnline}
        statusText={repoStatus ? repoStatus.status.toUpperCase() : 'Ready'}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-6">
        {/* Repo Ingestion Bar */}
        <section className="bg-gradient-to-b from-[#131b2e] to-[#0f172a] border border-gray-800/80 rounded-2xl p-5 shadow-2xl shadow-black/40">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FolderGit2 className="w-5 h-5 text-indigo-400" />
                Repository Ingestion
              </h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Analyze and index any public GitHub repository for hybrid RAG search.
              </p>
            </div>
            {repoStatus && (
              <div className="flex items-center gap-2 text-xs bg-indigo-950/40 border border-indigo-800/40 px-3 py-1.5 rounded-lg text-indigo-300">
                <span
                  className={`w-2 h-2 rounded-full ${
                    repoStatus.status === 'ready'
                      ? 'bg-emerald-400'
                      : repoStatus.status === 'error'
                      ? 'bg-rose-400'
                      : 'bg-indigo-400 animate-ping'
                  }`}
                />
                <span>
                  Repo: <strong>{repoStatus.repo_name}</strong> (
                  <span className="uppercase font-semibold">{repoStatus.status}</span>)
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleIndexRepo} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <input
                type="text"
                placeholder="https://github.com/owner/repository (e.g. https://github.com/octocat/Hello-World)"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                className="w-full bg-[#0a0f1d] border border-gray-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <input
                type="text"
                placeholder="Branch (optional)"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full bg-[#0a0f1d] border border-gray-700/80 rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={isIndexing || !repoUrl.trim()}
                className="w-full h-full bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm rounded-xl px-4 py-2.5 transition-all shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2"
              >
                {isIndexing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Indexing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Analyze</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Quick Demo Pre-fill */}
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-400">
            <span className="text-gray-500">Quick Test:</span>
            <button
              type="button"
              onClick={() => setRepoUrl('https://github.com/octocat/Hello-World')}
              className="text-indigo-400 hover:text-indigo-300 underline font-mono text-[11px]"
            >
              octocat/Hello-World
            </button>
          </div>
        </section>

        {/* Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
          {/* Left Panel: Codebase Stats & File Tree Explorer */}
          <section className="lg:col-span-4 flex flex-col gap-4">
            <div className="bg-[#0f172a]/70 border border-gray-800 rounded-2xl p-5 flex flex-col flex-1">
              <h3 className="text-sm font-semibold text-gray-200 flex items-center gap-2 mb-3">
                <Code2 className="w-4 h-4 text-indigo-400" />
                Codebase Explorer
              </h3>

              {/* Status Counters */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-[#131b2e]/60 border border-gray-800/80 rounded-xl p-3">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
                    Files
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {repoStatus?.total_files || 0}
                  </div>
                </div>
                <div className="bg-[#131b2e]/60 border border-gray-800/80 rounded-xl p-3">
                  <div className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
                    Chunks
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {repoStatus?.total_chunks || 0}
                  </div>
                </div>
              </div>

              {/* File Tree View */}
              <div className="flex-1 bg-[#090d16]/80 border border-gray-800/80 rounded-xl overflow-hidden flex flex-col">
                <div className="px-3 py-2 border-b border-gray-800 bg-[#131b2e]/40 text-[11px] font-semibold text-gray-300 flex items-center justify-between">
                  <span>Files Structure</span>
                  <span className="text-gray-500 font-mono text-[10px]">
                    {repoStatus?.repo_name || 'No Repo'}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto">
                  <FileTree nodes={fileTree} onSelectFile={handleSelectTreeFile} />
                </div>
              </div>

              {/* Specs Badge */}
              <div className="bg-[#131b2e]/40 border border-gray-800/80 rounded-xl p-3 mt-4 text-[11px] text-gray-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Dense Vectors:</span>
                  <span className="font-mono text-indigo-300">all-MiniLM-L6-v2</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Lexical Engine:</span>
                  <span className="font-mono text-indigo-300">BM25 Okapi</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Fusion:</span>
                  <span className="font-mono text-indigo-300">RRF (k=60)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Generation:</span>
                  <span className="font-mono text-indigo-300">Gemini 3.8 Flash</span>
                </div>
              </div>
            </div>
          </section>

          {/* Right Panel: AI Copilot Chat Interface */}
          <section className="lg:col-span-8 flex flex-col bg-[#0f172a]/70 border border-gray-800 rounded-2xl overflow-hidden shadow-2xl">
            {/* Chat Message Stream */}
            <div className="flex-1 p-5 overflow-y-auto space-y-5 max-h-[560px] min-h-[440px]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 text-sm ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 flex-shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`rounded-2xl p-4 max-w-[88%] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-none'
                        : 'bg-[#131b2e] border border-gray-800/90 text-gray-200 rounded-tl-none'
                    }`}
                  >
                    <div className="prose prose-invert prose-sm max-w-none prose-pre:bg-[#090d16] prose-pre:border prose-pre:border-gray-800 prose-code:text-indigo-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    </div>

                    {/* Source Citations Badges */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3.5 pt-3 border-t border-gray-800/80">
                        <div className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold mb-2 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Source Citations ({msg.citations.length})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cit, citIdx) => (
                            <CitationBadge
                              key={citIdx}
                              citation={cit}
                              onClick={handleOpenCitation}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="text-[10px] text-gray-500 mt-2 text-right">
                      {msg.timestamp}
                    </div>
                  </div>

                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 flex items-center justify-center text-gray-300 flex-shrink-0 mt-0.5">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}

              {isQuerying && (
                <div className="flex gap-3 justify-start text-sm">
                  <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 flex-shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div className="bg-[#131b2e] border border-gray-800 rounded-2xl rounded-tl-none p-4 text-gray-400 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                    <span>Searching vectors, calculating RRF, and querying Gemini...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Starter Suggestions */}
            {repoStatus?.status === 'ready' && (
              <div className="px-5 py-2.5 bg-[#0c1222]/60 border-t border-gray-800/60 flex items-center gap-2 overflow-x-auto">
                <span className="text-[11px] text-gray-500 flex-shrink-0 flex items-center gap-1">
                  <HelpCircle className="w-3 h-3 text-indigo-400" />
                  Try asking:
                </span>
                {starterQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendMessage(q)}
                    disabled={isQuerying}
                    className="text-[11px] text-gray-400 hover:text-indigo-300 bg-gray-900/60 hover:bg-indigo-950/40 border border-gray-800 hover:border-indigo-800/60 rounded-lg px-2.5 py-1 whitespace-nowrap transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Prompt Input Form */}
            <div className="p-4 border-t border-gray-800/80 bg-[#0c1222]/90">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                className="relative flex items-center"
              >
                <input
                  type="text"
                  placeholder={
                    repoStatus?.status === 'ready'
                      ? 'Ask any question about the codebase...'
                      : 'Index a repository above to start asking questions...'
                  }
                  value={query}
                  disabled={!repoStatus || repoStatus.status !== 'ready' || isQuerying}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full bg-[#131b2e] border border-gray-700/80 disabled:opacity-50 rounded-xl pl-4 pr-12 py-3 text-sm text-white placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all font-sans"
                />
                <button
                  type="submit"
                  disabled={!query.trim() || isQuerying || !repoStatus || repoStatus.status !== 'ready'}
                  className="absolute right-2 p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-all"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>

      {/* Code Viewer Modal */}
      {viewerFile && repoStatus && (
        <CodeModal
          repoId={repoStatus.repo_id}
          filePath={viewerFile.path}
          startLine={viewerFile.startLine}
          endLine={viewerFile.endLine}
          onClose={() => setViewerFile(null)}
        />
      )}
    </div>
  );
}

export default App;
