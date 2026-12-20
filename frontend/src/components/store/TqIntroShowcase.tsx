'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const TOTAL_MS = 30_000
const STAGE_W = 640
const STAGE_H = 360

interface ChapterMeta {
  id: number
  startMs: number
  endMs: number
  shortLabel: string
  caption: string
}

const CHAPTERS: ChapterMeta[] = [
  {
    id: 0,
    startMs: 0,
    endMs: 6000,
    shortLabel: 'Giới thiệu',
    caption: 'Khám phá TQ Academy — Nền tảng 2 trong 1 kết nối khóa học thực chiến & Cổng LMS.',
  },
  {
    id: 1,
    startMs: 6000,
    endMs: 13000,
    shortLabel: 'Chọn khóa',
    caption: 'Tìm kiếm, xem đề cương rõ ràng và chọn lộ trình Facebook Ads, TikTok Ads phù hợp.',
  },
  {
    id: 2,
    startMs: 13000,
    endMs: 20000,
    shortLabel: 'Lịch học Live',
    caption: 'Trung tâm xếp lớp minh bạch, nhắc lịch tự động qua Gmail & vào phòng Google Meet 1 chạm.',
  },
  {
    id: 3,
    startMs: 20000,
    endMs: 26000,
    shortLabel: 'Cổng LMS',
    caption: 'Xem lại video ghi hình 24/7, nhận góp ý sửa bài 1-1 và theo dõi tiến độ từng buổi.',
  },
  {
    id: 4,
    startMs: 26000,
    endMs: 30000,
    shortLabel: 'Bắt đầu',
    caption: 'Storefront www.tqacademy.click · Học tập chuyên sâu tại lms.tqacademy.click.',
  },
]

const SEARCH_TEXT = 'Facebook Ads & TikTok Ads'

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function seg(ms: number, start: number, end: number) {
  if (end <= start) return ms >= start ? 1 : 0
  return clamp01((ms - start) / (end - start))
}

function easeOutCubic(t: number) {
  const c = clamp01(t)
  return 1 - Math.pow(1 - c, 3)
}

