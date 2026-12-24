'use client'

import TeacherAiDraftButton, { type AiQuestionDraft } from '@/components/ai/TeacherAiDraftButton'
import { useEffect, useMemo, useState } from 'react'
import { asList, lmsFetch, LmsApiError } from '@/lib/lmsFetch'
import { btnGhost, btnPrimary, inputCls } from '@/components/ui/StateBlocks'
import Spinner from '@/components/ui/Spinner'
import {
  BLOOM_LABEL, BLOOM_ORDER, DIFFICULTY_LABEL, QUESTION_TYPE_LABEL, lblCls, modalCard, modalShell, noticeErr, noticeWarn,
  questionTags, similarityPercent,
  type BankOption, type BankQuestion, type BloomLevel, type Category, type ChapterLite, type CourseLite, type QuestionType,
} from './questionBankShared'

const defaultTrueFalse = (): BankOption[] => [
  { content: 'Đúng', isCorrect: true },
  { content: 'Sai', isCorrect: false },
]

interface SimilarHit { id?: string; prompt: string; similarity: number }

interface Props {
  question: BankQuestion | null
  courses: CourseLite[]
  categories: Category[]
  defaultCourseId: string
  onCategoryCreated: () => Promise<void>
  onClose: () => void
  onSaved: () => Promise<void>
}

