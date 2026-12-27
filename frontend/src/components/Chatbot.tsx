'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { useRole } from '@/context/RoleContext';
import { isLegacyPaymentMessage, mentionsLegacyPayments } from '@/lib/legacyPayments';

type ChatStatus = 'AI_MODE' | 'PENDING_LIVE_CHAT' | 'LIVE_CHAT';
type TransportState = 'connecting' | 'socket' | 'http_fallback' | 'error';

type Message = {
  id?: string;
  role: 'user' | 'model' | 'technician';
  text: string;
  technicianName?: string;
};

const GREETING: Message = {
  id: 'greeting',
  role: 'model',
  text: 'Chào bạn! Mình là Trợ lý Học vụ của TQ Academy. Bạn cần tư vấn khóa học hay lịch học Live thì nhắn mình nhé!',
};

function mapServerMessage(m: any): Message {
  return {
    id: m.id,
    role: m.senderRole === 'USER' ? 'user' : m.senderRole === 'TECHNICIAN' ? 'technician' : 'model',
    text: m.content ?? '',
    technicianName: m.technicianName,
  };
}

function mergeMessagesById(prev: Message[], incoming: Message[]): Message[] {
  const result = [...prev];
  const indexById = new Map<string, number>();
  result.forEach((msg, idx) => {
    if (msg.id) indexById.set(msg.id, idx);
  });

  for (const msg of incoming) {
    if (msg.id && indexById.has(msg.id)) {
      const idx = indexById.get(msg.id)!;
      result[idx] = { ...result[idx], ...msg };
    } else {
      if (msg.id) indexById.set(msg.id, result.length);
      result.push(msg);
    }
  }
  return result;
}

function normalizeCanonicalHistory(history: any[]): Message[] {
  if (!Array.isArray(history) || history.length === 0) {
    return [GREETING];
  }
  const seen = new Set<string>();
  const deduped: Message[] = [];
  for (const item of history) {
    const mapped = mapServerMessage(item);
    if (mapped.id) {
      if (seen.has(mapped.id)) continue;
      seen.add(mapped.id);
    }
    deduped.push(mapped);
  }
  return deduped;
}

