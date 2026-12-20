'use client'

import React from 'react'
import type { ResolvedEventConceptId } from '@/lib/eventConcepts'

/**
 * Tasteful, pointer-events-none seasonal scene ornament rendered inside the Hero card
 * (and mirrored in the Admin Settings live preview stage).
 * Uses pure SVG + GPU compositor animations only.
 */
export default function HeroSeasonalDecor({
  conceptId,
  compact = false,
}: {
  conceptId: ResolvedEventConceptId
  compact?: boolean
}) {
  if (conceptId === 'default') return null

  return (
    <div className="tq-hero-decor" aria-hidden="true">
      <div className="tq-hero-aurora" />

      {/* Noel 1: Minimalist warm-gold fairy lights draped gently along the upper hero edge */}
      {conceptId === 'christmas' && (
        <svg
          className="absolute inset-x-0 top-0 w-full h-24 opacity-90"
          viewBox="0 0 1200 110"
          preserveAspectRatio="none"
          fill="none"
        >
          <defs>
            <radialGradient id="tq-fairy-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fffbeb" stopOpacity="1" />
              <stop offset="40%" stopColor="#fde047" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path
            d="M0 16 Q 150 56 300 24 T 600 26 T 900 24 T 1200 18"
            stroke="rgba(253, 230, 138, 0.34)"
            strokeWidth="1.2"
          />
          {[
            [92, 33, false],
            [196, 38, true],
            [305, 24, false],
            [420, 21, true],
            [536, 27, false],
            [660, 36, true],
            [785, 34, false],
            [910, 24, true],
            [1045, 29, false],
            [1140, 23, true],
          ].map(([cx, cy, alt], idx) => (
            <g
              key={idx}
              className={`tq-fairy-bulb ${alt ? 'is-alt' : ''}`}
            >
              <circle cx={Number(cx)} cy={Number(cy)} r={compact ? 11 : 14} fill="url(#tq-fairy-glow)" />
              <circle cx={Number(cx)} cy={Number(cy)} r={compact ? 2.4 : 3} fill="#fffbeb" />
            </g>
          ))}
        </svg>
      )}

      {/* Noel 2: Crystalline Arctic frost filigree & icy northern starlight */}
      {conceptId === 'christmas_frost' && (
        <svg
          className="absolute right-0 top-0 h-full w-auto max-w-[52%] opacity-85"
          viewBox="0 0 420 340"
          fill="none"
        >
          <defs>
            <radialGradient id="tq-frost-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.28" />
              <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="330" cy="86" r="130" fill="url(#tq-frost-halo)" />
          {/* Delicate etched geometric crystal snowflake */}
          <g transform="translate(348 76)" stroke="rgba(224, 242, 254, 0.24)" strokeWidth="1.4" strokeLinecap="round">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <line x1="0" y1="0" x2="0" y2="-66" />
                <path d="M-12 -36 L0 -46 L12 -36" />
                <path d="M-7 -54 L0 -60 L7 -54" />
              </g>
            ))}
            <circle cx="0" cy="0" r="6" fill="rgba(224, 242, 254, 0.35)" stroke="none" />
          </g>
          <g transform="translate(242 42)" stroke="rgba(186, 230, 253, 0.22)" strokeWidth="1.1" strokeLinecap="round">
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <line x1="0" y1="0" x2="0" y2="-28" />
                <path d="M-5 -16 L0 -21 L5 -16" />
              </g>
            ))}
          </g>
        </svg>
      )}

      {/* Tết Nguyên Đán: Two refined glowing red-and-gold lanterns + subtle golden apricot branch */}
      {conceptId === 'tet' && (
        <svg
          className="absolute right-0 top-0 h-full w-auto max-w-[54%]"
          viewBox="0 0 460 340"
          fill="none"
        >
          <defs>
            <radialGradient id="tq-tet-lantern-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#ef4444" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="tq-tet-lantern-body" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>

          {/* Subtle golden apricot blossom branch silhouette */}
          <g opacity="0.22" stroke="#fde047" strokeWidth="1.6" strokeLinecap="round">
            <path d="M460 36 C 392 48, 344 74, 294 114" />
            <path d="M372 58 C 350 42, 326 38, 304 44" />
            <path d="M332 84 C 312 88, 294 98, 278 112" />
            {[
              [304, 44, 5.5],
              [340, 52, 4.5],
              [294, 114, 6],
              [328, 92, 5],
              [376, 62, 4.5],
              [412, 44, 5],
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} fill="#fde047" stroke="none" />
            ))}
          </g>

          {/* Lantern 1 (right, larger) */}
          <g className="tq-tet-lantern">
            <circle cx="394" cy="84" r="56" fill="url(#tq-tet-lantern-glow)" />
            <line x1="394" y1="0" x2="394" y2="38" stroke="#fde047" strokeWidth="1.6" strokeOpacity="0.85" />
            <rect x="383" y="38" width="22" height="6" rx="2" fill="#facc15" />
            <ellipse cx="394" cy="72" rx="24" ry="30" fill="url(#tq-tet-lantern-body)" stroke="#fde047" strokeWidth="1.3" />
            <ellipse cx="394" cy="72" rx="12" ry="30" stroke="#fde047" strokeOpacity="0.45" strokeWidth="1" />
            <line x1="394" y1="42" x2="394" y2="102" stroke="#fde047" strokeOpacity="0.4" strokeWidth="1" />
            <rect x="384" y="100" width="20" height="5" rx="2" fill="#facc15" />
            {/* Gold tassel */}
            <line x1="394" y1="105" x2="394" y2="132" stroke="#fde047" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="390" y1="108" x2="388" y2="128" stroke="#facc15" strokeWidth="1.1" strokeOpacity="0.8" strokeLinecap="round" />
            <line x1="398" y1="108" x2="400" y2="128" stroke="#facc15" strokeWidth="1.1" strokeOpacity="0.8" strokeLinecap="round" />
          </g>

          {/* Lantern 2 (left-adjacent, higher & smaller for balanced editorial asymmetry) */}
          {!compact && (
            <g className="tq-tet-lantern is-second">
              <circle cx="328" cy="60" r="42" fill="url(#tq-tet-lantern-glow)" />
              <line x1="328" y1="0" x2="328" y2="26" stroke="#fde047" strokeWidth="1.4" strokeOpacity="0.8" />
              <rect x="320" y="26" width="16" height="5" rx="2" fill="#facc15" />
              <ellipse cx="328" cy="52" rx="17" ry="22" fill="url(#tq-tet-lantern-body)" stroke="#fde047" strokeWidth="1.15" />
              <ellipse cx="328" cy="52" rx="8.5" ry="22" stroke="#fde047" strokeOpacity="0.45" strokeWidth="0.9" />
              <rect x="321" y="72" width="14" height="4" rx="1.5" fill="#facc15" />
              <line x1="328" y1="76" x2="328" y2="96" stroke="#fde047" strokeWidth="1.4" strokeLinecap="round" />
            </g>
          )}
        </svg>
      )}

      {/* New Year / 30/4 / 2/9: Refined celestial starlight rays in upper-right corner */}
      {(conceptId === 'new_year' ||
        conceptId === 'reunification' ||
        conceptId === 'national_day') && (
        <svg
          className="absolute right-0 top-0 h-full w-auto max-w-[46%] opacity-75"
          viewBox="0 0 380 320"
          fill="none"
        >
          <g transform="translate(310 68)" fill="#fde047" fillOpacity="0.28">
            <path d="M0 -34 Q 4 -4 34 0 Q 4 4 0 34 Q -4 4 -34 0 Q -4 -4 0 -34 Z" />
          </g>
          <g transform="translate(242 40)" fill="#fef08a" fillOpacity="0.22">
            <path d="M0 -16 Q 2 -2 16 0 Q 2 2 0 16 Q -2 2 -16 0 Q -2 -2 0 -16 Z" />
          </g>
          <circle cx="310" cy="68" r="78" stroke="rgba(253, 224, 71, 0.14)" strokeWidth="1" strokeDasharray="3 6" />
        </svg>
      )}

      {/* Black Friday: Luxury diagonal golden light beam */}
      {conceptId === 'black_friday' && (
        <div
          className="absolute -top-24 right-12 h-[170%] w-40 rotate-[24deg] opacity-25"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(251, 191, 36, 0.45) 50%, transparent 100%)',
          }}
        />
      )}

      {/* Autumn: Minimalist botanical leaf watermark */}
      {conceptId === 'autumn' && (
        <svg
          className="absolute right-2 top-2 h-52 w-52 opacity-20"
          viewBox="0 0 200 200"
          fill="none"
        >
          <path
            d="M172 28 C 110 28, 56 62, 42 132 C 40 144, 40 156, 42 168 C 56 170, 68 168, 82 164 C 142 146, 174 92, 172 28 Z"
            fill="#fed7aa"
          />
          <path d="M44 166 C 82 128, 120 92, 166 36" stroke="#7c2d12" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}
    </div>
  )
}
