'use client'
import { useState } from 'react'
import { apiFetch } from './types'

export default function SubmissionGradeEditor({ assignmentId, userId, initialGrade, initialFeedback, onSaved }: {
  assignmentId: string; userId: string; initialGrade?: string; initialFeedback?: string; onSaved: () => Promise<void>
}) {
  const [grade, setGrade] = useState(initialGrade ?? '')
  const [feedback, setFeedback] = useState(initialFeedback ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  async function save() {
    const normalized = grade.trim().replace(',', '.')
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) > 10) {
      setError('Nhập điểm từ 0 đến 10, tối đa 2 số lẻ.'); return
    }
    setBusy(true); setError(''); setSaved(false)
    try {
      await apiFetch(`/api/admin/assignments/${encodeURIComponent(assignmentId)}/submissions/${encodeURIComponent(userId)}`, {
        method: 'PUT', body: JSON.stringify({ grade: normalized, feedback })
      })
      setSaved(true)
      await onSaved()
    } catch (err) { setError(err instanceof Error ? err.message : 'Không thể lưu điểm.') }
    finally { setBusy(false) }
  }
  return <div className="space-y-2 border-t border-outline-variant pt-3">
    <label className="block text-xs">Điểm /10
      <input aria-label="Điểm trên 10" inputMode="decimal" value={grade} disabled={busy} onChange={e => { setGrade(e.target.value); setSaved(false) }} className="block rounded border border-outline-variant bg-surface p-2 text-on-surface" />
    </label>
    <label className="block text-xs">Nhận xét
      <textarea value={feedback} maxLength={5000} disabled={busy} onChange={e => { setFeedback(e.target.value); setSaved(false) }} className="block w-full rounded border border-outline-variant bg-surface p-2 text-on-surface" />
    </label>
    {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    {saved && <p role="status" className="text-xs">Đã lưu điểm và nhận xét.</p>}
    <button type="button" disabled={busy} onClick={() => void save()} className="rounded bg-primary px-3 py-2 text-xs text-on-primary disabled:opacity-50">{busy ? 'Đang lưu...' : 'Lưu điểm và nhận xét'}</button>
  </div>
}
