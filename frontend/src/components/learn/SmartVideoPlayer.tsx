'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import {
  formatPosition,
  getVideoEmbed,
  learnFetch,
  mergeIntervals,
  type LessonProgress,
  type LessonSubtitle,
  type LessonVideoChapter,
  type WatchedInterval,
} from './learnShared'

export interface SmartVideoPlayerHandle {
  seekTo(sec: number): void
  getCurrentTime(): number
  togglePlay(): void
}

interface Props {
  lessonId: string
  title: string
  videoUrl: string | null
  initialPositionSec?: number
  initialPlaybackRate?: number
  chapters?: LessonVideoChapter[]
  subtitles?: LessonSubtitle[]
  onProgressSaved?: (lessonId: string, progress: Partial<LessonProgress>) => void
}

type SyncState = 'idle' | 'saving' | 'saved' | 'offline' | 'error'

const RATES = [0.75, 1, 1.25, 1.5, 2]
const HEARTBEAT_MS = 10_000
const JUMP_THRESHOLD_SEC = 3
const pendingKey = (lessonId: string) => `tq_learn_pending_${lessonId}`

interface StoredPending {
  intervals: WatchedInterval[]
  lastPositionSec: number
  durationSec: number
  playbackRate: number
}

const ctrlBtn =
  'inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-white/90 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-white/15 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40'

