'use client';

import { isLegacyPaymentMessage } from '@/lib/legacyPayments'
import React, { useState, useEffect, useRef } from 'react';
import { useRole } from '@/context/RoleContext';
import { io, Socket } from 'socket.io-client';

export default function LiveChatAdmin() {
  const { user } = useRole();
  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSession, setActiveSession] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const audioCtxRef = useRef<any>(null);

  useEffect(() => {
    const initAudio = () => {
      try {
        if (!audioCtxRef.current) {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) {
            audioCtxRef.current = new AudioContextClass();
          }
        }
        if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume();
        }
      } catch (e) {}
    };

    document.addEventListener('touchstart', initAudio, { once: true });
    document.addEventListener('click', initAudio, { once: true });

    return () => {
      document.removeEventListener('touchstart', initAudio);
      document.removeEventListener('click', initAudio);
    };
  }, []);
  
  useEffect(() => {
    fetchSessions();

    const playNotificationSound = () => {
      try {
        if (!audioCtxRef.current) {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) {
            audioCtxRef.current = new AudioContextClass();
          }
        }
        const audioCtx = audioCtxRef.current;
        if (!audioCtx) return;
        
        if (audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
        oscillator.frequency.setValueAtTime(1108.73, audioCtx.currentTime + 0.1);
        
        gainNode.gain.setValueAtTime(1.0, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
        
        oscillator.start(audioCtx.currentTime);
        oscillator.stop(audioCtx.currentTime + 0.5);
      } catch(e) {}
    };

    const token = localStorage.getItem('tq_token');
    if (!user?.id || !token) return;

    const newSocket = io(process.env.NEXT_PUBLIC_API_URL || '', {
      auth: { token },
      transports: ['websocket', 'polling'],
      path: '/socket.io'
    });

    newSocket.on('connect', () => {
      newSocket.emit('join', 'admin_room');
    });

    newSocket.on('chat_session_updated', (updatedSession) => {
      setSessions(prev => {
        const exists = prev.find(s => s.id === updatedSession.id);
        if (exists) {
          return prev.map(s => s.id === updatedSession.id ? { ...s, ...updatedSession } : s);
        }
        return [updatedSession, ...prev];
      });
      if (updatedSession.status === 'PENDING_LIVE_CHAT' || updatedSession.status === 'LIVE_CHAT') {
        playNotificationSound();
      }
      if (activeSession?.id === updatedSession.id) {
        setActiveSession((prev: any) => ({ ...prev, ...updatedSession }));
      }
    });

    newSocket.on('new_chat_message', (msg) => {
      if (activeSession?.id === msg.sessionId) {
        setMessages(prev => [...prev, msg]);
        scrollToBottom();
      }
      playNotificationSound();
      // Update session list to show activity
      setSessions(prev => prev.map(s => s.id === msg.sessionId ? { ...s, updatedAt: new Date() } : s));
    });

    newSocket.on('new_admin_message', (msg) => {
      if (activeSession?.id === msg.sessionId) {
        setMessages(prev => [...prev, msg]);
        scrollToBottom();
      }
    });

    newSocket.on('message_updated', (updatedMsg) => {
      setMessages(prev => prev.map(m => m.id === updatedMsg.id ? { ...m, content: updatedMsg.content } : m));
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [activeSession, user?.id]);

  useEffect(() => {
    if (activeSession) {
      fetchMessages(activeSession.id);
    }
  }, [activeSession]);

  const fetchSessions = async () => {
    try {
      const res = await fetch('/api/admin/chat-sessions', { credentials: 'include',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) }
      });
      const data = await res.json();
      if (Array.isArray(data)) setSessions(data);
    } catch (err) {}
  };

  const fetchMessages = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/chat-sessions/${id}/messages`, { credentials: 'include',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) }
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setMessages(data);
        scrollToBottom();
      }
    } catch (err) {}
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 100);
  };

  const joinSession = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/chat-sessions/${id}/join`, { credentials: 'include',
        method: 'POST',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) }
      });
      const data = await res.json();
      if (data.success) {
        setActiveSession(data.session);
        fetchSessions();
      }
    } catch (err) {}
  };

  const endSession = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn kết thúc hỗ trợ trực tiếp và trả khách về cho AI?')) return;
    try {
      const res = await fetch(`/api/admin/chat-sessions/${id}/end`, { credentials: 'include',
        method: 'POST',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) }
      });
      if (res.ok) {
        fetchSessions();
        if (activeSession?.id === id) {
          setActiveSession(null);
          setMessages([]);
          setIsSidebarOpen(true);
        }
      } else {
        const data = await res.json();
        alert('Lỗi: ' + (data.error || 'Không thể kết thúc'));
      }
    } catch (err) {
      alert('Lỗi kết nối máy chủ!');
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeSession) return;

    try {
      const res = await fetch(`/api/admin/chat-sessions/${activeSession.id}/message`, { credentials: 'include',
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {})
        },
        body: JSON.stringify({ content: input })
      });
      if (res.ok) {
        setInput('');
      }
    } catch (err) {}
  };

  const handleSelectSession = (s: any) => {
    setActiveSession(s);
    setIsSidebarOpen(false);
  };

  return (
    <div className="tq-card flex h-[calc(100vh-116px)] overflow-hidden relative">
      {/* Sidebar */}
      <div className={`${isSidebarOpen ? 'flex' : 'hidden'} md:flex w-full md:w-[320px] shrink-0 border-r border-outline-variant flex-col bg-surface absolute md:relative inset-0 z-20`}>
        <div className="px-4 py-3.5 border-b border-outline-variant bg-surface shrink-0">
          <h2 className="font-bold text-sm text-on-surface">Live Chat &amp; Hỗ trợ</h2>
          <p className="text-xs text-on-surface-variant mt-0.5">Danh sách phiên trò chuyện học vụ</p>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-outline-variant/60">
          {sessions.map(s => (
            <div 
              key={s.id} 
              onClick={() => handleSelectSession(s)}
              className={`px-4 py-3.5 cursor-pointer hover:bg-surface-container/50 transition-colors border-l-[3px] ${
                activeSession?.id === s.id
                  ? 'bg-[#eaf2ff]/70 dark:bg-[#086fb5]/15 border-l-[#086fb5]'
                  : 'border-l-transparent'
              }`}
            >
              <div className="flex justify-between items-start gap-2 mb-1">
                <h3 className="font-semibold text-sm text-on-surface truncate">{s.user?.name || 'Khách hàng'}</h3>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                  s.status === 'LIVE_CHAT'
                    ? 'bg-[#fff0e7] dark:bg-[#f05a28]/20 text-[#c9471a] dark:text-[#ff9c78]'
                    : 'bg-surface-container text-on-surface-variant'
                }`}>
                  {s.status === 'LIVE_CHAT' ? 'ĐANG CHAT' : 'TRỢ LÝ AI'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant truncate">{s.user?.email}</p>
              {s.technician && (
                <p className="text-[11px] text-[#086fb5] dark:text-[#7dc1ff] mt-1.5 font-medium bg-[#eaf2ff] dark:bg-[#086fb5]/15 inline-block px-2 py-0.5 rounded-md">
                  Phụ trách: {s.technician.name}
                </p>
              )}
            </div>
          ))}
          {sessions.length === 0 && (
            <div className="p-8 text-center text-sm text-on-surface-variant">
              Chưa có phiên trò chuyện nào
            </div>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col bg-surface-container/25 relative z-10 min-w-0">
        {activeSession ? (
          <>
            {/* Header */}
            <div className="h-16 px-4 md:px-5 border-b border-outline-variant flex items-center justify-between bg-surface shrink-0 z-10">
              <div className="flex items-center gap-2 min-w-0">
                <button 
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  className="md:hidden p-1.5 rounded-lg text-on-surface-variant hover:text-[#086fb5] -ml-1"
                >
                  <span className="material-symbols-outlined">arrow_back</span>
                </button>
                <div className="min-w-0">
                  <h2 className="font-bold text-sm text-on-surface truncate">{activeSession.user?.name || 'Khách hàng'}</h2>
                  <p className="text-xs text-on-surface-variant truncate">{activeSession.user?.email}</p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                {activeSession.status !== 'LIVE_CHAT' ? (
                  <button type="button" onClick={() => joinSession(activeSession.id)} className="btn-primary px-3.5 py-1.5 text-xs font-semibold rounded-lg">
                    Tham gia hỗ trợ
                  </button>
                ) : (
                  <button type="button" onClick={() => endSession(activeSession.id)} className="px-3.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors">
                    Kết thúc Chat
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div ref={messagesContainerRef} className="flex-1 p-5 overflow-y-auto custom-scrollbar">
              <div className="space-y-3">
                {messages.filter(m => !isLegacyPaymentMessage(m.content)).map((m, i) => (
                  <div key={i} className={`flex ${m.senderRole === 'USER' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words [word-break:break-word] ${
                      m.senderRole === 'USER' 
                        ? 'bg-surface border border-outline-variant text-on-surface rounded-bl-sm' 
                        : m.senderRole === 'AI'
                          ? 'bg-[#fff0e7] dark:bg-[#f05a28]/15 text-[#182033] dark:text-slate-100 border border-[#f05a28]/25 rounded-br-sm'
                          : 'bg-[#eaf2ff] dark:bg-[#086fb5]/25 text-[#182033] dark:text-white border border-[#086fb5]/25 rounded-br-sm'
                    }`}>
                      {m.senderRole === 'TECHNICIAN' && <div className="text-[10px] font-bold text-[#086fb5] dark:text-[#7dc1ff] mb-1">Tư vấn viên</div>}
                      {m.senderRole === 'AI' && <div className="text-[10px] font-bold text-[#c9471a] dark:text-[#ff9c78] mb-1">Trợ lý AI</div>}
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Input */}
            {activeSession.status === 'LIVE_CHAT' ? (
              <div className="p-3.5 bg-surface border-t border-outline-variant">
                <form onSubmit={sendMessage} className="flex gap-2 w-full">
                  <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder="Nhập tin nhắn hỗ trợ..."
                    className="min-w-0 flex-1 rounded-xl border border-outline-variant bg-surface-container/40 px-3.5 py-2.5 text-sm text-on-surface focus:border-[#086fb5] focus:outline-none"
                  />
                  <button type="submit" disabled={!input.trim()} className="btn-primary shrink-0 px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50">
                    Gửi
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-3.5 bg-surface border-t border-outline-variant text-center text-xs text-on-surface-variant">
                Bấm &ldquo;Tham gia hỗ trợ&rdquo; ở góc trên để trò chuyện trực tiếp với học viên.
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-on-surface-variant flex-col gap-2">
            <span className="material-symbols-outlined text-5xl opacity-40">forum</span>
            <p className="text-sm">Chọn một phiên trò chuyện để xem chi tiết</p>
          </div>
        )}
      </div>
    </div>
  );
}