export default function Chatbot() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<ChatStatus>('AI_MODE');
  const [transportState, setTransportState] = useState<TransportState>('connecting');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [authBlocked, setAuthBlocked] = useState(false);
  const [sessionEpoch, setSessionEpoch] = useState(0);

  const { user } = useRole();
  const accountId = user?.id;

  const audioCtxRef = useRef<any>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const statusRef = useRef<ChatStatus>('AI_MODE');
  const socketRef = useRef<Socket | null>(null);
  const socketConnectedRef = useRef(false);
  const authBlockedRef = useRef(false);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failureCountRef = useRef(0);
  const lastServerMsgIdRef = useRef<string | null>(null);
  const hasLoadedHistoryRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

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
      } catch {}
    };

    document.addEventListener('touchstart', initAudio, { once: true });
    document.addEventListener('click', initAudio, { once: true });

    return () => {
      document.removeEventListener('touchstart', initAudio);
      document.removeEventListener('click', initAudio);
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, scrollToBottom]);

  const playNotificationSound = useCallback(() => {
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
    } catch {}
  }, []);

  const clearPollTimer = useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const abortInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const isHiddenRoute =
    pathname === '/' ||
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/register') ||
    pathname?.startsWith('/forgot-password') ||
    pathname?.startsWith('/reset-password') ||
    pathname?.startsWith('/checkout') ||
    pathname?.startsWith('/maintenance');

  const blockAuth = useCallback(
    (message: string) => {
      authBlockedRef.current = true;
      clearPollTimer();
      abortInFlight();
      socketConnectedRef.current = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setAuthBlocked(true);
      setTransportState('error');
      setSyncError(message);
    },
    [clearPollTimer, abortInFlight]
  );

  const fetchHistory = useCallback(
    async (token: string, opts?: { notifyNew?: boolean }): Promise<boolean> => {
      if (!token || authBlockedRef.current || inFlightRef.current || !mountedRef.current) return false;

      inFlightRef.current = true;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch('/api/chat/history', {
          credentials: 'include',
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!mountedRef.current || authBlockedRef.current || localStorage.getItem('tq_token') !== token) {
          return false;
        }

        if (res.status === 401 || res.status === 403) {
          failureCountRef.current += 1;
          blockAuth(`Phiên đăng nhập hết hạn hoặc không có quyền truy cập chat (HTTP ${res.status}).`);
          return false;
        }

        if (!res.ok) {
          failureCountRef.current += 1;
          setSyncError(`Không thể đồng bộ tin nhắn qua HTTP (HTTP ${res.status}).`);
          if (!socketConnectedRef.current) setTransportState('error');
          return false;
        }

        const data = await res.json().catch(() => null);
        if (!mountedRef.current || authBlockedRef.current || localStorage.getItem('tq_token') !== token) {
          return false;
        }
        if (!data || typeof data !== 'object') {
          failureCountRef.current += 1;
          setSyncError('Phản hồi lịch sử chat không hợp lệ.');
          if (!socketConnectedRef.current) setTransportState('error');
          return false;
        }

        failureCountRef.current = 0;
        setSyncError(null);
        if (!socketConnectedRef.current) {
          setTransportState('http_fallback');
        }

        const canonicalMsgs = normalizeCanonicalHistory(data.history);
        const nextStatus: ChatStatus =
          data.status === 'LIVE_CHAT' || data.status === 'PENDING_LIVE_CHAT'
            ? data.status
            : 'AI_MODE';
        const prevStatus = statusRef.current;

        const lastCanonical = canonicalMsgs[canonicalMsgs.length - 1];
        const nextLastId = lastCanonical?.id && lastCanonical.id !== 'greeting' ? lastCanonical.id : null;
        const hasNewTechMsg =
          Boolean(opts?.notifyNew) &&
          hasLoadedHistoryRef.current &&
          nextLastId !== null &&
          nextLastId !== lastServerMsgIdRef.current &&
          lastCanonical?.role === 'technician';

        lastServerMsgIdRef.current = nextLastId;
        hasLoadedHistoryRef.current = true;

        setMessages(canonicalMsgs);

        if (prevStatus !== nextStatus) {
          statusRef.current = nextStatus;
          setStatus(nextStatus);
          if (opts?.notifyNew && nextStatus === 'LIVE_CHAT') {
            playNotificationSound();
            setIsOpen(true);
          }
        }

        if (hasNewTechMsg) {
          playNotificationSound();
          setIsOpen(true);
        }

        return true;
      } catch (err: any) {
        if (err?.name === 'AbortError' || !mountedRef.current || authBlockedRef.current) {
          return false;
        }
        failureCountRef.current += 1;
        setSyncError('Mất kết nối đồng bộ tin nhắn qua HTTP. Đang thử lại...');
        if (!socketConnectedRef.current) setTransportState('error');
        return false;
      } finally {
        inFlightRef.current = false;
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [blockAuth, playNotificationSound]
  );

  // Theo dõi thay đổi token giữa các tab/lần đăng xuất hoặc đăng nhập lại.
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'tq_token') return;
      if (!ev.newValue) {
        blockAuth('Phiên đăng nhập đã kết thúc.');
        setMessages([GREETING]);
        setStatus('AI_MODE');
        statusRef.current = 'AI_MODE';
      } else if (ev.newValue !== ev.oldValue) {
        authBlockedRef.current = false;
        setAuthBlocked(false);
        setSessionEpoch((n) => n + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [blockAuth]);

  // Kết nối lại mỗi khi đăng nhập / đăng xuất / đổi tài khoản hoặc khôi phục phiên chủ động (không mở socket ở các route đang ẩn Chatbot).
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
    if (!accountId || !token || isHiddenRoute) {
      clearPollTimer();
      abortInFlight();
      socketConnectedRef.current = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      hasLoadedHistoryRef.current = false;
      lastServerMsgIdRef.current = null;
      failureCountRef.current = 0;
      authBlockedRef.current = false;
      setAuthBlocked(false);
      setSyncError(null);
      setTransportState('connecting');
      setMessages([GREETING]);
      setStatus('AI_MODE');
      statusRef.current = 'AI_MODE';
      return;
    }

    authBlockedRef.current = false;
    setAuthBlocked(false);
    setSyncError(null);
    setTransportState('connecting');
    failureCountRef.current = 0;
    hasLoadedHistoryRef.current = false;
    lastServerMsgIdRef.current = null;

    void fetchHistory(token, { notifyNew: false });

    const activeSocket = io(process.env.NEXT_PUBLIC_API_URL || '', {
      auth: { token },
      transports: ['websocket', 'polling'],
      path: '/socket.io',
      reconnectionAttempts: 3,
    });
    socketRef.current = activeSocket;

    activeSocket.on('connect', () => {
      if (!mountedRef.current || authBlockedRef.current) {
        activeSocket.disconnect();
        return;
      }
      socketConnectedRef.current = true;
      setTransportState('socket');
      setSyncError(null);
      clearPollTimer();
      const latestToken = localStorage.getItem('tq_token');
      if (latestToken) {
        void fetchHistory(latestToken, { notifyNew: true });
      }
    });

    activeSocket.on('connect_error', () => {
      if (!mountedRef.current || authBlockedRef.current) return;
      socketConnectedRef.current = false;
      setTransportState((prev) => (prev === 'error' ? 'error' : 'http_fallback'));
    });

    activeSocket.on('disconnect', () => {
      if (!mountedRef.current || authBlockedRef.current) return;
      socketConnectedRef.current = false;
      setTransportState((prev) => (prev === 'error' ? 'error' : 'http_fallback'));
    });

    activeSocket.on('receive_message_' + accountId, (msg: any) => {
      if (authBlockedRef.current) return;
      const mapped = mapServerMessage(msg);
      if (mapped.id) {
        lastServerMsgIdRef.current = mapped.id;
      }
      setMessages((prev) => {
        const withoutGreeting = prev.filter((p) => p.id !== 'greeting');
        return mergeMessagesById(withoutGreeting, [mapped]);
      });
      if (msg.senderRole === 'TECHNICIAN' || msg.senderRole === 'SYSTEM') {
        playNotificationSound();
        setIsOpen(true);
      }
      scrollToBottom();
    });

    activeSocket.on('message_updated_' + accountId, (updatedMsg: any) => {
      if (authBlockedRef.current) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === updatedMsg.id ? { ...m, text: updatedMsg.content } : m))
      );
    });

    activeSocket.on('chat_status_changed_' + accountId, (data: any) => {
      if (authBlockedRef.current) return;
      const nextStatus: ChatStatus =
        data.status === 'LIVE_CHAT' || data.status === 'PENDING_LIVE_CHAT'
          ? data.status
          : 'AI_MODE';
      statusRef.current = nextStatus;
      setStatus(nextStatus);
      if (nextStatus === 'LIVE_CHAT' && data.technicianName) {
        playNotificationSound();
        setIsOpen(true);
      }
      const latestToken = localStorage.getItem('tq_token');
      if (latestToken) {
        void fetchHistory(latestToken, { notifyNew: false });
      }
      scrollToBottom();
    });

    return () => {
      socketConnectedRef.current = false;
      activeSocket.disconnect();
      if (socketRef.current === activeSocket) {
        socketRef.current = null;
      }
      clearPollTimer();
      abortInFlight();
      setMessages([GREETING]);
      setStatus('AI_MODE');
      statusRef.current = 'AI_MODE';
    };
  }, [accountId, isHiddenRoute, sessionEpoch, fetchHistory, clearPollTimer, abortInFlight, playNotificationSound, scrollToBottom]);

  // HTTP canonical fallback polling chỉ khi socket chưa kết nối, chưa bị chặn auth, tab đang hiển thị và panel mở hoặc có phiên pending/live.
  const shouldFallbackPoll =
    Boolean(accountId) &&
    !isHiddenRoute &&
    !authBlocked &&
    transportState !== 'socket' &&
    (isOpen || status === 'PENDING_LIVE_CHAT' || status === 'LIVE_CHAT');

  useEffect(() => {
    if (!shouldFallbackPoll || authBlockedRef.current) {
      clearPollTimer();
      return;
    }

    let cancelled = false;

    const getDelayMs = () => {
      const baseMs = statusRef.current === 'LIVE_CHAT' || statusRef.current === 'PENDING_LIVE_CHAT' ? 2500 : 5000;
      return Math.min(30000, baseMs * Math.pow(2, Math.min(failureCountRef.current, 4)));
    };

    const scheduleNext = () => {
      if (cancelled || !mountedRef.current || socketConnectedRef.current || authBlockedRef.current) return;
      clearPollTimer();
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled || !mountedRef.current || socketConnectedRef.current || authBlockedRef.current) return;
        if (document.visibilityState !== 'visible') return;
        const token = localStorage.getItem('tq_token');
        if (!token) {
          clearPollTimer();
          return;
        }
        await fetchHistory(token, { notifyNew: true });
        if (!authBlockedRef.current) {
          scheduleNext();
        }
      }, getDelayMs());
    };

    const refetchNow = () => {
      if (cancelled || !mountedRef.current || authBlockedRef.current || document.visibilityState !== 'visible') return;
      const token = localStorage.getItem('tq_token');
      if (!token) return;
      clearPollTimer();
      void fetchHistory(token, { notifyNew: true }).finally(() => {
        if (!authBlockedRef.current) {
          scheduleNext();
        }
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refetchNow();
      } else {
        clearPollTimer();
        abortInFlight();
      }
    };

    const onWindowFocus = () => {
      refetchNow();
    };

    if (document.visibilityState === 'visible') {
      scheduleNext();
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      cancelled = true;
      clearPollTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [shouldFallbackPoll, status, fetchHistory, clearPollTimer, abortInFlight]);

  const closeGreeting = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowGreeting(false);
  };

  const requestLiveChat = useCallback(
    async (platform?: string) => {
      const token = localStorage.getItem('tq_token');
      if (!token) {
        setSyncError('Vui lòng đăng nhập để kết nối tư vấn viên.');
        return;
      }
      setSyncError(null);
      try {
        const userMsg = platform ? `Tôi cần tư vấn dịch vụ ${platform} Ads` : '';
        const res = await fetch('/api/chat/request-live-chat', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message: userMsg }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setSyncError(data.error || `Không thể gửi yêu cầu hỗ trợ trực tiếp (HTTP ${res.status}).`);
          return;
        }

        statusRef.current = 'PENDING_LIVE_CHAT';
        setStatus('PENDING_LIVE_CHAT');

        if (platform) {
          await fetch('/api/chat', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ message: userMsg, history: [] }),
          }).catch(() => {});
        }

        await fetchHistory(token, { notifyNew: false });
        scrollToBottom();
      } catch {
        setSyncError('Lỗi kết nối khi gửi yêu cầu tư vấn viên.');
      }
    },
    [fetchHistory, scrollToBottom]
  );

  useEffect(() => {
    const handleTrigger = (e: any) => {
      const platform = e.detail?.platform;
      setIsOpen(true);
      setShowGreeting(false);
      setTimeout(() => {
        if (statusRef.current !== 'LIVE_CHAT') {
          void requestLiveChat(platform);
        } else if (platform) {
          const token = localStorage.getItem('tq_token');
          const userMsg = `Tôi cần tư vấn dịch vụ ${platform} Ads`;
          setMessages((prevMsgs) => [...prevMsgs, { role: 'user', text: userMsg }]);
          if (token) {
            fetch('/api/chat', {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ message: userMsg, history: [] }),
            })
              .then(() => fetchHistory(token, { notifyNew: false }))
              .catch(() => {});
          }
        }
      }, 500);
    };
    window.addEventListener('trigger-live-chat', handleTrigger as any);
    return () => window.removeEventListener('trigger-live-chat', handleTrigger as any);
  }, [requestLiveChat, fetchHistory]);

  const endSession = async () => {
    if (!confirm('Bạn có chắc chắn muốn kết thúc trò chuyện trực tiếp không?')) return;
    const token = localStorage.getItem('tq_token');
    setSyncError(null);
    try {
      const res = await fetch('/api/chat/end-session', {
        method: 'POST',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        setSyncError(data.error || `Không thể kết thúc phiên hỗ trợ (HTTP ${res.status}).`);
        return;
      }
      // Đồng bộ trạng thái ngay từ HTTP, không phụ thuộc event socket.
      statusRef.current = 'AI_MODE';
      setStatus('AI_MODE');
      if (token) {
        await fetchHistory(token, { notifyNew: false });
      }
    } catch {
      setSyncError('Lỗi kết nối khi kết thúc phiên hỗ trợ.');
    }
  };

  const sendMessage = async (e?: React.FormEvent, textOverride?: string) => {
    if (e) e.preventDefault();
    const userMessage = (textOverride || message).trim();
    if (!userMessage || isLoading) return;

    setMessage('');
    setSyncError(null);
    const optimisticMessages: Message[] = [...messages, { role: 'user', text: userMessage }];
    setMessages(optimisticMessages);
    setIsLoading(true);

    try {
      const token = localStorage.getItem('tq_token');
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          message: userMessage,
          history: messages.filter((m) => m.role !== 'model' || m.text !== 'Đang gõ...'),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSyncError(data.error || `Không thể gửi tin nhắn (HTTP ${res.status}).`);
        setMessages([...optimisticMessages, { role: 'model', text: 'Không thể gửi tin nhắn lúc này. Vui lòng thử lại.' }]);
        return;
      }

      if (data.reply !== null && data.reply !== undefined) {
        const replyText = data.reply || 'Có lỗi xảy ra.';
        setMessages([...optimisticMessages, { role: 'model', text: replyText }]);
      }

      // Đồng bộ bản ghi canonical (có id từ DB) để chống trùng lặp khi nhận event hoặc polling.
      if (token) {
        await fetchHistory(token, { notifyNew: false });
      }
    } catch {
      setSyncError('Đường truyền gửi tin bị gián đoạn.');
      setMessages([...optimisticMessages, { role: 'model', text: 'Rất xin lỗi, đường truyền bị lỗi. Vui lòng thử lại!' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const SUGGESTED_QUESTIONS = [
    'Có những khóa học nào?',
    'Xem lịch học ở đâu?',
    'Tìm tài liệu học tập',
    'Liên hệ học vụ',
  ];

  if (isHiddenRoute) {
    return null;
  }

  const transportMeta =
    transportState === 'socket'
      ? { dot: 'bg-emerald-500', label: 'Kết nối trực tiếp' }
      : transportState === 'http_fallback'
        ? { dot: 'bg-amber-500', label: 'Đồng bộ HTTP (không có WebSocket)' }
        : transportState === 'error'
          ? { dot: 'bg-rose-500', label: 'Lỗi đồng bộ kết nối' }
          : { dot: 'bg-slate-400', label: 'Đang kết nối...' };

  return (
    <>
      {/* Nút Hỗ trợ Học vụ */}
      <div className={`tq-chat-launcher fixed bottom-5 right-5 z-[110] items-end gap-3 pointer-events-none ${isOpen ? 'hidden' : 'flex'}`}>
        {/* Greeting Popup */}
        <div className={`hidden sm:block transition-all duration-500 origin-bottom-right pointer-events-auto ${showGreeting && !isOpen ? 'opacity-100 scale-100 translate-x-0' : 'opacity-0 scale-90 translate-x-4 !pointer-events-none'}`}>
          <div
            className="bg-white rounded-2xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.3)] p-3 pr-8 relative mb-1 w-[260px] cursor-pointer"
            onClick={() => { setIsOpen(true); setShowGreeting(false); }}
          >
            <button
              onClick={closeGreeting}
              className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 transition-colors z-10 w-6 h-6 flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
            <div className="flex gap-3 items-start">
              <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 shadow-sm border border-gray-100 bg-white">
                <img src="/tqbot_avatar.webp" alt="Bot Avatar" width={44} height={44} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 pt-0.5">
                <h4 className="font-bold text-[14px] text-gray-900 leading-none mb-1.5 font-sans">Trợ lý Học vụ · TQ Academy</h4>
                <p className="text-[13px] text-gray-600 leading-snug font-sans">Chào bạn! Cần tư vấn khóa học hoặc lịch học Live thì nhắn mình nhé.</p>
              </div>
            </div>

            <div className="absolute right-[-5px] bottom-[18px] w-3 h-3 bg-white rotate-45 z-[-1] shadow-[3px_-3px_3px_rgba(0,0,0,0.02)]"></div>
          </div>
        </div>

        <button
          onClick={() => { setIsOpen(!isOpen); setShowGreeting(false); }}
          aria-label="Hỗ trợ học vụ"
          title="Hỗ trợ học vụ TQ Academy"
          className="bg-[#086fb5] hover:bg-[#065a94] !text-white w-12 h-12 rounded-full flex items-center justify-center shadow-lg hover:scale-105 transition-all duration-200 shrink-0 pointer-events-auto border border-white/20"
        >
          <span className="material-symbols-outlined text-[24px]">
            {isOpen ? 'close' : 'chat'}
          </span>
        </button>
      </div>

      {/* Cửa sổ Chat */}
      {isOpen && (
        <div className="fixed top-0 left-0 w-full h-[100dvh] sm:top-auto sm:left-auto sm:bottom-20 sm:right-5 sm:w-96 sm:h-[500px] z-[110] bg-surface border border-outline-variant/30 sm:rounded-2xl shadow-2xl flex flex-col animate-in fade-in slide-in-from-bottom-5 duration-300 pointer-events-auto">
          {/* Header */}
          <div className="bg-surface-variant/80 backdrop-blur-md p-4 flex items-center gap-3 sm:rounded-t-2xl border-b border-outline-variant/30 shadow-sm z-10">
            <div className="w-9 h-9 rounded-xl shrink-0 bg-[#086fb5] !text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">support_agent</span>
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-on-surface font-bold text-sm sm:text-base truncate">Trợ lý Học vụ · TQ Academy</h3>
              <p className="text-[11px] text-on-surface-variant flex items-center gap-1.5 font-medium" data-chat-transport={transportState}>
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${transportMeta.dot}`}></span>
                <span className="truncate">{transportMeta.label}</span>
              </p>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Đóng khung chat"
              className="ml-auto p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant rounded-full transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Trạng thái phiên & lỗi đồng bộ */}
          {status === 'PENDING_LIVE_CHAT' && (
            <div className="px-4 py-2 bg-[#fff0e7] dark:bg-[#f05a28]/15 border-b border-[#f05a28]/25 text-[11px] font-medium text-[#c9471a] dark:text-[#ff9c78]" data-chat-status="PENDING_LIVE_CHAT">
              Đã gửi yêu cầu kết nối tư vấn viên. Đang chờ tiếp nhận...
            </div>
          )}
          {status === 'LIVE_CHAT' && (
            <div className="px-4 py-2 bg-[#eaf2ff] dark:bg-[#086fb5]/15 border-b border-[#086fb5]/25 flex items-center justify-between gap-2" data-chat-status="LIVE_CHAT">
              <span className="text-[11px] font-semibold text-[#086fb5] dark:text-[#8ec5ff]">
                Đang trò chuyện trực tiếp với tư vấn viên
              </span>
              <button
                type="button"
                onClick={endSession}
                className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-[11px] font-semibold hover:bg-rose-100 transition-colors shrink-0"
              >
                Kết thúc hỗ trợ
              </button>
            </div>
          )}
          {syncError && (
            <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-[11px] font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2" role="alert" data-auth-blocked={authBlocked ? 'true' : 'false'}>
              <span>{syncError}</span>
              {authBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    authBlockedRef.current = false;
                    setAuthBlocked(false);
                    setSessionEpoch((n) => n + 1);
                  }}
                  className="shrink-0 rounded-md border border-rose-400/60 px-2 py-0.5 text-[11px] font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
                >
                  Thử lại
                </button>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-4 overflow-y-auto custom-scrollbar flex flex-col gap-4 bg-surface/50 relative">
            {messages.map((msg, index) => {
              if (isLegacyPaymentMessage(msg.text)) return null;
              let parsedText = msg.role !== 'user' && mentionsLegacyPayments(msg.text)
                ? 'Bạn có thể hỏi mình về khóa học, lịch học hoặc tài liệu. Để được hỗ trợ đăng ký, hãy liên hệ bộ phận học vụ.'
                : msg.text;
              let redirectPath = null;
              const redirectMatch = parsedText.match(/\[REDIRECT:([^\]]+)\]/);
              if (redirectMatch) {
                redirectPath = redirectMatch[1];
                parsedText = parsedText.replace(redirectMatch[0], '').trim();
              }
              const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
              const parts = [];
              let lastIndex = 0;
              let match;

              while ((match = regex.exec(parsedText)) !== null) {
                if (match.index > lastIndex) {
                  parts.push(<span key={lastIndex}>{parsedText.substring(lastIndex, match.index)}</span>);
                }
                parts.push(
                  <Link
                    key={`link-${match.index}`}
                    href={match[2]}
                    onClick={() => setIsOpen(false)}
                    className="inline-flex items-center gap-1 mt-2 mb-1 px-3 py-1.5 bg-primary/20 hover:bg-primary/30 text-primary text-xs font-bold rounded-lg border border-primary/30 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">shopping_cart</span>
                    {match[1]}
                  </Link>
                );
                lastIndex = regex.lastIndex;
              }
              if (lastIndex < parsedText.length) {
                parts.push(<span key={lastIndex}>{parsedText.substring(lastIndex)}</span>);
              }

              return (
                <div
                  key={msg.id || `msg-${index}`}
                  className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    data-chat-bubble={msg.role}
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed shadow-sm break-words [word-break:break-word] ${
                      msg.role === 'user'
                        ? 'bg-[#086FB5] !text-white dark:bg-[#0A54C2] dark:!text-white rounded-br-sm border border-[#086FB5] dark:border-[#246BCE]'
                        : msg.role === 'technician'
                          ? 'bg-[#0E7A5F] !text-white dark:bg-[#134E41] dark:!text-[#ECFDF5] rounded-bl-sm border border-[#0E7A5F]/40'
                          : 'bg-[#F3F6FA] text-[#182033] dark:bg-[#1B2638] dark:text-slate-100 rounded-bl-sm border border-[#DCE6F2] dark:border-white/10'
                    }`}
                  >
                    {msg.role === 'technician' && (
                      <div className="text-[10px] font-bold text-white/90 dark:text-[#6EE7B7] mb-1">
                        Tư vấn viên{msg.technicianName ? ` ${msg.technicianName}` : ''}
                      </div>
                    )}
                    {parts.length > 0 ? parts : parsedText}
                    {redirectPath && (
                      <Link
                        href={redirectPath}
                        onClick={() => setIsOpen(false)}
                        className="mt-3 block w-full py-2 bg-[#086fb5] !text-white text-center text-xs font-bold rounded-xl hover:bg-[#065a94] transition-colors shadow-md"
                      >
                        Mở trang
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}

            {messages.length === 1 && messages[0].id === 'greeting' && !isLoading && (
              <div className="flex flex-col gap-2 mt-2 w-full pr-8">
                <p className="text-xs text-on-surface-variant font-medium ml-2">Gợi ý cho bạn:</p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((q, idx) => (
                    <button
                      key={idx}
                      onClick={() => sendMessage(undefined, q)}
                      className="px-3 py-1.5 bg-surface text-on-surface border border-outline-variant/50 rounded-xl text-xs hover:bg-primary/10 hover:border-primary/30 hover:text-primary transition-colors text-left"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading && status !== 'LIVE_CHAT' && (
              <div className="flex w-full justify-start">
                <div className="max-w-[80%] bg-surface-variant/40 text-on-surface-variant rounded-2xl rounded-bl-sm px-4 py-2.5 text-sm border border-outline-variant/20 flex items-center justify-center gap-2 shadow-sm">
                  <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-xs text-on-surface-variant">Đang xử lý...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <div className="p-3 bg-surface-variant/30 border-t border-outline-variant/20 sm:rounded-b-2xl flex flex-col gap-2 backdrop-blur-md">
            {status !== 'LIVE_CHAT' && (
              <div className="flex justify-center gap-4 border-b border-outline-variant/20 pb-2 mb-1">
                <button
                  type="button"
                  onClick={() => {
                    const newMessages: Message[] = [...messages, { role: 'model', text: 'Bạn cần hỗ trợ về khóa học, lịch học hay tài khoản? Hãy nhập nội dung bên dưới để bộ phận học vụ tiếp nhận.' }];
                    setMessages(newMessages);
                    setMessage('Gửi đơn hỗ trợ: ');
                    setTimeout(scrollToBottom, 100);
                  }}
                  className="text-[11px] text-on-surface-variant hover:text-primary transition-colors font-medium flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[14px]">edit_document</span> Gửi đơn hỗ trợ
                </button>
                <div className="w-[1px] h-4 bg-outline-variant/30"></div>
                <button
                  type="button"
                  disabled={status === 'PENDING_LIVE_CHAT'}
                  onClick={() => requestLiveChat()}
                  className="text-[11px] text-on-surface-variant hover:text-primary transition-colors font-medium flex items-center gap-1 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[14px]">support_agent</span>
                  {status === 'PENDING_LIVE_CHAT' ? 'Đang chờ tư vấn viên' : 'Gặp tư vấn viên'}
                </button>
              </div>
            )}
            <form onSubmit={sendMessage} className="flex gap-2">
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={status === 'LIVE_CHAT' ? 'Nhắn tin với tư vấn viên...' : 'Nhập câu hỏi của bạn...'}
                className="flex-1 min-w-0 bg-surface-variant/50 border border-outline-variant/30 rounded-xl px-4 py-2 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary/50 focus:bg-surface-variant transition-colors"
              />
              <button
                type="submit"
                disabled={!message.trim() || isLoading}
                className="btn-primary w-12 h-12 !p-0 rounded-xl flex items-center justify-center shrink-0 disabled:opacity-50"
              >
                <span className="material-symbols-outlined">send</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