function easeInOutCubic(t: number) {
  const c = clamp01(t)
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

function formatClock(ms: number) {
  const safe = Math.max(0, Math.min(TOTAL_MS, Math.floor(ms / 1000)))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

function getChapterIndex(ms: number) {
  for (let i = CHAPTERS.length - 1; i >= 0; i--) {
    if (ms >= CHAPTERS[i].startMs) return i
  }
  return 0
}

function sceneOpacity(ms: number, start: number, end: number, fadeIn = 340, fadeOut = 320) {
  if (ms < start - fadeIn * 0.3 || ms > end + fadeOut * 0.3) return 0
  const enter = start === 0 ? 1 : easeOutCubic(seg(ms, start, start + fadeIn))
  const exit = end >= TOTAL_MS ? 1 : 1 - easeOutCubic(seg(ms, end - fadeOut, end))
  return clamp01(Math.min(enter, exit))
}

/** Tasteful Web Audio API soft UI chime / click synthesis (zero external audio files). */
function playSoftTone(
  ctxRef: React.MutableRefObject<AudioContext | null>,
  freq: number,
  duration = 0.14,
  gainPeak = 0.032,
  type: OscillatorType = 'sine'
) {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    if (!ctxRef.current) ctxRef.current = new AudioCtx()
    const ctx = ctxRef.current
    if (ctx.state === 'suspended') {
      void ctx.resume()
    }
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  } catch {
    // Ignore audio restrictions silently
  }
}

export default function TqIntroShowcase() {
  const frameRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const timelineRef = useRef<HTMLDivElement>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const lastSoundCueRef = useRef<string>('')

  const [timeMs, setTimeMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const [muted, setMuted] = useState(false)
  const [captionsOn, setCaptionsOn] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [controlsPinned, setControlsPinned] = useState(true)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [stageScale, setStageScale] = useState(0.9)
  const [reducedMotion, setReducedMotion] = useState(false)

  // Measure container width so the 640x360 cinema stage scales pixel-perfectly at every viewport & fullscreen
  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const w = el.clientWidth
      if (w > 0) setStageScale(w / STAGE_W)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducedMotion(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement && frameRef.current === document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  // Auto-hide chrome smoothly while playing (reappears immediately on mouse move or pause)
  useEffect(() => {
    if (!playing || isScrubbing) {
      setControlsPinned(true)
      return
    }
    const timer = window.setTimeout(() => setControlsPinned(false), 2100)
    return () => window.clearTimeout(timer)
  }, [playing, isScrubbing, timeMs === 0])

  // Continuous 60fps requestAnimationFrame timeline
  useEffect(() => {
    if (!playing || isScrubbing) return
    let rafId = 0
    let lastTs = performance.now()

    const step = (now: number) => {
      const delta = Math.min(80, now - lastTs)
      lastTs = now
      setTimeMs((prev) => {
        const next = prev + delta
        if (next >= TOTAL_MS) {
          setPlaying(false)
          return TOTAL_MS
        }
        return next
      })
      rafId = window.requestAnimationFrame(step)
    }

    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [playing, isScrubbing])

  // Tasteful acoustic cues synced to key moments when unmuted
  useEffect(() => {
    if (!playing || muted) return
    const chapter = getChapterIndex(timeMs)
    const cue =
      timeMs >= 10400 && timeMs < 10700
        ? 'click-course'
        : timeMs >= 17400 && timeMs < 17700
        ? 'click-live'
        : `chap-${chapter}`

    if (cue !== lastSoundCueRef.current) {
      lastSoundCueRef.current = cue
      if (cue === 'click-course' || cue === 'click-live') {
        playSoftTone(audioCtxRef, 680, 0.08, 0.025, 'triangle')
      } else {
        const notes = [523.25, 587.33, 659.25, 783.99, 880]
        playSoftTone(audioCtxRef, notes[chapter] || 523.25, 0.22, 0.022, 'sine')
      }
    }
  }, [playing, muted, timeMs])

  const handleTogglePlay = useCallback(() => {
    setHasStarted(true)
    setControlsPinned(true)
    if (timeMs >= TOTAL_MS - 80) {
      setTimeMs(0)
      lastSoundCueRef.current = ''
      setPlaying(true)
      return
    }
    setPlaying((prev) => !prev)
  }, [timeMs])

  const seekFromClientX = useCallback((clientX: number) => {
    const bar = timelineRef.current
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    const pct = clamp01((clientX - rect.left) / rect.width)
    setHasStarted(true)
    setTimeMs(Math.round(pct * TOTAL_MS))
  }, [])

  const handleTimelinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setIsScrubbing(true)
    seekFromClientX(e.clientX)
  }

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return
    seekFromClientX(e.clientX)
  }

  const handleTimelinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    setIsScrubbing(false)
  }

  const handleToggleFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const el = frameRef.current
    if (!el) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (el.requestFullscreen) {
        await el.requestFullscreen()
      }
    } catch {
      // Fullscreen unavailable in embedded environment
    }
  }

  const activeChapterIndex = getChapterIndex(timeMs)
  const activeChapter = CHAPTERS[activeChapterIndex]
  const progressPct = (timeMs / TOTAL_MS) * 100
  const isFinished = timeMs >= TOTAL_MS - 40 && !playing

  // Effective animation time: when idle at cover (0ms), show a crisp, inviting hero pose at ~2400ms
  const visualMs = !hasStarted && timeMs === 0 ? 2500 : timeMs

  // Scene opacities
  const s1Op = sceneOpacity(visualMs, 0, 6000)
  const s2Op = sceneOpacity(visualMs, 6000, 13000)
  const s3Op = sceneOpacity(visualMs, 13000, 20000)
  const s4Op = sceneOpacity(visualMs, 20000, 26000)
  const s5Op = sceneOpacity(visualMs, 26000, 30000)

  // Scene 1 kinetics (0..6000)
  const s1Badge = easeOutCubic(seg(visualMs, 250, 950))
  const s1Title = easeOutCubic(seg(visualMs, 750, 1550))
  const s1Sub = easeOutCubic(seg(visualMs, 1250, 2050))
  const s1Chips = easeOutCubic(seg(visualMs, 1700, 2450))
  const s1Float = reducedMotion ? 0 : Math.sin(visualMs / 900) * 4

  // Scene 2 kinetics: Storefront Search + Animated Typing + Cursor Click (6000..13000)
  const s2Enter = easeOutCubic(seg(visualMs, 6000, 6800))
  const s2TypedChars = Math.round(seg(visualMs, 6950, 9150) * SEARCH_TEXT.length)
  const s2Typed = SEARCH_TEXT.slice(0, s2TypedChars)
  const s2Card1 = easeOutCubic(seg(visualMs, 7550, 8400))
  const s2Card2 = easeOutCubic(seg(visualMs, 8000, 8850))
  const s2CursorMove = easeInOutCubic(seg(visualMs, 9100, 10350))
  const s2CursorX = 470 - s2CursorMove * 245
  const s2CursorY = 128 + s2CursorMove * 116
  const s2ClickT = seg(visualMs, 10400, 11100)
  const s2Selected = visualMs >= 10480

  // Scene 3 kinetics: Live Schedule + Auto Gmail Toast + Join Button Click (13000..20000)
  const s3Enter = easeOutCubic(seg(visualMs, 13000, 13800))
  const s3CardIn = easeOutCubic(seg(visualMs, 13650, 14550))
  const s3ToastIn = easeOutCubic(seg(visualMs, 14950, 15800))
  const s3CursorMove = easeInOutCubic(seg(visualMs, 16000, 17350))
  const s3CursorX = 210 + s3CursorMove * 265
  const s3CursorY = 250 - s3CursorMove * 82
  const s3ClickT = seg(visualMs, 17400, 18100)
  const s3Joined = visualMs >= 17480

  // Scene 4 kinetics: LMS Video 24/7 + Progress + 1-1 Feedback (20000..26000)
  const s4Enter = easeOutCubic(seg(visualMs, 20000, 20800))
  const s4Progress = Math.round(18 + easeInOutCubic(seg(visualMs, 20800, 23600)) * 74)
  const s4Check1 = easeOutCubic(seg(visualMs, 21100, 21750))
  const s4Check2 = easeOutCubic(seg(visualMs, 22000, 22650))
  const s4Check3 = easeOutCubic(seg(visualMs, 22950, 23600))
  const s4BadgePop = easeOutCubic(seg(visualMs, 23700, 24500))

  // Scene 5 kinetics: Signature TQ Academy Outro (26000..30000)
  const s5Logo = easeOutCubic(seg(visualMs, 26100, 27000))
  const s5Tag = easeOutCubic(seg(visualMs, 26750, 27650))
  const s5Pills = easeOutCubic(seg(visualMs, 27400, 28300))

  const showChrome = !playing || controlsPinned || isScrubbing

  return (
    <div
      ref={frameRef}
      className={`tq-cinema-frame ${isFullscreen ? 'is-fullscreen' : ''}`}
      onMouseMove={() => {
        if (playing) setControlsPinned(true)
      }}
      onMouseLeave={() => {
        if (playing && !isScrubbing) setControlsPinned(false)
      }}
    >
      <div
        ref={stageRef}
        className="tq-cinema-stage"
        onClick={handleTogglePlay}
        role="region"
        aria-label="Video giới thiệu TQ Academy — Nền tảng 2 trong 1"
      >
        {/* Scaled 640x360 Vector Motion-Graphics Canvas */}
        <div
          className="tq-cinema-canvas"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `scale(${stageScale})`,
          }}
        >
          {/* ================= SCENE 1: LUMINOUS BRAND HOOK ================= */}
          {s1Op > 0 && (
            <div className="tq-tv-scene tq-tv-s1" style={{ opacity: s1Op }}>
              <div
                className="tq-tv-s1-orb is-blue"
                style={{ transform: `translate3d(0, ${s1Float}px, 0)` }}
              />
              <div
                className="tq-tv-s1-orb is-orange"
                style={{ transform: `translate3d(0, ${-s1Float}px, 0)` }}
              />
              <svg className="tq-tv-s1-arc" viewBox="0 0 640 360" fill="none" aria-hidden="true">
                <path
                  d="M-30 295 C 120 190, 260 325, 420 155 C 510 60, 590 70, 675 30"
                  stroke="rgba(10, 84, 194, 0.24)"
                  strokeWidth="2.5"
                  strokeDasharray="7 8"
                />
                <path
                  d="M-20 65 C 140 120, 210 28, 370 110 C 490 172, 560 285, 670 250"
                  stroke="rgba(240, 90, 40, 0.22)"
                  strokeWidth="2"
                  strokeDasharray="6 8"
                />
              </svg>

              {/* Floating subtle academy badges on outer corners */}
              <div
                className="tq-tv-float-chip is-tl"
                style={{
                  opacity: s1Chips,
                  transform: `translate3d(0, ${(1 - s1Chips) * 14 + s1Float * 0.8}px, 0)`,
                }}
              >
                <span className="tq-tv-float-dot is-blue" />
                Storefront · Chọn khóa
              </div>
              <div
                className="tq-tv-float-chip is-tr"
                style={{
                  opacity: s1Chips,
                  transform: `translate3d(0, ${(1 - s1Chips) * 14 - s1Float * 0.8}px, 0)`,
                }}
              >
                <span className="tq-tv-float-dot is-orange" />
                Cổng LMS · Học 24/7
              </div>

              <div className="tq-tv-s1-center">
                <div
                  className="tq-tv-brand-pill"
                  style={{
                    opacity: s1Badge,
                    transform: `translate3d(0, ${(1 - s1Badge) * 14}px, 0) scale(${0.92 + s1Badge * 0.08})`,
                  }}
                >
                  <span className="tq-tv-brand-tq">TQ</span>
                  <span className="tq-tv-brand-ac">Academy</span>
                </div>

                <div className="tq-tv-s1-bottom">
                  <h3
                    className="tq-tv-s1-title"
                    style={{
                      opacity: s1Title,
                      transform: `translate3d(0, ${(1 - s1Title) * 16}px, 0)`,
                    }}
                  >
                    Học viên của <b>TQ</b> <em>ACADEMY</em>
                    <br />
                    sẽ được trải nghiệm những gì?
                  </h3>

                  <p
                    className="tq-tv-s1-sub"
                    style={{
                      opacity: s1Sub,
                      transform: `translate3d(0, ${(1 - s1Sub) * 12}px, 0)`,
                    }}
                  >
                    Từ chọn lộ trình thực chiến đến lớp học Live &amp; Cổng LMS tập trung
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ================= SCENE 2: ANIMATED STOREFRONT SEARCH UI ================= */}
          {s2Op > 0 && (
            <div className="tq-tv-scene tq-tv-s2" style={{ opacity: s2Op }}>
              <div
                className="tq-tv-window"
                style={{
                  transform: `translate3d(0, ${(1 - s2Enter) * 18}px, 0) scale(${0.96 + s2Enter * 0.04})`,
                }}
              >
                <div className="tq-tv-win-nav">
                  <div className="tq-tv-win-logo">
                    <span>TQ</span>
                    <b>Academy</b>
                  </div>
                  <div className="tq-tv-win-links">
                    <span className="is-active">Khóa học</span>
                    <span>Lịch khai giảng</span>
                    <span>Cổng LMS</span>
                  </div>
                  <span className="tq-tv-win-pill">Bước 01 · Storefront</span>
                </div>

                <div className="tq-tv-search-bar">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.6-3.6" strokeLinecap="round" />
                  </svg>
                  <span className="tq-tv-search-typed">
                    {s2Typed || 'Tìm khóa học thực chiến...'}
                    <i className="tq-tv-caret" />
                  </span>
                  <span className="tq-tv-search-btn">Tìm kiếm</span>
                </div>

                <div className="tq-tv-cards-row">
                  <div
                    className={`tq-tv-course-mini ${s2Selected ? 'is-selected' : ''}`}
                    style={{
                      opacity: s2Card1,
                      transform: `translate3d(0, ${(1 - s2Card1) * 16}px, 0) scale(${s2Selected ? 1.015 : 1})`,
                    }}
                  >
                    <div className="tq-tv-course-mini-top">
                      <span className="tq-tv-mini-tag is-orange">Lộ trình Combo</span>
                      <span className="tq-tv-mini-star">★ 4.9 (166)</span>
                    </div>
                    <strong>Combo Ads TikTok &amp; Facebook</strong>
                    <p>26 buổi thực hành · Sửa bài 1-1 trực tiếp</p>
                    <div className="tq-tv-course-mini-foot">
                      <b>7.000.000đ</b>
                      <span className={s2Selected ? 'is-done' : ''}>
                        {s2Selected ? 'Đã chọn ✓' : 'Xem chi tiết →'}
                      </span>
                    </div>
                  </div>

                  <div
                    className="tq-tv-course-mini"
                    style={{
                      opacity: s2Card2,
                      transform: `translate3d(0, ${(1 - s2Card2) * 16}px, 0)`,
                    }}
                  >
                    <div className="tq-tv-course-mini-top">
                      <span className="tq-tv-mini-tag is-blue">Khóa thực chiến</span>
                      <span className="tq-tv-mini-star">★ 4.9 (105)</span>
                    </div>
                    <strong>Khóa Học ADS Facebook</strong>
                    <p>15 buổi theo ca · Video lưu trữ 24/7</p>
                    <div className="tq-tv-course-mini-foot">
                      <b>2.000.000đ</b>
                      <span>Xem chi tiết →</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Animated Cursor + Click Ripple */}
              <div
                className="tq-tv-cursor"
                style={{
                  transform: `translate3d(${s2CursorX}px, ${s2CursorY}px, 0) scale(${
                    s2ClickT > 0 && s2ClickT < 0.45 ? 0.86 : 1
                  })`,
                  opacity: seg(visualMs, 8950, 9300),
                }}
                aria-hidden="true"
              >
                {s2ClickT > 0 && s2ClickT < 1 && (
                  <span
                    className="tq-tv-ripple"
                    style={{
                      transform: `scale(${0.5 + s2ClickT * 2.1})`,
                      opacity: 1 - s2ClickT,
                    }}
                  />
                )}
                <svg viewBox="0 0 24 24" fill="#0f172a" stroke="#ffffff" strokeWidth="1.6">
                  <path d="M5 3.5v16.2l4.4-4.2 3.1 6.5 2.4-1.2-3.1-6.4h6.1L5 3.5Z" />
                </svg>
              </div>
            </div>
          )}

          {/* ================= SCENE 3: LIVE SCHEDULE & AUTO GMAIL REMINDER ================= */}
          {s3Op > 0 && (
            <div className="tq-tv-scene tq-tv-s3" style={{ opacity: s3Op }}>
              <div
                className="tq-tv-window"
                style={{
                  transform: `translate3d(0, ${(1 - s3Enter) * 18}px, 0) scale(${0.96 + s3Enter * 0.04})`,
                }}
              >
                <div className="tq-tv-win-nav">
                  <div className="tq-tv-win-logo">
                    <span>TQ</span>
                    <b>LMS</b>
                  </div>
                  <div className="tq-tv-win-links">
                    <span>Khóa học của tôi</span>
                    <span className="is-active">Lịch học trực tuyến</span>
                    <span>Video</span>
                  </div>
                  <span className="tq-tv-win-pill is-green">Bước 02 · Xếp lớp &amp; Live</span>
                </div>

                <div
                  className="tq-tv-schedule-panel"
                  style={{
                    opacity: s3CardIn,
                    transform: `translate3d(0, ${(1 - s3CardIn) * 14}px, 0)`,
                  }}
                >
                  <div className="tq-tv-sched-left">
                    <span className="tq-tv-live-pill">
                      <i /> Ca tối đang mở · K15
                    </span>
                    <strong>Combo Ads TikTok &amp; Facebook</strong>
                    <div className="tq-tv-sched-time">19:00 – 21:30</div>
                    <div className="tq-tv-sched-meta">Thứ 2, Thứ 4, Thứ 6 · Online Google Meet</div>
                  </div>
                  <div className="tq-tv-sched-right">
                    <span className={`tq-tv-join-btn ${s3Joined ? 'is-joined' : ''}`}>
                      {s3Joined ? 'Đang vào phòng Meet ✓' : 'Vào phòng học Live →'}
                    </span>
                    <span className="tq-tv-sched-note">Báo lịch không phù hợp 1 chạm</span>
                  </div>
                </div>

                {/* Gmail Auto Reminder Toast */}
                <div
                  className="tq-tv-toast"
                  style={{
                    opacity: s3ToastIn,
                    transform: `translate3d(${(1 - s3ToastIn) * 28}px, 0, 0)`,
                  }}
                >
                  <span className="tq-tv-toast-ic" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                    </svg>
                  </span>
                  <div>
                    <strong>Nhắc lịch tự động qua Gmail &amp; LMS</strong>
                    <span>Buổi 01 cùng GV Lâm Trần Quân bắt đầu sau 30 phút</span>
                  </div>
                </div>
              </div>

              {/* Animated Cursor clicking Join Live */}
              <div
                className="tq-tv-cursor"
                style={{
                  transform: `translate3d(${s3CursorX}px, ${s3CursorY}px, 0) scale(${
                    s3ClickT > 0 && s3ClickT < 0.45 ? 0.86 : 1
                  })`,
                  opacity: seg(visualMs, 15850, 16200),
                }}
                aria-hidden="true"
              >
                {s3ClickT > 0 && s3ClickT < 1 && (
                  <span
                    className="tq-tv-ripple is-orange"
                    style={{
                      transform: `scale(${0.5 + s3ClickT * 2.1})`,
                      opacity: 1 - s3ClickT,
                    }}
                  />
                )}
                <svg viewBox="0 0 24 24" fill="#0f172a" stroke="#ffffff" strokeWidth="1.6">
                  <path d="M5 3.5v16.2l4.4-4.2 3.1 6.5 2.4-1.2-3.1-6.4h6.1L5 3.5Z" />
                </svg>
              </div>
            </div>
          )}

          {/* ================= SCENE 4: LMS STUDY HUB (VIDEO 24/7 + 1-1 FEEDBACK) ================= */}
          {s4Op > 0 && (
            <div className="tq-tv-scene tq-tv-s4" style={{ opacity: s4Op }}>
              <div
                className="tq-tv-window"
                style={{
                  transform: `translate3d(0, ${(1 - s4Enter) * 18}px, 0) scale(${0.96 + s4Enter * 0.04})`,
                }}
              >
                <div className="tq-tv-win-nav">
                  <div className="tq-tv-win-logo">
                    <span>TQ</span>
                    <b>LMS</b>
                  </div>
                  <div className="tq-tv-win-links">
                    <span>Video buổi học</span>
                    <span className="is-active">Tiến độ &amp; Bài tập</span>
                  </div>
                  <span className="tq-tv-win-pill">Bước 03 · Học &amp; Sửa bài</span>
                </div>

                <div className="tq-tv-lms-grid">
                  {/* Left: HD Recording Mini Player */}
                  <div className="tq-tv-lms-video">
                    <div className="tq-tv-lms-screen">
                      <span className="tq-tv-hd-pill">HD · Xem lại 24/7</span>
                      <div className="tq-tv-wave-row" aria-hidden="true">
                        <i style={{ height: '38%' }} />
                        <i style={{ height: '74%' }} />
                        <i style={{ height: '55%' }} />
                        <i style={{ height: '92%' }} />
                        <i style={{ height: '64%' }} />
                        <i style={{ height: '48%' }} />
                      </div>
                      <div className="tq-tv-lms-bar">
                        <span style={{ width: `${s4Progress}%` }} />
                      </div>
                    </div>
                    <strong>Buổi 08 · Đọc chỉ số &amp; Scale chiến dịch</strong>
                    <span>Đầy đủ video trọn buổi + giáo trình PDF</span>
                  </div>

                  {/* Right: Progress + Checkmarks + Certificate */}
                  <div className="tq-tv-lms-right">
                    <div className="tq-tv-prog-box">
                      <div className="tq-tv-prog-head">
                        <span>Tiến độ lộ trình</span>
                        <b>{s4Progress}%</b>
                      </div>
                      <div className="tq-tv-prog-track">
                        <span style={{ width: `${s4Progress}%` }} />
                      </div>
                    </div>

                    <div className="tq-tv-check-list">
                      <div
                        className="tq-tv-check-row"
                        style={{
                          opacity: s4Check1,
                          transform: `translate3d(${(1 - s4Check1) * 14}px, 0, 0)`,
                        }}
                      >
                        <i className="is-green">✓</i>
                        <span>Giáo trình &amp; tài liệu đóng bộ theo buổi</span>
                      </div>
                      <div
                        className="tq-tv-check-row"
                        style={{
                          opacity: s4Check2,
                          transform: `translate3d(${(1 - s4Check2) * 14}px, 0, 0)`,
                        }}
                      >
                        <i className="is-blue">✓</i>
                        <span>Giảng viên góp ý &amp; sửa bài trực tiếp 1-1</span>
                      </div>
                      <div
                        className="tq-tv-check-row"
                        style={{
                          opacity: s4Check3,
                          transform: `translate3d(${(1 - s4Check3) * 14}px, 0, 0)`,
                        }}
                      >
                        <i className="is-orange">✓</i>
                        <span>Tra cứu chứng nhận hoàn thành trực tuyến</span>
                      </div>
                    </div>

                    <div
                      className="tq-tv-cert-pill"
                      style={{
                        opacity: s4BadgePop,
                        transform: `scale(${0.92 + s4BadgePop * 0.08})`,
                      }}
                    >
                      Chứng nhận TQ Academy · Đồng bộ 1 chạm
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= SCENE 5: SIGNATURE BRAND OUTRO ================= */}
          {s5Op > 0 && (
            <div className="tq-tv-scene tq-tv-s5" style={{ opacity: s5Op }}>
              <div className="tq-tv-s1-orb is-blue" />
              <div className="tq-tv-s1-orb is-orange" />

              <div className="tq-tv-s5-center">
                <div
                  className="tq-tv-brand-pill is-lg"
                  style={{
                    opacity: s5Logo,
                    transform: `translate3d(0, ${(1 - s5Logo) * 14}px, 0) scale(${0.92 + s5Logo * 0.08})`,
                  }}
                >
                  <span className="tq-tv-brand-tq">TQ</span>
                  <span className="tq-tv-brand-ac">Academy</span>
                </div>

                <h3
                  className="tq-tv-s5-title"
                  style={{
                    opacity: s5Tag,
                    transform: `translate3d(0, ${(1 - s5Tag) * 14}px, 0)`,
                  }}
                >
                  NỀN TẢNG <em>2 TRONG 1</em>
                </h3>

                <p
                  className="tq-tv-s5-sub"
                  style={{
                    opacity: s5Tag,
                    transform: `translate3d(0, ${(1 - s5Tag) * 10}px, 0)`,
                  }}
                >
                  www.tqacademy.click &nbsp;·&nbsp; lms.tqacademy.click
                </p>

                <div
                  className="tq-tv-s5-pills"
                  style={{
                    opacity: s5Pills,
                    transform: `translate3d(0, ${(1 - s5Pills) * 12}px, 0)`,
                  }}
                >
                  <span>Khóa học thực chiến</span>
                  <span>Xếp lớp minh bạch</span>
                  <span>Học tập 24/7</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ================= SLEEK FLOATING CINEMA OVERLAY CHROME ================= */}
        {/* Top subtle overlay header */}
        <div
          className={`tq-cinema-top ${showChrome ? 'is-visible' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="tq-cinema-top-title">
            <strong>Giới thiệu TQ Academy · Nền tảng 2 trong 1</strong>
            <span>Storefront &amp; Cổng LMS</span>
          </div>
          <span className="tq-cinema-chapter-chip">
            0{activeChapterIndex + 1}/0{CHAPTERS.length} · {activeChapter.shortLabel}
          </span>
        </div>

        {/* Center Play / Replay Button (visible when paused/idle) */}
        {!playing && (
          <button
            type="button"
            className="tq-cinema-play-overlay"
            onClick={(e) => {
              e.stopPropagation()
              handleTogglePlay()
            }}
            aria-label={isFinished ? 'Xem lại video giới thiệu TQ Academy' : 'Phát video giới thiệu TQ Academy'}
          >
            <span className="tq-cinema-play-ring">
              {isFinished ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8.5 5.4v13.2a1 1 0 0 0 1.52.85l10.2-6.6a1 1 0 0 0 0-1.7L10.02 4.55A1 1 0 0 0 8.5 5.4Z" />
                </svg>
              )}
            </span>
          </button>
        )}

        {/* Synced Vietnamese Captions (CC) */}
        {captionsOn && hasStarted && (
          <div
            className={`tq-cinema-captions ${showChrome ? 'is-lifted' : ''}`}
            aria-live="polite"
          >
            <span>{activeChapter.caption}</span>
          </div>
        )}

        {/* Bottom YouTube-Style Scrubber + Controls */}
        <div
          className={`tq-cinema-bottom ${showChrome ? 'is-visible' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Interactive Scrubbing Timeline */}
          <div
            ref={timelineRef}
            className={`tq-cinema-timeline ${isScrubbing ? 'is-scrubbing' : ''}`}
            role="slider"
            tabIndex={0}
            aria-label="Thanh thời lượng video giới thiệu"
            aria-valuemin={0}
            aria-valuemax={TOTAL_MS / 1000}
            aria-valuenow={Math.round(timeMs / 1000)}
            onPointerDown={handleTimelinePointerDown}
            onPointerMove={handleTimelinePointerMove}
            onPointerUp={handleTimelinePointerUp}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                setHasStarted(true)
                setTimeMs((p) => Math.min(TOTAL_MS, p + 2000))
              } else if (e.key === 'ArrowLeft') {
                setHasStarted(true)
                setTimeMs((p) => Math.max(0, p - 2000))
              } else if (e.key === ' ') {
                e.preventDefault()
                handleTogglePlay()
              }
            }}
          >
            <div className="tq-cinema-track">
              <div className="tq-cinema-fill" style={{ width: `${progressPct}%` }} />
              {CHAPTERS.slice(1).map((c) => (
                <i
                  key={c.id}
                  className="tq-cinema-tick"
                  style={{ left: `${(c.startMs / TOTAL_MS) * 100}%` }}
                />
              ))}
              <span className="tq-cinema-thumb" style={{ left: `${progressPct}%` }} />
            </div>
          </div>

          <div className="tq-cinema-ctrl-row">
            <div className="tq-cinema-ctrl-left">
              <button
                type="button"
                className="tq-cinema-btn"
                onClick={handleTogglePlay}
                aria-label={playing ? 'Tạm dừng' : 'Phát video'}
              >
                {playing ? (
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="5" width="4" height="14" rx="1" />
                    <rect x="14" y="5" width="4" height="14" rx="1" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5.5v13l10.5-6.5L8 5.5Z" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                className="tq-cinema-btn"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
              >
                {muted ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                    <path d="m22 9-6 6M16 9l6 6" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M11 5 6 9H2v6h4l5 4V5Z" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7M18.8 5.8a9 9 0 0 1 0 12.4" />
                  </svg>
                )}
              </button>

              <span className="tq-cinema-clock">
                {formatClock(timeMs)} / {formatClock(TOTAL_MS)}
              </span>
            </div>

            <div className="tq-cinema-ctrl-right">
              <button
                type="button"
                className={`tq-cinema-cc-btn ${captionsOn ? 'is-on' : ''}`}
                onClick={() => setCaptionsOn((c) => !c)}
                aria-pressed={captionsOn}
                aria-label="Bật hoặc tắt phụ đề tiếng Việt"
              >
                CC
              </button>

              <button
                type="button"
                className="tq-cinema-btn"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              >
                {isFullscreen ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
