'use client'

import { type BankQuestion, normalizeStats } from './questionBankShared'

function Donut({ correct, wrong }: { correct: number; wrong: number }) {
  const total = correct + wrong
  const r = 42
  const c = 2 * Math.PI * r
  const correctLen = total ? (correct / total) * c : 0
  const pct = total ? Math.round((correct / total) * 1000) / 10 : 0
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" role="img" aria-label={`Tỷ lệ đúng ${pct}%, sai ${100 - pct}%`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#BE123C" strokeWidth="14" />
      <circle
        cx="60" cy="60" r={r} fill="none" stroke="#0E7A5F" strokeWidth="14"
        strokeDasharray={`${correctLen} ${c - correctLen}`} transform="rotate(-90 60 60)"
      />
      <text x="60" y="58" textAnchor="middle" className="fill-[#17325C] dark:fill-white" fontSize="18" fontWeight="700">{pct}%</text>
      <text x="60" y="74" textAnchor="middle" className="fill-[#5f6b7e] dark:fill-slate-400" fontSize="9">trả lời đúng</text>
    </svg>
  )
}

export default function QuestionBankAnalysisPanel({ question }: { question: BankQuestion }) {
  const st = normalizeStats(question.stats)
  const hasOptions = question.questionType === 'SINGLE_CHOICE' || question.questionType === 'MULTI_CHOICE' || question.questionType === 'TRUE_FALSE'
  const tile = 'rounded-xl border border-[#E4EAF2] dark:border-white/10 bg-white dark:bg-[#172130] p-3 min-w-0'

  return (
    <div className="space-y-3 min-w-0" aria-label="Phân tích câu hỏi">
      <h4 className="text-xs font-bold uppercase tracking-wide text-[#17325C] dark:text-slate-200">Phân tích câu hỏi</h4>
      <div className="grid grid-cols-2 gap-2">
        <div className={tile}>
          <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">Số đề đang sử dụng</p>
          <p className="text-xl font-bold tabular-nums text-[#0A54C2] dark:text-[#8EC5FF]">{st.usageCount}</p>
        </div>
        <div className={tile}>
          <p className="text-[11px] text-[#5f6b7e] dark:text-slate-400">Tổng lượt trả lời</p>
          <p className="text-xl font-bold tabular-nums text-[#17325C] dark:text-white">{st.attemptCount}</p>
        </div>
      </div>

      {st.attemptCount === 0 ? (
        <div className="rounded-xl border border-dashed border-[#DBE6EB] dark:border-white/15 bg-white dark:bg-[#172130] p-4 text-center text-xs text-[#5f6b7e] dark:text-slate-400">
          Chưa có dữ liệu làm bài thực tế (0 lượt)
        </div>
      ) : (
        <>
          <div className={`${tile} flex items-center gap-4`}>
            <Donut correct={st.correctCount} wrong={st.wrongCount} />
            <div className="space-y-1.5 text-xs min-w-0">
              <p className="font-semibold text-[#1B2124] dark:text-white">Tỷ lệ đúng / sai</p>
              <p className="flex items-center gap-2 text-[#4D595E] dark:text-slate-300"><span className="h-2.5 w-2.5 rounded-sm bg-[#0E7A5F]" aria-hidden="true" />Đúng <b className="tabular-nums">{st.correctCount}</b></p>
              <p className="flex items-center gap-2 text-[#4D595E] dark:text-slate-300"><span className="h-2.5 w-2.5 rounded-sm bg-[#BE123C]" aria-hidden="true" />Sai <b className="tabular-nums">{st.wrongCount}</b></p>
            </div>
          </div>

          {hasOptions && st.optionDistribution.length > 0 && (
            <div className={tile}>
              <p className="mb-2 text-xs font-semibold text-[#1B2124] dark:text-white">Tỷ lệ chọn đáp án</p>
              <svg viewBox={`0 0 240 ${st.optionDistribution.length * 26 + 4}`} className="w-full" role="img" aria-label="Tỷ lệ chọn từng đáp án">
                {st.optionDistribution.map((o, i) => {
                  const correctKey = question.options?.[i]?.isCorrect
                  const y = i * 26 + 2
                  const w = Math.max(0, Math.min(100, o.percent)) * 1.5
                  return (
                    <g key={o.key}>
                      <text x="0" y={y + 14} fontSize="11" fontWeight="700" className="fill-[#17325C] dark:fill-white">{o.label}</text>
                      <rect x="20" y={y + 3} width="150" height="14" rx="4" className="fill-[#EEF3F8] dark:fill-white/10" />
                      <rect x="20" y={y + 3} width={w} height="14" rx="4" fill={correctKey ? '#0E7A5F' : '#0A54C2'} />
                      <text x="176" y={y + 14} fontSize="10" className="fill-[#4D595E] dark:fill-slate-300">{o.percent}% · {o.count}</text>
                    </g>
                  )
                })}
              </svg>
              <p className="mt-1 text-[11px] text-[#5f6b7e] dark:text-slate-400">Thanh xanh ngọc là đáp án đúng.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
