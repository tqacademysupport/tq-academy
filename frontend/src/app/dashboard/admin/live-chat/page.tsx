'use client';

import { isLegacyPaymentMessage } from '@/lib/legacyPayments';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRole } from '@/context/RoleContext';
import { io, Socket } from 'socket.io-client';

type TransportState = 'connecting' | 'socket' | 'http_fallback' | 'error';

function mergeMessagesById(prev: any[], incoming: any[]): any[] {
  const result = [...prev];
  const indexById = new Map<string, number>();
  result.forEach((msg, idx) => {
    if (msg?.id) indexById.set(msg.id, idx);
  });

  for (const msg of incoming) {
    if (msg?.id && indexById.has(msg.id)) {
      const idx = indexById.get(msg.id)!;
      result[idx] = { ...result[idx], ...msg };
    } else {
      if (msg?.id) indexById.set(msg.id, result.length);
      result.push(msg);
    }
  }
  return result;
}

function dedupeById(list: any[]): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const item of list) {
    if (item?.id) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
    }
    out.push(item);
  }
  return out;
}

export default function LiveChatAdmin() {
  const { user, role } = useRole();
  const isAdmin = Boolean(user?.id && role === 'ADMIN');

  const [sessions, setSessions] = useState<any[]>([]);
  const [activeSession, setActiveSession] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [transportState, setTransportState] = useState<TransportState>('connecting');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [authBlocked, setAuthBlocked] = useState(false);
  const [sessionEpoch, setSessionEpoch] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<any>(null);
  const mountedRef = useRef(true);
  const activeSessionIdRef = useRef<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const socketConnectedRef = useRef(false);
  const authBlockedRef = useRef(false);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failureCountRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activeSessionIdRef.current = activeSession?.id ?? null;
  }, [activeSession?.id]);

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

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (messagesContainerRef.current) {
        messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 100);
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
      setSessions([]);
      setActiveSession(null);
      activeSessionIdRef.current = null;
      setMessages([]);
    },
    [clearPollTimer, abortInFlight]
  );

  const buildAuthHeaders = useCallback((): Record<string, string> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const fetchSessions = useCallback(
    async (signal?: AbortSignal): Promise<boolean> => {
      if (!isAdmin || authBlockedRef.current || !mountedRef.current) return false;
      const res = await fetch('/api/admin/chat-sessions', {
        credentials: 'include',
        cache: 'no-store',
        headers: buildAuthHeaders(),
        signal,
      });

      if (!mountedRef.current || authBlockedRef.current) return false;

      if (res.status === 401 || res.status === 403) {
        blockAuth(`Không có quyền truy cập Live Chat quản trị hoặc phiên đã hết hạn (HTTP ${res.status}).`);
        return false;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!mountedRef.current || authBlockedRef.current) return false;

      if (Array.isArray(data)) {
        setSessions(data);
        const currentId = activeSessionIdRef.current;
        if (currentId) {
          const matched = data.find((s: any) => s.id === currentId);
          if (matched) {
            setActiveSession((prev: any) => (prev && prev.id === currentId ? { ...prev, ...matched } : prev));
          }
        }
      }
      return true;
    },
    [isAdmin, buildAuthHeaders, blockAuth]
  );

  const fetchMessages = useCallback(
    async (id: string, signal?: AbortSignal): Promise<boolean> => {
      if (!isAdmin || authBlockedRef.current || !id || !mountedRef.current) return false;
      const res = await fetch(`/api/admin/chat-sessions/${encodeURIComponent(id)}/messages`, {
        credentials: 'include',
        cache: 'no-store',
        headers: buildAuthHeaders(),
        signal,
      });

      if (!mountedRef.current || authBlockedRef.current) return false;

      if (res.status === 401 || res.status === 403) {
        blockAuth(`Không có quyền đọc tin nhắn hỗ trợ (HTTP ${res.status}).`);
        return false;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!mountedRef.current || authBlockedRef.current || activeSessionIdRef.current !== id) return false;

      if (Array.isArray(data)) {
        const canonical = dedupeById(data);
        setMessages((prev) => {
          const prevLast = prev[prev.length - 1]?.id;
          const nextLast = canonical[canonical.length - 1]?.id;
          if (prevLast !== nextLast || prev.length !== canonical.length) {
            scrollToBottom();
          }
          return canonical;
        });
      }
      return true;
    },
    [isAdmin, buildAuthHeaders, blockAuth, scrollToBottom]
  );

  const syncCanonical = useCallback(async (): Promise<boolean> => {
    if (!isAdmin || authBlockedRef.current || inFlightRef.current || !mountedRef.current) return false;

    inFlightRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const okSessions = await fetchSessions(controller.signal);
      if (!okSessions || !mountedRef.current || authBlockedRef.current) return false;

      const currentId = activeSessionIdRef.current;
      if (currentId) {
        const okMessages = await fetchMessages(currentId, controller.signal);
        if (!okMessages || !mountedRef.current || authBlockedRef.current) return false;
      }

      failureCountRef.current = 0;
      setSyncError(null);
      if (!socketConnectedRef.current) {
        setTransportState('http_fallback');
      }
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError' || !mountedRef.current || authBlockedRef.current) {
        return false;
      }
      failureCountRef.current += 1;
      setSyncError(`Lỗi đồng bộ dữ liệu Live Chat qua HTTP (${err?.message || 'mất kết nối'}). Đang thử lại...`);
      if (!socketConnectedRef.current) {
        setTransportState('error');
      }
      return false;
    } finally {
      inFlightRef.current = false;
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [isAdmin, fetchSessions, fetchMessages]);

  // Theo dõi thay đổi token giữa các tab/lần đăng nhập lại để dọn dẹp hoặc khôi phục chủ động.
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'tq_token') return;
      if (!ev.newValue) {
        blockAuth('Phiên đăng nhập đã kết thúc.');
      } else if (ev.newValue !== ev.oldValue) {
        authBlockedRef.current = false;
        setAuthBlocked(false);
        setSessionEpoch((n) => n + 1);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [blockAuth]);

  // Socket lifecycle chỉ chạy lại khi tài khoản/quyền ADMIN hoặc phiên khôi phục chủ động (sessionEpoch) thay đổi; KHÔNG phụ thuộc authBlocked.
  useEffect(() => {
    if (!isAdmin) {
      clearPollTimer();
      abortInFlight();
      socketConnectedRef.current = false;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      authBlockedRef.current = false;
      setAuthBlocked(false);
      setSyncError(null);
      setSessions([]);
      setActiveSession(null);
      activeSessionIdRef.current = null;
      setMessages([]);
      return;
    }

    authBlockedRef.current = false;
    setAuthBlocked(false);
    setSyncError(null);
    setTransportState('connecting');
    failureCountRef.current = 0;

    void syncCanonical();

    const token = localStorage.getItem('tq_token');
    if (!token) {
      socketConnectedRef.current = false;
      setTransportState('http_fallback');
      return () => {
        clearPollTimer();
        abortInFlight();
      };
    }

    const newSocket = io(process.env.NEXT_PUBLIC_API_URL || '', {
      auth: { token },
      transports: ['websocket', 'polling'],
      path: '/socket.io',
      reconnectionAttempts: 3,
    });
    socketRef.current = newSocket;

    newSocket.on('connect', () => {
      if (!mountedRef.current || authBlockedRef.current) {
        newSocket.disconnect();
        return;
      }
      socketConnectedRef.current = true;
      setTransportState('socket');
      setSyncError(null);
      clearPollTimer();
      newSocket.emit('join', 'admin_room');
      void syncCanonical();
    });

    newSocket.on('connect_error', () => {
      if (!mountedRef.current || authBlockedRef.current) return;
      socketConnectedRef.current = false;
      setTransportState((prev) => (prev === 'error' ? 'error' : 'http_fallback'));
    });

    newSocket.on('disconnect', () => {
      if (!mountedRef.current || authBlockedRef.current) return;
      socketConnectedRef.current = false;
      setTransportState((prev) => (prev === 'error' ? 'error' : 'http_fallback'));
    });

    newSocket.on('chat_session_updated', (updatedSession) => {
      if (authBlockedRef.current) return;
      setSessions((prev) => {
        const exists = prev.find((s) => s.id === updatedSession.id);
        if (exists) {
          return prev.map((s) => (s.id === updatedSession.id ? { ...s, ...updatedSession } : s));
        }
        return [updatedSession, ...prev];
      });
      if (updatedSession.status === 'PENDING_LIVE_CHAT' || updatedSession.status === 'LIVE_CHAT') {
        playNotificationSound();
      }
      if (activeSessionIdRef.current === updatedSession.id) {
        setActiveSession((prev: any) => (prev ? { ...prev, ...updatedSession } : updatedSession));
      }
    });

    newSocket.on('new_chat_message', (msg) => {
      if (authBlockedRef.current) return;
      if (activeSessionIdRef.current === msg.sessionId) {
        setMessages((prev) => mergeMessagesById(prev, [msg]));
        scrollToBottom();
      }
      playNotificationSound();
      setSessions((prev) =>
        prev.map((s) => (s.id === msg.sessionId ? { ...s, updatedAt: new Date().toISOString() } : s))
      );
    });

    newSocket.on('new_admin_message', (msg) => {
      if (authBlockedRef.current) return;
      if (activeSessionIdRef.current === msg.sessionId) {
        setMessages((prev) => mergeMessagesById(prev, [msg]));
        scrollToBottom();
      }
    });

    newSocket.on('message_updated', (updatedMsg) => {
      if (authBlockedRef.current) return;
      setMessages((prev) =>
        prev.map((m) => (m.id === updatedMsg.id ? { ...m, content: updatedMsg.content } : m))
      );
    });

    return () => {
      socketConnectedRef.current = false;
      newSocket.disconnect();
      if (socketRef.current === newSocket) {
        socketRef.current = null;
      }
      clearPollTimer();
      abortInFlight();
    };
  }, [isAdmin, user?.id, sessionEpoch, syncCanonical, clearPollTimer, abortInFlight, playNotificationSound, scrollToBottom]);

  // Nạp tin nhắn ngay khi chọn phiên.
  useEffect(() => {
    if (!isAdmin || authBlockedRef.current || !activeSession?.id) return;
    const controller = new AbortController();
    void fetchMessages(activeSession.id, controller.signal).catch((err: any) => {
      if (err?.name !== 'AbortError' && mountedRef.current && !authBlockedRef.current) {
        setSyncError(`Không thể tải lịch sử tin nhắn (${err?.message || 'lỗi mạng'}).`);
      }
    });
    return () => controller.abort();
  }, [isAdmin, activeSession?.id, fetchMessages]);

  const hasActiveOrPendingSession = sessions.some(
    (s) => s.status === 'LIVE_CHAT' || s.status === 'PENDING_LIVE_CHAT'
  );

  // HTTP canonical fallback polling chỉ khi trang admin đang mount & visible, chưa bị chặn auth và socket chưa kết nối.
  const shouldFallbackPoll = isAdmin && !authBlocked && transportState !== 'socket';

  useEffect(() => {
    if (!shouldFallbackPoll || authBlockedRef.current) {
      clearPollTimer();
      return;
    }

    let cancelled = false;

    const getDelayMs = () => {
      const baseMs = hasActiveOrPendingSession || Boolean(activeSessionIdRef.current) ? 2500 : 5000;
      return Math.min(30000, baseMs * Math.pow(2, Math.min(failureCountRef.current, 4)));
    };

    const scheduleNext = () => {
      if (cancelled || !mountedRef.current || socketConnectedRef.current || authBlockedRef.current) return;
      clearPollTimer();
      pollTimerRef.current = setTimeout(async () => {
        if (cancelled || !mountedRef.current || socketConnectedRef.current || authBlockedRef.current) return;
        if (document.visibilityState !== 'visible') return;
        await syncCanonical();
        if (!authBlockedRef.current) {
          scheduleNext();
        }
      }, getDelayMs());
    };

    const refetchNow = () => {
      if (cancelled || !mountedRef.current || authBlockedRef.current || document.visibilityState !== 'visible') return;
      clearPollTimer();
      void syncCanonical().finally(() => {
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
  }, [shouldFallbackPoll, hasActiveOrPendingSession, activeSession?.id, syncCanonical, clearPollTimer, abortInFlight]);

  const joinSession = async (id: string) => {
    setSyncError(null);
    try {
      const res = await fetch(`/api/admin/chat-sessions/${encodeURIComponent(id)}/join`, {
        credentials: 'include',
        method: 'POST',
        headers: buildAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSyncError(data.error || `Không thể tham gia phiên hỗ trợ (HTTP ${res.status}).`);
        return;
      }
      setActiveSession(data.session);
      activeSessionIdRef.current = data.session?.id ?? id;
      await syncCanonical();
    } catch {
      setSyncError('Lỗi kết nối khi tham gia phiên hỗ trợ.');
    }
  };

  const endSession = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn kết thúc hỗ trợ trực tiếp và trả khách về cho AI?')) return;
    setSyncError(null);
    try {
      const res = await fetch(`/api/admin/chat-sessions/${encodeURIComponent(id)}/end`, {
        credentials: 'include',
        method: 'POST',
        headers: buildAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSyncError(data.error || `Không thể kết thúc phiên (HTTP ${res.status}).`);
        return;
      }
      if (activeSessionIdRef.current === id) {
        setActiveSession(null);
        activeSessionIdRef.current = null;
        setMessages([]);
        setIsSidebarOpen(true);
      }
      await syncCanonical();
    } catch {
      setSyncError('Lỗi kết nối máy chủ khi kết thúc phiên.');
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = input.trim();
    if (!content || !activeSession) return;

    setSyncError(null);
    try {
      const res = await fetch(`/api/admin/chat-sessions/${encodeURIComponent(activeSession.id)}/message`, {
        credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildAuthHeaders(),
        },
        body: JSON.stringify({ content }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setSyncError(data?.error || `Không thể gửi tin nhắn hỗ trợ (HTTP ${res.status}).`);
        return;
      }

      setInput('');
      if (data && data.id) {
        setMessages((prev) => mergeMessagesById(prev, [data]));
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSession.id ? { ...s, updatedAt: data.createdAt || new Date().toISOString() } : s
          )
        );
        scrollToBottom();
      } else {
        await fetchMessages(activeSession.id);
      }
    } catch {
      setSyncError('Lỗi kết nối khi gửi tin nhắn hỗ trợ.');
    }
  };

  const handleSelectSession = (s: any) => {
    setActiveSession(s);
    setIsSidebarOpen(false);
  };

  if (user && !isAdmin) {
    return (
      <div className="tq-card p-6 text-center space-y-2">
        <h2 className="text-base font-bold text-on-surface">Không có quyền truy cập</h2>
        <p className="text-sm text-on-surface-variant">
          Chức năng Live Chat &amp; Hỗ trợ quản trị chỉ dành cho tài khoản Quản trị viên (ADMIN).
        </p>
      </div>
    );
  }

  const transportMeta =
    transportState === 'socket'
      ? { dot: 'bg-emerald-500', text: 'Realtime WebSocket', cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25' }
      : transportState === 'http_fallback'
        ? { dot: 'bg-amber-500', text: 'Đồng bộ HTTP (WS không khả dụng)', cls: 'text-amber-800 dark:text-amber-300 bg-amber-500/10 border-amber-500/25' }
        : transportState === 'error'
          ? { dot: 'bg-rose-500', text: 'Lỗi đồng bộ HTTP', cls: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25' }
          : { dot: 'bg-slate-400', text: 'Đang kết nối...', cls: 'text-on-surface-variant bg-surface-container border-outline-variant' };

  return (
    <div className="tq-card flex h-[calc(100vh-116px)] overflow-hidden relative">
      {/* Sidebar */}
      <div className={`${isSidebarOpen ? 'flex' : 'hidden'} md:flex w-full md:w-[320px] shrink-0 border-r border-outline-variant flex-col bg-surface absolute md:relative inset-0 z-20`}>
        <div className="px-4 py-3.5 border-b border-outline-variant bg-surface shrink-0 space-y-2">
          <div>
            <h2 className="font-bold text-sm text-on-surface">Live Chat &amp; Hỗ trợ</h2>
            <p className="text-xs text-on-surface-variant mt-0.5">Danh sách phiên trò chuyện học vụ</p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium ${transportMeta.cls}`}
            data-livechat-transport={transportState}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${transportMeta.dot}`}></span>
            <span>{transportMeta.text}</span>
          </div>
          {syncError && (
            <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300 space-y-1.5" role="alert" data-auth-blocked={authBlocked ? 'true' : 'false'}>
              <div>{syncError}</div>
              {authBlocked && (
                <button
                  type="button"
                  onClick={() => {
                    authBlockedRef.current = false;
                    setAuthBlocked(false);
                    setSessionEpoch((n) => n + 1);
                  }}
                  className="inline-flex items-center rounded-md border border-rose-400/60 px-2 py-0.5 text-[11px] font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40 transition-colors"
                >
                  Thử kết nối lại
                </button>
              )}
            </div>
          )}
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-outline-variant/60">
          {sessions.map((s) => (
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
                    ? 'bg-[#eaf2ff] dark:bg-[#086fb5]/20 text-[#086fb5] dark:text-[#8ec5ff]'
                    : s.status === 'PENDING_LIVE_CHAT'
                      ? 'bg-[#fff0e7] dark:bg-[#f05a28]/20 text-[#c9471a] dark:text-[#ff9c78]'
                      : 'bg-surface-container text-on-surface-variant'
                }`}>
                  {s.status === 'LIVE_CHAT'
                    ? 'ĐANG CHAT'
                    : s.status === 'PENDING_LIVE_CHAT'
                      ? 'CHỜ HỖ TRỢ'
                      : 'TRỢ LÝ AI'}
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
                {messages.filter((m) => !isLegacyPaymentMessage(m.content)).map((m, i) => (
                  <div key={m.id || `msg-${i}`} className={`flex ${m.senderRole === 'USER' ? 'justify-start' : 'justify-end'}`}>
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
                    onChange={(e) => setInput(e.target.value)}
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