const SmartVideoPlayer = forwardRef<SmartVideoPlayerHandle, Props>(function SmartVideoPlayer(
  { lessonId, title, videoUrl, initialPositionSec = 0, initialPlaybackRate = 1, chapters = [], subtitles = [], onProgressSaved },
  ref,
) {
  const embed = useMemo(() => getVideoEmbed(videoUrl), [videoUrl])
  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const segStartRef = useRef<number | null>(null)
  const lastTimeRef = useRef(0)
  const durationRef = useRef(0)
  const rateRef = useRef(initialPlaybackRate || 1)
  const pendingRef = useRef<WatchedInterval[]>([])
  const onSavedRef = useRef(onProgressSaved)
  onSavedRef.current = onProgressSaved

  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState(0)
  const [scrub, setScrub] = useState<number | null>(null)
  const [rate, setRateState] = useState(initialPlaybackRate || 1)
  const [muted, setMuted] = useState(false)
  const [volume, setVolume] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [ccOn, setCcOn] = useState(false)
  const [subIdx, setSubIdx] = useState(() => Math.max(0, subtitles.findIndex((s) => s.isDefault)))
  const [sync, setSync] = useState<SyncState>('idle')
  const [online, setOnline] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)
  const [resumeFrom, setResumeFrom] = useState<number | null>(null)
  const [hoverChapter, setHoverChapter] = useState<LessonVideoChapter | null>(null)
  const [rateOpen, setRateOpen] = useState(false)

  const sortedChapters = [...chapters].sort((a, b) => a.timeSec - b.timeSec)

  const persistPending = useCallback(() => {
    try {
      const list = mergeIntervals(pendingRef.current)
      setPendingCount(list.length)
      if (!list.length) {
        localStorage.removeItem(pendingKey(lessonId))
        return
      }
      const payload: StoredPending = {
        intervals: list,
        lastPositionSec: Math.floor(lastTimeRef.current),
        durationSec: Math.round(durationRef.current),
        playbackRate: rateRef.current,
      }
      localStorage.setItem(pendingKey(lessonId), JSON.stringify(payload))
    } catch {
      /* localStorage có thể bị chặn */
    }
  }, [lessonId])

  const closeSegment = useCallback((endAt: number) => {
    const start = segStartRef.current
    segStartRef.current = null
    if (start != null && endAt - start > 0.3) pendingRef.current.push([start, endAt])
  }, [])

  /** Chốt đoạn đang xem nhưng vẫn tiếp tục ghi nhận đoạn mới. */
  const snapshot = useCallback(() => {
    const v = videoRef.current
    const stillPlaying = !!v && !v.paused && !v.seeking
    closeSegment(lastTimeRef.current)
    if (stillPlaying) segStartRef.current = lastTimeRef.current
  }, [closeSegment])

  const flush = useCallback(
    async (opts: { keepalive?: boolean; force?: boolean } = {}) => {
      if (!lessonId || !embed || embed.type !== 'video') return
      const intervals = mergeIntervals(pendingRef.current)
      if (!intervals.length && !opts.force) return
      const taken = intervals
      pendingRef.current = []
      const body = {
        lastPositionSec: Math.floor(lastTimeRef.current),
        ...(taken.length ? { watchedIntervals: taken } : {}),
        ...(durationRef.current > 0 ? { durationSec: Math.round(durationRef.current) } : {}),
        playbackRate: rateRef.current,
        deviceLabel: typeof navigator !== 'undefined' ? navigator.platform || 'web' : 'web',
      }
      const requeue = () => {
        pendingRef.current = mergeIntervals([...taken, ...pendingRef.current])
        persistPending()
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        requeue()
        setSync('offline')
        return
      }
      setSync('saving')
      try {
        const res = await learnFetch(`/api/learn/lessons/${encodeURIComponent(lessonId)}/progress`, {
          method: 'PUT',
          body: JSON.stringify(body),
          keepalive: opts.keepalive,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json().catch(() => ({}))
        persistPending()
        setSync('saved')
        if (json?.progress) onSavedRef.current?.(lessonId, json.progress)
      } catch {
        requeue()
        setSync(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error')
      }
    },
    [embed, lessonId, persistPending],
  )

  const syncNow = useCallback(() => {
    snapshot()
    void flush({ force: true })
  }, [flush, snapshot])

  // Nạp hàng đợi còn tồn từ lần trước (mất mạng / đóng tab) và gửi bù.
  useEffect(() => {
    if (!embed || embed.type !== 'video') return
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine)
    try {
      const raw = localStorage.getItem(pendingKey(lessonId))
      if (raw) {
        const stored = JSON.parse(raw) as StoredPending
        if (Array.isArray(stored.intervals)) {
          pendingRef.current = mergeIntervals([...stored.intervals, ...pendingRef.current])
          setPendingCount(pendingRef.current.length)
          if (navigator.onLine) void flush({ force: true })
        }
      }
    } catch {
      /* bỏ qua dữ liệu hỏng */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId])

  // Heartbeat 10s + online/offline + rời trang.
  useEffect(() => {
    if (!embed || embed.type !== 'video') return
    const timer = window.setInterval(() => {
      const v = videoRef.current
      if (v && !v.paused && !v.seeking) {
        snapshot()
        void flush({ force: true })
      }
    }, HEARTBEAT_MS)
    const goOffline = () => {
      setOnline(false)
      setSync('offline')
      snapshot()
      persistPending()
    }
    const goOnline = () => {
      setOnline(true)
      void flush({ force: true })
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        snapshot()
        void flush({ keepalive: true, force: true })
      }
    }
    const onPageHide = () => {
      snapshot()
      void flush({ keepalive: true, force: true })
    }
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      // Đổi bài / rời trang: chốt đoạn cuối rồi gửi.
      closeSegment(lastTimeRef.current)
      void flush({ keepalive: true, force: true })
    }
  }, [embed, flush, snapshot, closeSegment, persistPending])

  useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === containerRef.current)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  // Phụ đề thật: bật/tắt đúng track.
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    for (let i = 0; i < v.textTracks.length; i += 1) {
      v.textTracks[i].mode = ccOn && i === subIdx ? 'showing' : 'disabled'
    }
  }, [ccOn, subIdx, lessonId, subtitles.length])

  const seekTo = useCallback((sec: number) => {
    const v = videoRef.current
    if (!v) return
    const max = Number.isFinite(v.duration) ? v.duration : sec
    v.currentTime = Math.min(Math.max(0, sec), max)
    setCurrent(v.currentTime)
  }, [])

  const togglePlay = useCallback(() => {
    const v = videoRef.current
    if (!v) return
    if (v.paused) void v.play().catch(() => undefined)
    else v.pause()
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      seekTo: (sec: number) => {
        seekTo(sec)
        const v = videoRef.current
        if (v && v.paused) void v.play().catch(() => undefined)
      },
      getCurrentTime: () => videoRef.current?.currentTime ?? lastTimeRef.current ?? 0,
      togglePlay,
    }),
    [seekTo, togglePlay],
  )

  const changeRate = (r: number) => {
    const v = videoRef.current
    if (v) v.playbackRate = r
    rateRef.current = r
    setRateState(r)
    setRateOpen(false)
    snapshot()
    void flush({ force: true })
  }

  const toggleFullscreen = () => {
    const el = containerRef.current
    if (!el) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    else void el.requestFullscreen?.().catch(() => undefined)
  }

  /* ---------------- Trình phát nhúng / liên kết ngoài ---------------- */
  if (!embed) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--lms-border-strong)] bg-[var(--lms-surface-subtle)] p-8 text-center text-sm text-[var(--lms-ink-muted)]">
        Bài học này chưa có video. Hãy xem nội dung và tài liệu ở các thẻ bên dưới.
      </div>
    )
  }

  if (embed.type !== 'video') {
    return (
      <div className="min-w-0 space-y-2">
        <div className="aspect-video overflow-hidden rounded-2xl bg-black">
          {embed.type === 'iframe' ? (
            <iframe
              src={embed.src}
              title={title}
              className="h-full w-full"
              allow="autoplay; fullscreen"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <span className="material-symbols-outlined text-4xl text-slate-300">smart_display</span>
              <a
                href={embed.src}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold !text-white"
              >
                Mở video bài học
              </a>
            </div>
          )}
        </div>
        <p className="flex items-start gap-2 rounded-xl border border-[var(--lms-border)] bg-[var(--lms-surface-subtle)] px-3 py-2 text-xs text-[var(--lms-ink-muted)]">
          <span className="material-symbols-outlined text-[16px] shrink-0">info</span>
          <span>
            Trình phát nhúng không cung cấp dữ liệu theo dõi từng giây nên hệ thống không tự ghi nhận thời lượng đã xem
            hay tự hoàn thành bài. Sau khi học xong, hãy bấm “Đánh dấu hoàn thành”.
          </span>
        </p>
      </div>
    )
  }

  /* ---------------- Native <video> ---------------- */
  const shown = scrub ?? current
  const pct = duration > 0 ? Math.min(100, (shown / duration) * 100) : 0
  const showOfflineBanner = !online || (sync === 'error' && pendingCount > 0)

  const syncLabel =
    sync === 'saving' ? 'Đang lưu...' : sync === 'saved' ? 'Đã lưu tiến độ' : sync === 'offline' ? 'Lưu tạm' : sync === 'error' ? 'Chưa lưu được' : ''

  return (
    <div className="min-w-0 space-y-2">
      {showOfflineBanner && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <span className="flex min-w-0 items-start gap-2">
            <span className="material-symbols-outlined text-[16px] shrink-0">wifi_off</span>
            <span className="min-w-0">
              Mất kết nối mạng — tiến độ đang lưu tạm và sẽ tự đồng bộ khi có mạng
            </span>
          </span>
          <button
            type="button"
            onClick={syncNow}
            disabled={!online}
            className="shrink-0 rounded-lg border border-amber-400 bg-white/70 px-3 py-1 text-xs font-bold text-amber-900 hover:bg-white disabled:opacity-50 dark:bg-transparent dark:text-amber-200"
          >
            Đồng bộ ngay
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className={`flex min-w-0 flex-col overflow-hidden bg-black ${fullscreen ? 'h-screen w-screen' : 'rounded-2xl shadow-sm'}`}
      >
        <div className={`relative bg-black ${fullscreen ? 'min-h-0 flex-1' : 'aspect-video'}`}>
          <video
            key={lessonId}
            ref={videoRef}
            src={embed.src}
            playsInline
            preload="metadata"
            aria-label={title}
            className="h-full w-full cursor-pointer bg-black object-contain"
            onClick={togglePlay}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget
              durationRef.current = v.duration || 0
              setDuration(v.duration || 0)
              v.playbackRate = rateRef.current
              v.volume = volume
              if (initialPositionSec > 0 && (!v.duration || initialPositionSec < v.duration - 2)) {
                v.currentTime = initialPositionSec
                lastTimeRef.current = initialPositionSec
                setCurrent(initialPositionSec)
                setResumeFrom(initialPositionSec)
              }
              for (let i = 0; i < v.textTracks.length; i += 1) {
                v.textTracks[i].mode = ccOn && i === subIdx ? 'showing' : 'disabled'
              }
            }}
            onDurationChange={(e) => {
              durationRef.current = e.currentTarget.duration || 0
              setDuration(e.currentTarget.duration || 0)
            }}
            onPlay={(e) => {
              setPlaying(true)
              lastTimeRef.current = e.currentTarget.currentTime
              segStartRef.current = e.currentTarget.currentTime
              setResumeFrom(null)
            }}
            onPlaying={(e) => {
              if (segStartRef.current == null) {
                segStartRef.current = e.currentTarget.currentTime
                lastTimeRef.current = e.currentTarget.currentTime
              }
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget
              const cur = v.currentTime
              setCurrent(cur)
              if (v.paused || v.seeking) return
              if (segStartRef.current == null) segStartRef.current = cur
              else if (Math.abs(cur - lastTimeRef.current) > JUMP_THRESHOLD_SEC) {
                // Nhảy thời gian không phải xem thật: không tính đoạn tua.
                closeSegment(lastTimeRef.current)
                segStartRef.current = cur
              }
              lastTimeRef.current = cur
            }}
            onSeeking={() => {
              closeSegment(lastTimeRef.current)
            }}
            onSeeked={(e) => {
              const v = e.currentTarget
              lastTimeRef.current = v.currentTime
              setCurrent(v.currentTime)
              if (!v.paused) segStartRef.current = v.currentTime
            }}
            onPause={(e) => {
              setPlaying(false)
              if (!e.currentTarget.seeking) {
                closeSegment(lastTimeRef.current)
                void flush({ force: true })
              }
            }}
            onEnded={(e) => {
              setPlaying(false)
              lastTimeRef.current = e.currentTarget.currentTime
              closeSegment(e.currentTarget.currentTime)
              void flush({ force: true })
            }}
            onVolumeChange={(e) => {
              setMuted(e.currentTarget.muted)
              setVolume(e.currentTarget.volume)
            }}
          >
            {subtitles.map((s, i) => (
              <track key={`${s.lang}-${i}`} kind="subtitles" src={s.src} srcLang={s.lang} label={s.label} default={false} />
            ))}
          </video>

          {!playing && (
            <button
              type="button"
              onClick={togglePlay}
              aria-label="Phát video"
              className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#0A54C2] text-white shadow-lg transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] hover:scale-105 active:scale-95"
            >
              <span className="material-symbols-outlined text-[36px]">play_arrow</span>
            </button>
          )}

          {resumeFrom != null && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
              <span className="material-symbols-outlined text-[14px]">history</span>
              Tiếp tục từ {formatPosition(resumeFrom)}
            </span>
          )}
        </div>

        {/* Thanh điều khiển */}
        <div className="space-y-1 bg-[#0b1220] px-3 pb-2 pt-3 text-white">
          <div className="relative h-5">
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#4f9bff]" style={{ width: `${pct}%` }} />
            </div>
            <div
              className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow ring-2 ring-[#0A54C2]"
              style={{ left: `${pct}%` }}
            />
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(shown, duration || 0)}
              aria-label="Tiến độ video"
              aria-valuetext={`${formatPosition(shown)} trên ${formatPosition(duration)}`}
              disabled={!duration}
              onChange={(e) => setScrub(Number(e.target.value))}
              onPointerUp={(e) => {
                const val = Number((e.target as HTMLInputElement).value)
                setScrub(null)
                seekTo(val)
              }}
              onKeyUp={(e) => {
                if (scrub != null && (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End')) {
                  seekTo(scrub)
                  setScrub(null)
                }
              }}
              onBlur={() => {
                if (scrub != null) {
                  seekTo(scrub)
                  setScrub(null)
                }
              }}
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            />
            {duration > 0 &&
              sortedChapters.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={`${formatPosition(c.timeSec)} · ${c.title}`}
                  aria-label={`Mốc ${formatPosition(c.timeSec)}: ${c.title}`}
                  onMouseEnter={() => setHoverChapter(c)}
                  onMouseLeave={() => setHoverChapter(null)}
                  onFocus={() => setHoverChapter(c)}
                  onBlur={() => setHoverChapter(null)}
                  onClick={() => seekTo(c.timeSec)}
                  className="absolute top-1/2 z-20 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0b1220] bg-[#2fd1a5] transition-transform hover:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  style={{ left: `${Math.min(100, (c.timeSec / duration) * 100)}%` }}
                />
              ))}
            {hoverChapter && duration > 0 && (
              <div
                className="pointer-events-none absolute bottom-full z-30 mb-1 max-w-[220px] -translate-x-1/2 truncate rounded-md bg-black/90 px-2 py-1 text-[11px] font-semibold"
                style={{ left: `${Math.min(88, Math.max(12, (hoverChapter.timeSec / duration) * 100))}%` }}
              >
                {formatPosition(hoverChapter.timeSec)} · {hoverChapter.title}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
            <button type="button" className={ctrlBtn} onClick={() => seekTo((videoRef.current?.currentTime || 0) - 10)} aria-label="Tua lùi 10 giây">
              <span className="material-symbols-outlined text-[20px]">replay_10</span>
            </button>
            <button type="button" className={ctrlBtn} onClick={togglePlay} aria-label={playing ? 'Tạm dừng' : 'Phát'}>
              <span className="material-symbols-outlined text-[24px]">{playing ? 'pause' : 'play_arrow'}</span>
            </button>
            <button type="button" className={ctrlBtn} onClick={() => seekTo((videoRef.current?.currentTime || 0) + 10)} aria-label="Tua tới 10 giây">
              <span className="material-symbols-outlined text-[20px]">forward_10</span>
            </button>
            <span className="px-1 text-xs font-semibold tabular-nums text-white/90">
              {formatPosition(shown)} / {formatPosition(duration)}
            </span>

            <span className="ml-auto" />

            {syncLabel && (
              <span
                aria-live="polite"
                className={`hidden px-1 text-[11px] font-semibold sm:inline ${sync === 'saved' ? 'text-[#2fd1a5]' : sync === 'saving' ? 'text-white/70' : 'text-amber-300'}`}
              >
                {syncLabel}
              </span>
            )}

            <div className="relative">
              <button
                type="button"
                className={ctrlBtn}
                aria-haspopup="listbox"
                aria-expanded={rateOpen}
                aria-label={`Tốc độ phát ${rate}x`}
                onClick={() => setRateOpen((o) => !o)}
              >
                {rate}x
              </button>
              {rateOpen && (
                <ul
                  role="listbox"
                  aria-label="Tốc độ phát"
                  className="absolute bottom-full right-0 z-30 mb-1 w-20 overflow-hidden rounded-lg border border-white/15 bg-[#111a2c] py-1 shadow-lg"
                >
                  {RATES.map((r) => (
                    <li key={r} role="option" aria-selected={r === rate}>
                      <button
                        type="button"
                        onClick={() => changeRate(r)}
                        className={`block w-full px-3 py-1.5 text-left text-xs font-semibold hover:bg-white/10 ${r === rate ? 'text-[#4f9bff]' : 'text-white/90'}`}
                      >
                        {r}x
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              className={`${ctrlBtn} ${ccOn ? '!bg-white/20' : ''}`}
              disabled={subtitles.length === 0}
              aria-pressed={ccOn}
              aria-label={subtitles.length ? 'Bật hoặc tắt phụ đề' : 'Bài này chưa có phụ đề'}
              title={subtitles.length ? 'Phụ đề' : 'Chưa có phụ đề'}
              onClick={() => setCcOn((o) => !o)}
            >
              <span className="material-symbols-outlined text-[20px]">closed_caption</span>
            </button>
            {subtitles.length > 1 && ccOn && (
              <select
                value={subIdx}
                onChange={(e) => setSubIdx(Number(e.target.value))}
                aria-label="Ngôn ngữ phụ đề"
                className="h-8 max-w-[96px] rounded-md border border-white/20 bg-[#111a2c] px-1 text-[11px] text-white"
              >
                {subtitles.map((s, i) => (
                  <option key={`${s.lang}-${i}`} value={i}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className={ctrlBtn}
              aria-label={muted || volume === 0 ? 'Bật tiếng' : 'Tắt tiếng'}
              onClick={() => {
                const v = videoRef.current
                if (v) v.muted = !v.muted
              }}
            >
              <span className="material-symbols-outlined text-[20px]">{muted || volume === 0 ? 'volume_off' : 'volume_up'}</span>
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Âm lượng"
              style={{ width: 68 }}
              onChange={(e) => {
                const v = videoRef.current
                if (!v) return
                v.volume = Number(e.target.value)
                v.muted = Number(e.target.value) === 0
              }}
              className="hidden h-1 shrink-0 cursor-pointer accent-[#4f9bff] md:block"
            />
            <button type="button" className={ctrlBtn} onClick={toggleFullscreen} aria-label={fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
              <span className="material-symbols-outlined text-[20px]">{fullscreen ? 'fullscreen_exit' : 'fullscreen'}</span>
            </button>
          </div>
        </div>
      </div>

      {sortedChapters.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--lms-ink-muted)]">Mốc nội dung video</h3>
          <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
            {sortedChapters.map((c) => {
              const active = current >= c.timeSec && (sortedChapters.find((n) => n.timeSec > c.timeSec)?.timeSec ?? Infinity) > current
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    seekTo(c.timeSec)
                    const v = videoRef.current
                    if (v && v.paused) void v.play().catch(() => undefined)
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#0A54C2] bg-[#0A54C2] text-white'
                      : 'border-[var(--lms-border)] bg-[var(--lms-surface)] text-[var(--lms-ink)] hover:border-[#0A54C2]'
                  }`}
                >
                  <span className="tabular-nums">{formatPosition(c.timeSec)}</span>
                  <span className="max-w-[160px] truncate">{c.title}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
})

export default SmartVideoPlayer
