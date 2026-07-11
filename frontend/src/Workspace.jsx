import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { 
  UploadCloud, 
  Send, 
  FileText, 
  MessageSquare, 
  CheckSquare, 
  Square,
  Loader2,
  Trash2,
  User,
  Bot,
  Sun,
  Moon
} from 'lucide-react';

// Custom inline SVG for FaYoutube to avoid external dependency issues in this environment
const FaYoutube = ({ className }) => (
  <svg stroke="currentColor" fill="currentColor" strokeWidth="0" viewBox="0 0 576 512" className={className} height="1em" width="1em" xmlns="http://www.w3.org/2000/svg">
    <path d="M549.655 124.083c-6.281-23.65-24.787-42.276-48.284-48.597C458.781 64 288 64 288 64S117.22 64 74.629 75.486c-23.497 6.322-42.003 24.947-48.284 48.597-11.412 42.867-11.412 132.305-11.412 132.305s0 89.438 11.412 132.305c6.281 23.65 24.787 41.5 48.284 47.821C117.22 448 288 448 288 448s170.78 0 213.371-11.486c23.497-6.321 42.003-24.171 48.284-47.821 11.412-42.867 11.412-132.305 11.412-132.305s0-89.438-11.412-132.305zm-317.51 213.508V175.185l142.739 81.205-142.739 81.201z"></path>
  </svg>
);

// IMPORTANT: Configure axios to always send the JWT cookie
const api = axios.create({
  baseURL: 'http://localhost:3000', // Adjusted to hardcoded localhost for compilation
  withCredentials: true,
});

