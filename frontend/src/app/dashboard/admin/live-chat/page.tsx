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
      const res = await fetch('/api/admin/chat-sessions', {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('tq_token')}` }
      });
      const data = await res.json();
      if (Array.isArray(data)) setSessions(data);
    } catch (err) {}
  };

  const fetchMessages = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/chat-sessions/${id}/messages`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('tq_token')}` }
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
      const res = await fetch(`/api/admin/chat-sessions/${id}/join`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('tq_token')}` }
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
      const res = await fetch(`/api/admin/chat-sessions/${id}/end`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('tq_token')}` }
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
      const res = await fetch(`/api/admin/chat-sessions/${activeSession.id}/message`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('tq_token')}`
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
    <div className="flex h-[calc(100vh-100px)] bg-surface rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden relative">
      {/* Sidebar */}
      <div className={`${isSidebarOpen ? 'flex' : 'hidden'} md:flex w-full md:w-1/3 border-r border-outline-variant/30 flex-col bg-surface md:bg-surface-variant/30 absolute md:relative inset-0 z-20`}>
        <div className="p-4 border-b border-outline-variant/30 bg-surface shrink-0">
          <h2 className="font-bold text-on-surface">Live Chat & Hỗ trợ</h2>
          <p className="text-xs text-on-surface-variant mt-1">Danh sách yêu cầu chat trực tiếp</p>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {sessions.map(s => (
            <div 
              key={s.id} 
              onClick={() => handleSelectSession(s)}
              className={`p-4 border-b border-outline-variant/30 cursor-pointer hover:bg-primary/5 transition-colors ${activeSession?.id === s.id ? 'bg-primary/10 border-l-4 border-l-primary' : 'border-l-4 border-l-transparent'}`}
            >
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold text-sm text-on-surface truncate pr-2">{s.user?.name || 'Khách hàng'}</h3>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 ${s.status === 'LIVE_CHAT' ? 'bg-red-500/20 text-red-400' : 'bg-surface-variant text-on-surface-variant'}`}>
                  {s.status === 'LIVE_CHAT' ? 'ĐANG CHAT' : 'AI MODE'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant truncate">{s.user?.email}</p>
              {s.technician && (
                <p className="text-[10px] text-primary mt-2 font-medium bg-primary/10 inline-block px-1.5 py-0.5 rounded">
                  Hỗ trợ: {s.technician.name}
                </p>
              )}
            </div>
          ))}
          {sessions.length === 0 && (
            <div className="p-8 text-center text-sm text-on-surface-variant">
              Không có phiên chat nào
            </div>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col bg-background relative z-10 w-full">
        {activeSession ? (
          <>
            {/* Header */}
            <div className="h-16 px-4 md:px-6 border-b border-outline-variant/30 flex items-center justify-between bg-surface shrink-0 shadow-sm z-10">
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setIsSidebarOpen(true)}
                  className="md:hidden p-2 text-on-surface-variant hover:text-primary -ml-2"
                >
                  <span className="material-symbols-outlined">arrow_back</span>
                </button>
                <div>
                  <h2 className="font-bold text-on-surface">Chat với {activeSession.user?.name}</h2>
                  <p className="text-xs text-on-surface-variant">{activeSession.user?.email}</p>
                </div>
              </div>
              <div className="flex gap-2">
                {activeSession.status !== 'LIVE_CHAT' ? (
                  <button onClick={() => joinSession(activeSession.id)} className="px-4 py-1.5 bg-primary text-on-primary text-sm font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-sm">
                    Tham gia hỗ trợ
                  </button>
                ) : (
                  <button onClick={() => endSession(activeSession.id)} className="px-4 py-1.5 bg-red-500/20 text-red-400 text-sm font-bold rounded-lg hover:bg-red-500/30 transition-colors">
                    Kết thúc Chat
                  </button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div ref={messagesContainerRef} className="flex-1 p-6 overflow-y-auto custom-scrollbar bg-background/50">
              <div className="space-y-4">
                {messages.filter(m => !isLegacyPaymentMessage(m.content)).map((m, i) => (
                  <div key={i} className={`flex ${m.senderRole === 'USER' ? 'justify-start' : 'justify-end'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm break-words [word-break:break-word] ${
                      m.senderRole === 'USER' 
                        ? 'bg-surface border border-outline-variant/30 text-on-surface rounded-bl-sm' 
                        : m.senderRole === 'AI'
                          ? 'bg-purple-500/10 text-purple-300 border border-purple-500/20 rounded-br-sm'
                          : 'bg-primary/20 text-primary border border-primary/20 rounded-br-sm'
                    }`}>
                      {m.senderRole === 'TECHNICIAN' && <div className="text-[10px] font-bold text-primary-100 mb-1">Kỹ thuật viên</div>}
                      {m.senderRole === 'AI' && <div className="text-[10px] font-bold text-purple-400 mb-1">AI Trả lời</div>}
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Input */}
            {activeSession.status === 'LIVE_CHAT' ? (
              <div className="p-4 bg-surface border-t border-outline-variant/30">
                <form onSubmit={sendMessage} className="flex gap-2 w-full">
                  <input
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder="Nhập tin nhắn..."
                    className="input-glass min-w-0 flex-1 bg-surface-variant/30 border-outline-variant/50 focus:bg-surface-variant/50"
                  />
                  <button type="submit" disabled={!input.trim()} className="btn-primary shrink-0 px-4 sm:px-6 py-2.5 rounded-xl disabled:opacity-50">
                    Gửi
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-4 bg-surface-variant/30 border-t border-outline-variant/30 text-center text-sm text-on-surface-variant">
                Bấm "Tham gia hỗ trợ" để bắt đầu chat trực tiếp với khách hàng.
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-on-surface-variant/50 flex-col">
            <span className="material-symbols-outlined text-6xl mb-4 opacity-50">forum</span>
            <p>Chọn một đoạn chat để xem</p>
          </div>
        )}
      </div>
    </div>
  );
}