export default function QuestionBankFormModal({ question, courses, categories, defaultCourseId, onCategoryCreated, onClose, onSaved }: Props) {
  const [courseId, setCourseId] = useState(question?.courseId || defaultCourseId || courses[0]?.id || '')
  const [chapterId, setChapterId] = useState(question?.chapterId || '')
  const [categoryId, setCategoryId] = useState(question?.categoryId || '')
  const [topic, setTopic] = useState(question?.topic || '')
  const [learningObjective, setLearningObjective] = useState(question?.learningObjective || '')
  const [bloomLevel, setBloomLevel] = useState<string>(question?.bloomLevel || 'REMEMBER')
  const [questionType, setQuestionType] = useState<QuestionType>(question?.questionType || 'SINGLE_CHOICE')
  const [difficulty, setDifficulty] = useState(question?.difficulty || 'MEDIUM')
  const [prompt, setPrompt] = useState(question?.prompt || '')
  const [defaultPoints, setDefaultPoints] = useState(String(question?.defaultPoints ?? question?.points ?? 1))
  const [tags, setTags] = useState(question ? questionTags(question).join(', ') : '')
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>(question?.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT')
  const [changeSummary, setChangeSummary] = useState('')
  const [explanation, setExplanation] = useState(question?.explanation || '')
  const [answerKey, setAnswerKey] = useState(question?.answerKey || '')
  const [rubricGuide, setRubricGuide] = useState(question?.rubricGuide || '')
  const [options, setOptions] = useState<BankOption[]>(
    question?.options?.length
      ? question.options
      : [{ content: '', isCorrect: true }, { content: '', isCorrect: false }, { content: '', isCorrect: false }, { content: '', isCorrect: false }],
  )
  const [chapters, setChapters] = useState<ChapterLite[]>([])
  const [newCategory, setNewCategory] = useState('')
  const [aiDrafted, setAiDrafted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [dupLoading, setDupLoading] = useState(false)
  const [similar, setSimilar] = useState<SimilarHit[]>([])

  // Chương phụ thuộc khóa học
  useEffect(() => {
    let alive = true
    if (!courseId) { setChapters([]); return }
    lmsFetch(`/api/admin/question-bank/taxonomy?courseId=${encodeURIComponent(courseId)}`)
      .then((p) => { if (alive) setChapters(asList<ChapterLite>({ items: p?.chapters })) })
      .catch(() => { if (alive) setChapters([]) })
    return () => { alive = false }
  }, [courseId])

  const choiceType = questionType === 'SINGLE_CHOICE' || questionType === 'MULTI_CHOICE' || questionType === 'TRUE_FALSE'
  const manualType = questionType === 'ESSAY' || questionType === 'PRACTICAL'
  const cleanedOptions = useMemo(() => options.filter((o) => o.content.trim()), [options])

  // Tự kiểm tra trùng lặp (debounce) khi đang soạn
  useEffect(() => {
    const text = prompt.trim()
    if (text.length < 12 || !courseId) { setSimilar([]); return }
    let alive = true
    const t = setTimeout(async () => {
      setDupLoading(true)
      try {
        const res = await lmsFetch<any>('/api/admin/question-bank/duplicates/check', {
          method: 'POST',
          json: {
            mode: 'DRAFT', courseId, questionType, prompt: text,
            options: choiceType ? cleanedOptions : undefined, excludeQuestionId: question?.id,
          },
        })
        const list: any[] = res?.duplicates ?? res?.matches ?? res?.similar ?? res?.items ?? []
        if (alive) {
          setSimilar(
            list
              .map((d) => ({ id: d.id ?? d.questionId, prompt: String(d.prompt ?? d.question?.prompt ?? ''), similarity: similarityPercent(d.similarity ?? d.score ?? d.percent) }))
              .filter((d) => d.prompt),
          )
        }
      } catch {
        if (alive) setSimilar([])
      } finally {
        if (alive) setDupLoading(false)
      }
    }, 700)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, courseId, questionType, question?.id])

  const changeType = (t: QuestionType) => {
    setQuestionType(t)
    if (t === 'TRUE_FALSE') setOptions(defaultTrueFalse())
    else if ((t === 'SINGLE_CHOICE' || t === 'MULTI_CHOICE') && options.length < 2) {
      setOptions([{ content: '', isCorrect: true }, { content: '', isCorrect: false }])
    } else if (t === 'SINGLE_CHOICE') {
      setOptions((o) => { let found = false; return o.map((x) => { const keep = x.isCorrect && !found; if (keep) found = true; return { ...x, isCorrect: keep } }) })
    }
  }

  const setCorrect = (idx: number) => {
    if (questionType === 'MULTI_CHOICE') setOptions((o) => o.map((x, i) => (i === idx ? { ...x, isCorrect: !x.isCorrect } : x)))
    else setOptions((o) => o.map((x, i) => ({ ...x, isCorrect: i === idx })))
  }

  const addCategory = async () => {
    const name = newCategory.trim()
    if (!name) return
    try {
      const created = await lmsFetch<{ category?: Category; id?: string }>('/api/admin/question-categories', { method: 'POST', json: { name, courseId: courseId || null } })
      await onCategoryCreated()
      const newId = created?.category?.id ?? created?.id
      if (newId) setCategoryId(newId)
      setNewCategory('')
    } catch (err) {
      setError((err as LmsApiError).message || 'Không tạo được chủ đề.')
    }
  }

  const applyAiDraft = (d: AiQuestionDraft) => {
    const t = (d.questionType as QuestionType) || 'SINGLE_CHOICE'
    setQuestionType(t)
    if (d.difficulty) setDifficulty(d.difficulty)
    setPrompt(d.prompt || '')
    if (d.points) setDefaultPoints(String(d.points))
    setExplanation(d.explanation || '')
    setAnswerKey(d.answerKey || '')
    setRubricGuide(d.rubricGuide || '')
    if (d.options && d.options.length > 0) setOptions(d.options.map((o) => ({ content: o.content, isCorrect: !!o.isCorrect })))
    else if (t === 'TRUE_FALSE') setOptions(defaultTrueFalse())
    setAiDrafted(true)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    setError('')
    if (!courseId) return setError('Hãy chọn khóa học.')
    if (!prompt.trim()) return setError('Hãy nhập nội dung câu hỏi.')
    if (choiceType) {
      if (cleanedOptions.length < 2) return setError('Cần ít nhất 2 lựa chọn.')
      if (!cleanedOptions.some((o) => o.isCorrect)) return setError('Hãy đánh dấu ít nhất một đáp án đúng.')
    }
    if (questionType === 'SHORT_ANSWER' && !answerKey.trim()) return setError('Điền khuyết cần có đáp án chuẩn (answerKey).')
    setSaving(true)
    try {
      const pts = Number(defaultPoints) || 1
      const body = {
        courseId,
        chapterId: chapterId || null,
        categoryId: categoryId || null,
        topic: topic.trim() || null,
        learningObjective: learningObjective.trim() || null,
        bloomLevel,
        questionType,
        difficulty,
        prompt: prompt.trim(),
        defaultPoints: pts,
        points: pts,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        status,
        explanation: explanation.trim() || null,
        ...(question ? { changeSummary: changeSummary.trim() || null } : {}),
        ...(aiDrafted ? { source: 'AI_DRAFT' } : {}),
        ...(choiceType ? { options: cleanedOptions.map((o) => ({ content: o.content.trim(), isCorrect: o.isCorrect })) } : {}),
        ...(questionType === 'SHORT_ANSWER' ? { answerKey: answerKey.trim() } : {}),
        ...(manualType ? { rubricGuide: rubricGuide.trim() || null } : {}),
      }
      if (question) await lmsFetch(`/api/admin/question-bank/${encodeURIComponent(question.id)}`, { method: 'PUT', json: body })
      else await lmsFetch('/api/admin/question-bank', { method: 'POST', json: body })
      await onSaved()
    } catch (err) {
      setError((err as LmsApiError).message || 'Không lưu được câu hỏi.')
    } finally {
      setSaving(false)
    }
  }

  const courseChapters = chapters.filter((c) => !c.courseId || c.courseId === courseId)
  const courseCategories = categories.filter((c) => !c.courseId || c.courseId === courseId)

  return (
    <div className={modalShell} role="dialog" aria-modal="true" aria-label="Soạn câu hỏi">
      <div className="fixed inset-0" onClick={() => !saving && onClose()} aria-hidden="true" />
      <form onSubmit={save} className={`${modalCard} max-w-3xl space-y-3`}>
        <h3 className="text-base font-bold text-[#17325C] dark:text-white">{question ? `Sửa câu hỏi${question.version ? ` (phiên bản hiện tại v${question.version})` : ''}` : 'Thêm câu hỏi mới'}</h3>
        {error && <div role="alert" className={noticeErr}>{error}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={lblCls}>Khóa học *
            <select className={`${inputCls} mt-1`} value={courseId} onChange={(e) => { setCourseId(e.target.value); setChapterId('') }} required>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className={lblCls}>Chương
            <select className={`${inputCls} mt-1`} value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">Chưa gắn chương</option>
              {courseChapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className={lblCls}>Dạng câu hỏi
            <select className={`${inputCls} mt-1`} value={questionType} onChange={(e) => changeType(e.target.value as QuestionType)}>
              {Object.entries(QUESTION_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={lblCls}>Chủ đề (danh mục)
            <select className={`${inputCls} mt-1`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Chưa phân loại</option>
              {courseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className={lblCls}>Chủ đề chi tiết (topic)
            <input className={`${inputCls} mt-1`} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="VD: Vòng lặp for" />
          </label>
          <label className={lblCls}>Mục tiêu kiến thức
            <input className={`${inputCls} mt-1`} value={learningObjective} onChange={(e) => setLearningObjective(e.target.value)} placeholder="VD: Viết được vòng lặp duyệt mảng" />
          </label>
          <label className={lblCls}>Mức độ Bloom
            <select className={`${inputCls} mt-1`} value={bloomLevel} onChange={(e) => setBloomLevel(e.target.value)}>
              {BLOOM_ORDER.map((k) => <option key={k} value={k}>{BLOOM_LABEL[k as BloomLevel]}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={lblCls}>Độ khó
              <select className={`${inputCls} mt-1`} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                {Object.entries(DIFFICULTY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className={lblCls}>Điểm mặc định
              <input type="number" min="0.25" step="0.25" className={`${inputCls} mt-1 tabular-nums`} value={defaultPoints} onChange={(e) => setDefaultPoints(e.target.value)} />
            </label>
          </div>
          <label className={lblCls}>Thẻ (phân tách dấu phẩy)
            <input className={`${inputCls} mt-1`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="loop, cơ bản, giữa kỳ" />
          </label>
          <label className={lblCls}>Trạng thái khi lưu
            <select className={`${inputCls} mt-1`} value={status} onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'PUBLISHED')}>
              <option value="DRAFT">Nháp</option>
              <option value="PUBLISHED">Đã công bố</option>
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <input className={inputCls} placeholder="Tạo chủ đề mới…" value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="Tên chủ đề mới" />
          <button type="button" className={btnGhost} onClick={() => void addCategory()}>Thêm</button>
        </div>

        {courseId && (
          <div className="flex flex-wrap items-center gap-2">
            <TeacherAiDraftButton mode="QUESTIONS" courseId={courseId} onApply={applyAiDraft} />
            {aiDrafted && <span className="text-[11px] font-semibold text-[#0A54C2] dark:text-[#8EC5FF]">Nội dung từ bản nháp AI — hãy kiểm tra trước khi lưu</span>}
          </div>
        )}

        <label className={lblCls}>Nội dung câu hỏi *
          <textarea rows={3} className={`${inputCls} mt-1`} value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
        </label>

        {(dupLoading || similar.length > 0) && (
          <div className={noticeWarn} role="status">
            <p className="flex items-center gap-2 font-bold">
              {dupLoading ? <><Spinner size={14} /> Đang kiểm tra câu tương tự…</> : `Có ${similar.length} câu tương tự trong ngân hàng — hãy xem xét trước khi lưu`}
            </p>
            {!dupLoading && (
              <ul className="mt-1.5 space-y-1">
                {similar.slice(0, 5).map((s, i) => (
                  <li key={s.id || i} className="flex items-start gap-2 min-w-0">
                    <span className="shrink-0 rounded bg-amber-200/70 dark:bg-amber-500/25 px-1.5 text-[11px] font-bold tabular-nums">{s.similarity}%</span>
                    <span className="min-w-0 break-words line-clamp-2">{s.prompt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {choiceType && (
          <fieldset className="space-y-2 min-w-0">
            <legend className="text-xs font-semibold text-[#1B2124] dark:text-slate-200">
              Lựa chọn ({questionType === 'MULTI_CHOICE' ? 'chọn nhiều đáp án đúng' : 'chọn 1 đáp án đúng'})
            </legend>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type={questionType === 'MULTI_CHOICE' ? 'checkbox' : 'radio'}
                  name="bank-correct"
                  checked={opt.isCorrect}
                  onChange={() => setCorrect(idx)}
                  aria-label={`Đáp án ${String.fromCharCode(65 + idx)} đúng`}
                />
                <input
                  className={inputCls}
                  value={opt.content}
                  readOnly={questionType === 'TRUE_FALSE'}
                  onChange={(e) => setOptions((o) => o.map((x, i) => (i === idx ? { ...x, content: e.target.value } : x)))}
                  placeholder={`Đáp án ${String.fromCharCode(65 + idx)}`}
                />
                {questionType !== 'TRUE_FALSE' && options.length > 2 && (
                  <button type="button" aria-label="Xóa lựa chọn" className="h-8 w-8 shrink-0 rounded-lg border border-[#DBE6EB] dark:border-white/15" onClick={() => setOptions((o) => o.filter((_, i) => i !== idx))}>
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>
            ))}
            {questionType !== 'TRUE_FALSE' && options.length < 8 && (
              <button type="button" className="text-xs font-bold text-[#0A54C2] dark:text-sky-300" onClick={() => setOptions((o) => [...o, { content: '', isCorrect: false }])}>+ Thêm lựa chọn</button>
            )}
          </fieldset>
        )}

        {questionType === 'SHORT_ANSWER' && (
          <label className={lblCls}>Đáp án chuẩn (answerKey) *
            <input className={`${inputCls} mt-1`} value={answerKey} onChange={(e) => setAnswerKey(e.target.value)} />
            <span className="mt-1 block text-[11px] font-normal text-[#5f6b7e] dark:text-slate-400">So khớp không phân biệt hoa thường và khoảng trắng.</span>
          </label>
        )}

        {manualType && (
          <label className={lblCls}>Hướng dẫn chấm / Rubric (rubricGuide)
            <textarea rows={3} className={`${inputCls} mt-1`} value={rubricGuide} onChange={(e) => setRubricGuide(e.target.value)} placeholder="Ý chính cần có, thang điểm gợi ý…" />
            <span className="mt-1 block text-[11px] font-normal text-[#B45309] dark:text-amber-300">Câu này cần giảng viên chấm thủ công sau khi học viên nộp.</span>
          </label>
        )}

        <label className={lblCls}>Lời giải thích (hiện sau khi công bố)
          <textarea rows={2} className={`${inputCls} mt-1`} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </label>

        {question && (
          <label className={lblCls}>Tóm tắt thay đổi
            <input className={`${inputCls} mt-1`} value={changeSummary} onChange={(e) => setChangeSummary(e.target.value)} placeholder="VD: Sửa lại đáp án C cho rõ nghĩa" />
            {question.status === 'PUBLISHED' && <span className="mt-1 block text-[11px] font-normal text-[#5f6b7e] dark:text-slate-400">Lưu sẽ tạo phiên bản mới; đề đã công bố giữ bản chụp cũ.</span>}
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-[#EBF2F5] dark:border-white/10">
          <button type="button" className={btnGhost} onClick={onClose}>Hủy</button>
          <button type="submit" disabled={saving} className={`${btnPrimary} inline-flex items-center gap-2`}>
            {saving ? <><Spinner size={14} />Đang lưu...</> : 'Lưu câu hỏi'}
          </button>
        </div>
      </form>
    </div>
  )
}