// --- NEW COMPONENT: Dynamic Resource Item ---
// This handles fetching the real YouTube titles and formatting invalid dates
const ResourceItem = ({ doc, selected, onToggle }) => {
  const [displayTitle, setDisplayTitle] = useState(doc.sourceName);

  useEffect(() => {
    // If it's a YouTube video, fetch the real title dynamically
    if (doc.sourceName && doc.sourceName.startsWith('YouTube: ')) {
      const videoId = doc.sourceName.replace('YouTube: ', '');
      fetch(`https://noembed.com/embed?dataType=json&url=https://www.youtube.com/watch?v=${videoId}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.title) {
            setDisplayTitle(data.title);
          }
        })
        .catch(err => console.log('Could not fetch YT title', err));
    }
  }, [doc.sourceName]);

  // Safely parse the date or return a fallback
  const dateString = doc.uploadDate && !isNaN(new Date(doc.uploadDate).getTime()) 
    ? new Date(doc.uploadDate).toLocaleDateString() 
    : 'Added recently';

  return (
    <div 
      onClick={() => onToggle(doc.documentId)}
      className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all shadow-sm ${selected ? 'bg-blue-50 dark:bg-blue-900/20 border-2 border-blue-200 dark:border-blue-800' : 'bg-white dark:bg-slate-800 border-2 border-transparent hover:border-gray-200 dark:hover:border-slate-600'}`}
    >
      {selected ? (
        <CheckSquare className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
      ) : (
        <Square className="w-5 h-5 text-gray-400 dark:text-slate-500 flex-shrink-0" />
      )}
      
      <div className="overflow-hidden">
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 truncate" title={displayTitle}>
          {doc.sourceName.startsWith('YouTube: ') && displayTitle !== doc.sourceName ? '🎥 ' : ''}{displayTitle}
        </p>
        <p className="text-xs text-gray-500 dark:text-slate-400">
          {dateString}
        </p>
      </div>
    </div>
  );
};

export default function Workspace() {
  const navigate = useNavigate();

  // --- THEME STATE ---
  const [isDarkMode, setIsDarkMode] = useState(false);

  // --- AUTH STATE ---
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // --- STATE MANAGEMENT ---
  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  
  const [chatHistory, setChatHistory] = useState([]);
  const [currentQuestion, setCurrentQuestion] = useState('');
  
  const [isUploading, setIsUploading] = useState(false);
  const [isChatting, setIsChatting] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState('');

  const chatEndRef = useRef(null);

  // --- THEME EFFECT ---
  // This physically adds the 'dark' class to the HTML root element
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // --- INITIALIZATION & AUTH CHECK ---
  useEffect(() => {
    const verifyUser = async () => {
      try {
        await api.get('/api/auth/check-auth');
        setIsCheckingAuth(false);
        fetchDocuments(); // Only fetch documents if auth succeeds
      } catch (error) {
        console.error('Authentication failed, redirecting to login...');
        navigate('/login'); 
      }
    };

    verifyUser();
  }, [navigate]);

  useEffect(() => {
    // Auto-scroll to bottom of chat when new messages arrive
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isChatting]);

  // --- API CALLS ---
  const fetchDocuments = async () => {
    try {
      const res = await api.get('/documents');
      setDocuments(res.data.documents || []);
    } catch (error) {
      console.error('Failed to fetch documents:', error);
      if (error.response && error.response.status === 401) {
        navigate('/login');
      }
    }
  };

  const handlePdfUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setIsUploading(true);
    try {
      await api.post('/upload/pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await fetchDocuments(); 
    } catch (error) {
      alert('Failed to upload PDF.');
    } finally {
      setIsUploading(false);
      event.target.value = null; 
    }
  };

  const handleYoutubeUpload = async (e) => {
    e.preventDefault();
    if (!youtubeUrl) return;

    setIsUploading(true);
    try {
      await api.post('/upload/youtube', { url: youtubeUrl });
      setYoutubeUrl('');
      await fetchDocuments(); 
    } catch (error) {
      alert('Failed to process YouTube video.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!currentQuestion.trim()) return;

    const questionText = currentQuestion;
    setCurrentQuestion('');
    setIsChatting(true);

    const newChatHistory = [...chatHistory, { role: 'user', text: questionText }];
    setChatHistory(newChatHistory);

    try {
      const res = await api.post('/chat', {
        question: questionText,
        documentIds: selectedDocIds,
        chatHistory: chatHistory 
      });

      setChatHistory([
        ...newChatHistory, 
        { 
          role: 'model', 
          text: res.data.answer, 
          citations: res.data.citations 
        }
      ]);
    } catch (error) {
      if (error.response && error.response.status === 401) {
        navigate('/login');
        return;
      }
      setChatHistory([
        ...newChatHistory, 
        { role: 'model', text: 'Sorry, I encountered an error while searching your documents.' }
      ]);
    } finally {
      setIsChatting(false);
    }
  };
  
  const returnDocIds = (docIds, docId) => {
    const newDocIds = docIds.includes(docId)? docIds.filter(id => id !== docId) : [...docIds, docId]
    return newDocIds
  }

  const toggleDocumentSelection = (docId) => {
    setSelectedDocIds(returnDocIds(selectedDocIds, docId));
  };

  // --- RENDER ---

  if (isCheckingAuth) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gray-50 dark:bg-slate-900 transition-colors duration-200">
        <Loader2 className="w-10 h-10 text-blue-600 dark:text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-gray-50 dark:bg-slate-900 text-gray-900 dark:text-gray-100 font-sans transition-colors duration-200">
      
      {/* LEFT SIDEBAR: Document Management */}
      <div className="w-1/4 bg-white dark:bg-slate-800 border-r border-gray-200 dark:border-slate-700 flex flex-col shadow-sm z-10 transition-colors duration-200">
        <div className="p-6 border-b border-gray-200 dark:border-slate-700">
          <h1 className="text-xl font-bold flex items-center gap-2 mb-6 text-gray-900 dark:text-white">
            <MessageSquare className="text-blue-600 dark:text-blue-400" />
            Study Workspace
          </h1>

          <div className="mb-4">
            <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-gray-300 dark:border-slate-600 border-dashed rounded-lg cursor-pointer bg-gray-50 dark:bg-slate-700/50 hover:bg-gray-100 dark:hover:bg-slate-700 hover:border-blue-400 dark:hover:border-blue-500 transition-all">
              <div className="flex flex-col items-center justify-center pt-5 pb-6">
                {isUploading ? (
                  <Loader2 className="w-6 h-6 text-gray-500 dark:text-gray-400 animate-spin" />
                ) : (
                  <UploadCloud className="w-6 h-6 text-gray-500 dark:text-gray-400 mb-2" />
                )}
                <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Upload PDF</p>
              </div>
              <input type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} disabled={isUploading} />
            </label>
          </div>

          <form onSubmit={handleYoutubeUpload} className="flex gap-2">
            <input 
              type="text" 
              placeholder="YouTube URL..." 
              className="flex-1 p-2 border border-gray-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-gray-900 dark:text-white rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              disabled={isUploading}
            />
            <button type="submit" disabled={isUploading || !youtubeUrl} className="bg-red-600 text-white p-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition">
              <FaYoutube className="w-5 h-5" />
            </button>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-gray-50/50 dark:bg-slate-900/50">
          <h2 className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-4">Your Resources</h2>
          {documents.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-slate-400 text-center mt-4">No documents uploaded yet.</p>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => (
                <ResourceItem 
                  key={doc.documentId}
                  doc={doc}
                  selected={selectedDocIds.includes(doc.documentId)}
                  onToggle={toggleDocumentSelection}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT MAIN AREA: Chat Interface */}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 transition-colors duration-200 relative">
        
        {/* Header */}
        <div className="h-16 border-b border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between px-8 shadow-sm z-10 transition-colors duration-200">
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-green-500"></span>
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
              {selectedDocIds.length === 0 
                ? "Searching across all documents" 
                : `Filtering search to ${selectedDocIds.length} selected document(s)`}
            </p>
          </div>

          {/* THEME TOGGLE BUTTON */}
          <button
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 rounded-lg bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
            aria-label="Toggle Dark Mode"
          >
            {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>

        {/* Chat History */}
        <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-gray-50/50 dark:bg-slate-900/50">
          {chatHistory.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-slate-500">
              <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-full mb-4">
                <Bot className="w-10 h-10 text-blue-600 dark:text-blue-400" />
              </div>
              <h2 className="text-xl font-semibold text-gray-700 dark:text-gray-200">How can I help you study?</h2>
              <p className="text-sm mt-2 text-gray-500 dark:text-slate-400">Ask a question about your uploaded documents.</p>
            </div>
          ) : (
            chatHistory.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <div key={idx} className={`flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}>
                  
                  {/* AI Avatar (Left side) */}
                  {!isUser && (
                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-slate-800 flex items-center justify-center mr-3 mt-1 flex-shrink-0 shadow-sm border border-blue-200 dark:border-slate-700">
                      <Bot className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    </div>
                  )}

                  {/* Message Bubble */}
                  <div className={`max-w-[75%] rounded-2xl p-6 shadow-sm ${
                    isUser 
                      ? 'bg-blue-600 text-white rounded-tr-sm shadow-md' 
                      : 'bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-800 dark:text-gray-200 rounded-tl-sm'
                  }`}>
                    
                    {/* Message Text rendering */}
                    <div className="text-[15px] leading-relaxed">
                      {isUser ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <ReactMarkdown 
                          components={{
                            p: ({node, ...props}) => <p className="mb-4 last:mb-0" {...props} />,
                            ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-2 marker:text-blue-500 dark:marker:text-blue-400" {...props} />,
                            ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-4 space-y-2 marker:text-blue-500 dark:marker:text-blue-400" {...props} />,
                            li: ({node, ...props}) => <li className="leading-relaxed" {...props} />,
                            strong: ({node, ...props}) => <strong className="font-semibold text-gray-900 dark:text-white" {...props} />,
                          }}
                        >
                          {msg.text}
                        </ReactMarkdown>
                      )}
                    </div>

                    {/* Citations (Only show if model has them) */}
                    {!isUser && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-5 pt-4 border-t border-gray-100 dark:border-slate-700">
                        <p className="text-[11px] font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-3">Sources Used</p>
                        <div className="flex flex-wrap gap-2">
                          {msg.citations.map((cite, cIdx) => (
                            <div key={cIdx} className="flex items-center gap-1.5 bg-blue-50 dark:bg-slate-700/50 px-3 py-1.5 rounded-lg border border-blue-100 dark:border-slate-600 shadow-sm transition hover:bg-blue-100 dark:hover:bg-slate-700 cursor-default">
                              <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">{cite.source}</span>
                              {cite.pagesUsed && cite.pagesUsed.length > 0 && (
                                <span className="text-xs text-blue-600 dark:text-blue-400 font-medium bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded-md border border-blue-200 dark:border-slate-600">
                                  p. {cite.pagesUsed.join(', ')}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>

                  {/* User Avatar (Right side) */}
                  {isUser && (
                    <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center ml-3 mt-1 flex-shrink-0 shadow-sm border border-gray-300 dark:border-slate-600">
                      <User className="w-5 h-5 text-gray-600 dark:text-gray-300" />
                    </div>
                  )}

                </div>
              );
            })
          )}

          {/* Typing Indicator */}
          {isChatting && (
            <div className="flex justify-start w-full">
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-slate-800 flex items-center justify-center mr-3 mt-1 flex-shrink-0 shadow-sm border border-blue-200 dark:border-slate-700">
                <Bot className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl rounded-tl-sm p-5 shadow-sm flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin" />
                <span className="text-sm text-gray-500 dark:text-gray-400 font-medium">Synthesizing answer...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Chat Input */}
        <div className="p-6 bg-white dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 z-10 transition-colors duration-200">
          <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto relative">
            <input
              type="text"
              value={currentQuestion}
              onChange={(e) => setCurrentQuestion(e.target.value)}
              placeholder="Ask anything about your documents..."
              className="w-full pl-6 pr-14 py-4 bg-gray-50 dark:bg-slate-900 border border-gray-300 dark:border-slate-600 text-gray-900 dark:text-white rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:border-blue-500 transition-all shadow-inner text-[15px]"
              disabled={isChatting || isUploading}
            />
            <button 
              type="submit" 
              disabled={!currentQuestion.trim() || isChatting}
              className="absolute right-2 top-2 bottom-2 bg-blue-600 text-white p-3 rounded-full hover:bg-blue-700 disabled:opacity-50 transition shadow-sm"
            >
              <Send className="w-5 h-5 ml-0.5" />
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}