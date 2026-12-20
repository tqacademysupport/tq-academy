'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { apiFetch, formatDateTimeVi, formatDateVi } from './types'
import type { SessionAssignment, SessionDocument } from './types'

const INPUT_CLASS =
  'w-full rounded-xl border border-outline-variant bg-surface px-3 py-2 text-xs text-on-surface focus:border-primary focus:ring-1 focus:ring-primary'
const SUBMIT_CLASS =
  'btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50'
const CATEGORIES = ['Giáo trình', 'Slide bài giảng', 'Bài tập thực hành', 'Tài liệu tham khảo', 'Biểu mẫu']
const FILE_TYPES = ['PDF', 'SLIDE', 'DOC', 'SHEET', 'VIDEO', 'LINK']

interface TabProps {
  scheduleId: string
  classLabel: string
  onSaved: (message: string) => void
}

function ErrorText({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="text-xs font-medium text-error">
      {text}
    </p>
  ) : null
}

export function SessionDocumentsTab({
  documents,
  courseId,
  scheduleId,
  classLabel,
  onSaved,
}: TabProps & { documents: SessionDocument[] | undefined; courseId: string }) {
  const [title, setTitle] = useState('')
  const [fileUrl, setFileUrl] = useState('')
  const [category, setCategory] = useState(CATEGORIES[0])
  const [fileType, setFileType] = useState(FILE_TYPES[0])
  const [scope, setScope] = useState<'CLASS' | 'COURSE'>('CLASS')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !/^https?:\/\//i.test(fileUrl.trim())) {
      setError('Nhập tên tài liệu và đường dẫn bắt đầu bằng http:// hoặc https://.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiFetch('/api/documents', {
        method: 'POST',
        body: {
          courseId,
          scheduleId: scope === 'CLASS' ? scheduleId : null,
          title: title.trim(),
          fileUrl: fileUrl.trim(),
          fileType,
          category,
          accessLevel: 'STUDENT',
        },
      })
      setTitle('')
      setFileUrl('')
      onSaved('Đã đính kèm tài liệu.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đính kèm tài liệu.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {!documents ? (
        <p className="text-xs text-on-surface-variant">Chưa nhận được danh sách tài liệu từ máy chủ.</p>
      ) : documents.length === 0 ? (
        <p className="text-xs text-on-surface-variant">Chưa có tài liệu cho lớp hoặc khóa này.</p>
      ) : (
        <ul className="space-y-2">
          {documents.map((doc) => {
            const isClass = doc.scope ? doc.scope === 'CLASS' : Boolean(doc.scheduleId)
            return (
              <li key={doc.id} className="flex items-start justify-between gap-3 rounded-xl border border-outline-variant p-3">
                <div className="min-w-0">
                  <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="break-words text-xs font-bold text-primary hover:underline">
                    {doc.title}
                  </a>
                  <p className="text-[11px] text-on-surface-variant">
                    {[doc.category, doc.fileType, doc.createdAt ? formatDateVi(doc.createdAt) : ''].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    isClass ? 'bg-[#fff0e7] text-[#b8431b]' : 'bg-[#eaf2ff] text-[#086fb5]'
                  }`}
                >
                  {isClass ? 'Riêng lớp' : 'Cả khóa'}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low/60 p-3.5">
        <h3 className="text-xs font-bold text-on-surface">Đính kèm tài liệu · {classLabel}</h3>
        <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
          Tên tài liệu
          <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLASS} required />
        </label>
        <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
          Đường dẫn tệp
          <input type="url" value={fileUrl} placeholder="https://..." onChange={(e) => setFileUrl(e.target.value)} className={INPUT_CLASS} required />
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
            Nhóm tài liệu
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLASS}>
              {CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
            Định dạng
            <select value={fileType} onChange={(e) => setFileType(e.target.value)} className={INPUT_CLASS}>
              {FILE_TYPES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="flex flex-wrap gap-4 text-xs text-on-surface">
          <legend className="mb-1 text-[11px] font-semibold text-on-surface-variant">Phạm vi chia sẻ</legend>
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" name="doc-scope" checked={scope === 'CLASS'} onChange={() => setScope('CLASS')} />
            Riêng lớp này
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="radio" name="doc-scope" checked={scope === 'COURSE'} onChange={() => setScope('COURSE')} />
            Dùng chung cả khóa
          </label>
        </fieldset>
        <ErrorText text={error} />
        <button type="submit" disabled={saving || !courseId} className={SUBMIT_CLASS}>
          {saving ? 'Đang lưu…' : 'Đính kèm tài liệu'}
        </button>
      </form>
    </div>
  )
}

export function SessionAssignmentsTab({
  assignments,
  scheduleId,
  classLabel,
  sessionDate,
  onSaved,
}: TabProps & { assignments: SessionAssignment[] | undefined; sessionDate: string }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState(sessionDate)
  const [dueTime, setDueTime] = useState('23:59')
  const [allowLate, setAllowLate] = useState(true)
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !dueDate || !dueTime) {
      setError('Nhập tiêu đề và hạn nộp.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/api/admin/schedules/${encodeURIComponent(scheduleId)}/assignments`, {
        method: 'POST',
        body: {
          title: title.trim(),
          description: description.trim(),
          dueAt: `${dueDate}T${dueTime}:00+07:00`,
          allowLate,
          attachmentUrl: attachmentUrl.trim(),
        },
      })
      setTitle('')
      setDescription('')
      setAttachmentUrl('')
      onSaved('Đã giao bài tập cho lớp.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể giao bài tập.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {!assignments ? (
        <p className="text-xs text-on-surface-variant">Chưa nhận được danh sách bài tập từ máy chủ.</p>
      ) : assignments.length === 0 ? (
        <p className="text-xs text-on-surface-variant">Lớp chưa có bài tập.</p>
      ) : (
        <ul className="space-y-2">
          {assignments.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-outline-variant p-3">
              <div className="min-w-0">
                <p className="break-words text-xs font-bold text-on-surface">
                  {item.title}
                  {item.isPublished === false && <span className="ml-1.5 text-[11px] text-on-surface-variant">(chưa công bố)</span>}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  Hạn nộp: {item.dueAt ? formatDateTimeVi(item.dueAt) : 'Không có hạn nộp'}
                </p>
                <p className="text-[11px] tabular-nums text-on-surface-variant">
                  Đã nộp {item.submissionCount ?? 0} · Đã chấm {item.gradedCount ?? 0}
                </p>
              </div>
              <Link
                href={`/dashboard/instructor/grading?scheduleId=${encodeURIComponent(scheduleId)}`}
                className="whitespace-nowrap text-xs font-semibold text-primary hover:underline"
              >
                Chấm bài →
              </Link>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low/60 p-3.5">
        <h3 className="text-xs font-bold text-on-surface">
          Giao bài · {classLabel} · buổi {formatDateVi(sessionDate)}
        </h3>
        <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
          Tiêu đề
          <input value={title} maxLength={250} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLASS} required />
        </label>
        <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
          Yêu cầu
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={INPUT_CLASS} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
            Ngày hạn nộp
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={INPUT_CLASS} required />
          </label>
          <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
            Giờ (UTC+7)
            <input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className={INPUT_CLASS} required />
          </label>
        </div>
        <label className="block space-y-1 text-[11px] font-semibold text-on-surface-variant">
          Link đính kèm (không bắt buộc)
          <input type="url" value={attachmentUrl} placeholder="https://..." onChange={(e) => setAttachmentUrl(e.target.value)} className={INPUT_CLASS} />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs text-on-surface">
          <input type="checkbox" checked={allowLate} onChange={(e) => setAllowLate(e.target.checked)} />
          Cho phép nộp muộn
        </label>
        <ErrorText text={error} />
        <div>
          <button type="submit" disabled={saving} className={SUBMIT_CLASS}>
            {saving ? 'Đang giao…' : 'Giao bài tập'}
          </button>
        </div>
      </form>
    </div>
  )
}
