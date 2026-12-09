'use client'

import React, { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRole } from '@/context/RoleContext'
import { useCourses } from '@/hooks/useCourses'
import PaginationControls from '@/components/PaginationControls'
import { useDebouncedSearch, usePaginatedList } from '@/hooks/usePaginatedList'

export interface StudyDocumentItem {
  id: string
  title: string
  category: string
  courseId?: string | null
  courseTitle?: string | null
  description?: string | null
  fileUrl: string
  fileType: string
  accessLevel: 'PUBLIC' | 'STUDENT'
  authorId?: string | null
  authorName: string
  downloads: number
  locked?: boolean
  createdAt: string
}

const PAGE_SIZE = 12

const CATEGORIES = [
  'Tất cả',
  'Giáo trình',
  'Slide bài giảng',
  'Bài tập thực hành',
  'Tài liệu tham khảo',
  'Biểu mẫu',
] as const

const FILE_TYPES = [
  { value: 'PDF', label: 'PDF', icon: 'picture_as_pdf', color: 'text-red-600 bg-red-50 dark:bg-red-500/15 dark:text-red-300' },
  { value: 'SLIDE', label: 'Slide', icon: 'slideshow', color: 'text-amber-700 bg-amber-50 dark:bg-amber-500/15 dark:text-amber-300' },
  { value: 'DOC', label: 'Tài liệu', icon: 'description', color: 'text-blue-700 bg-blue-50 dark:bg-blue-500/15 dark:text-blue-300' },
  { value: 'SHEET', label: 'Bảng tính', icon: 'table_chart', color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300' },
  { value: 'VIDEO', label: 'Video', icon: 'smart_display', color: 'text-purple-700 bg-purple-50 dark:bg-purple-500/15 dark:text-purple-300' },
  { value: 'LINK', label: 'Liên kết', icon: 'link', color: 'text-slate-700 bg-slate-100 dark:bg-slate-800 dark:text-slate-300' },
] as const

export default function StudyDocumentsHub({ mode = 'public' }: { mode?: 'public' | 'dashboard' }) {
  const { user, role } = useRole()
  const { courses } = useCourses()

  const canPublish = role === 'ADMIN' || role === 'INSTRUCTOR'

  const [page, setPage] = useState(1)
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả')
  const [selectedCourseId, setSelectedCourseId] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // Modal state for publishing / editing
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState<StudyDocumentItem | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formCategory, setFormCategory] = useState('Giáo trình')
  const [formCourseId, setFormCourseId] = useState('')
  const [formFileType, setFormFileType] = useState('PDF')
  const [formFileUrl, setFormFileUrl] = useState('')
  const [formAccessLevel, setFormAccessLevel] = useState<'PUBLIC' | 'STUDENT'>('PUBLIC')
  const [formDescription, setFormDescription] = useState('')
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const q = useDebouncedSearch(searchQuery)
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE), q })
  if (selectedCategory !== 'Tất cả') params.set('category', selectedCategory)
  if (selectedCourseId !== 'ALL') params.set('courseId', selectedCourseId)

  const filterLegacyDocuments = useCallback((items: StudyDocumentItem[]) => {
    const search = q.toLocaleLowerCase('vi')
    return items.filter(doc =>
      (selectedCategory === 'Tất cả' || doc.category === selectedCategory) &&
      (selectedCourseId === 'ALL' || doc.courseId === selectedCourseId) &&
      (!search || [doc.title, doc.description, doc.authorName, doc.courseTitle].some(
        value => value?.toLocaleLowerCase('vi').includes(search),
      )),
    )
  }, [q, selectedCategory, selectedCourseId])
  const { result, loading, error, refresh, setResult } = usePaginatedList(
    '/api/documents?' + params, page, PAGE_SIZE, filterLegacyDocuments, setPage, user?.id,
  )
  const docs = result?.items ?? []
  const hasFilters = Boolean(q || selectedCategory !== 'Tất cả' || selectedCourseId !== 'ALL')

  const openCreateModal = () => {
    setEditingDoc(null)
    setFormTitle('')
    setFormCategory('Giáo trình')
    setFormCourseId('')
    setFormFileType('PDF')
    setFormFileUrl('')
    setFormAccessLevel('PUBLIC')
    setFormDescription('')
    setFormError('')
    setIsModalOpen(true)
  }

  const openEditModal = (doc: StudyDocumentItem) => {
    setEditingDoc(doc)
    setFormTitle(doc.title)
    setFormCategory(doc.category || 'Giáo trình')
    setFormCourseId(doc.courseId || '')
    setFormFileType(doc.fileType || 'PDF')
    setFormFileUrl(doc.fileUrl || '')
    setFormAccessLevel(doc.accessLevel === 'STUDENT' ? 'STUDENT' : 'PUBLIC')
    setFormDescription(doc.description || '')
    setFormError('')
    setIsModalOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    if (!formTitle.trim()) {
      setFormError('Vui lòng nhập tên tài liệu.')
      return
    }
    if (!formFileUrl.trim()) {
      setFormError('Vui lòng dán đường dẫn tài liệu (Google Drive, PDF, Docs, Slide...).')
      return
    }

    const token = localStorage.getItem('tq_token')
    if (!token) {
      setFormError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      return
    }

    setIsSaving(true)
    try {
      const url = editingDoc ? `/api/documents/${editingDoc.id}` : '/api/documents'
      const method = editingDoc ? 'PUT' : 'POST'
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: formTitle.trim(),
          category: formCategory,
          courseId: formCourseId || null,
          fileType: formFileType,
          fileUrl: formFileUrl.trim(),
          accessLevel: formAccessLevel,
          description: formDescription.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.error || 'Không thể lưu tài liệu.')
        return
      }
      setIsModalOpen(false)
      refresh()
    } catch {
      setFormError('Lỗi kết nối tới máy chủ.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (doc: StudyDocumentItem) => {
    if (!confirm(`Xóa tài liệu "${doc.title}"?`)) return
    const token = localStorage.getItem('tq_token')
    if (!token) return
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) {
        refresh()
      }
    } catch (err) {
      console.error(err)
    }
  }

  const handleOpenDocument = async (doc: StudyDocumentItem) => {
    if (doc.locked) return
    const token = typeof window !== 'undefined' ? localStorage.getItem('tq_token') : null
    const headers: Record<string, string> = {}
    if (token) headers.Authorization = `Bearer ${token}`

    try {
      const res = await fetch(`/api/documents/${doc.id}/download`, {
        method: 'POST',
        headers,
      })
      if (res.ok) {
        const data = await res.json()
        setResult(prev => prev && {
          ...prev,
          items: prev.items.map(item => item.id === doc.id ? { ...item, downloads: data.downloads } : item),
        })
        const targetUrl = data.fileUrl || doc.fileUrl
        if (targetUrl) window.open(targetUrl, '_blank', 'noopener,noreferrer')
        return
      }
    } catch {
      // Fallback to direct open
    }
    if (doc.fileUrl) window.open(doc.fileUrl, '_blank', 'noopener,noreferrer')
  }

  const getFileMeta = (type: string) => {
    return FILE_TYPES.find((f) => f.value === type) || FILE_TYPES[0]
  }

  const canModifyDoc = (doc: StudyDocumentItem) => {
    if (role === 'ADMIN') return true
    if (role === 'INSTRUCTOR' && (!doc.authorId || doc.authorId === user?.id)) return true
    return false
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#0F172A] text-white border border-slate-800 p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold">
            <span className="material-symbols-outlined text-[15px]">menu_book</span>
            Thư viện Học liệu · Trung tâm Đào tạo TQ
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
            Tài liệu học tập &amp; Giáo trình lớp học
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Tổng hợp giáo trình, slide bài giảng, bài tập thực hành và biểu mẫu do giảng viên trực tiếp biên soạn cho học viên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {canPublish ? (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold shadow-lg transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">upload_file</span>
              Đăng tài liệu mới
            </button>
          ) : !user ? (
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">login</span>
              Đăng nhập để xem tài liệu nội bộ
            </Link>
          ) : null}

          {mode === 'public' && (
            <Link
              href="/academy"
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">calendar_month</span>
              Xem lịch học
            </Link>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => { setSelectedCategory(cat); setPage(1) }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {courses.length > 0 && (
            <select
              value={selectedCourseId}
              onChange={(e) => { setSelectedCourseId(e.target.value); setPage(1) }}
              className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            >
              <option value="ALL">Tất cả lớp học</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}

          <div className="relative sm:w-64">
            <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
              placeholder="Tìm tên tài liệu, giảng viên..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* Document Grid */}
      {loading && docs.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <p role="alert" className="py-12 text-center text-slate-600 dark:text-slate-300">
          Không thể tải tài liệu. <button onClick={refresh} className="underline">Thử lại</button>
        </p>
      ) : docs.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
          <span className="material-symbols-outlined text-5xl text-slate-400">folder_open</span>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {hasFilters ? 'Không tìm thấy tài liệu phù hợp' : 'Chưa có tài liệu nào được đăng'}
          </h3>
          {!hasFilters && <p className="text-sm text-slate-500 max-w-md mx-auto">
            {canPublish
              ? 'Giảng viên và Phòng Đào tạo có thể đăng giáo trình, slide bài giảng hoặc bài tập thực hành ngay để học viên tải về.'
              : 'Tài liệu bài giảng mới sẽ được giảng viên cập nhật tại đây ngay khi lớp khai giảng.'}
          </p>}
          {!hasFilters && canPublish && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 text-white text-sm font-bold transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">upload_file</span>
              Đăng tài liệu đầu tiên
            </button>
          )}
        </div>
      ) : (
        <div aria-busy={loading} className={'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 transition-opacity ' + (loading ? 'opacity-60' : '')}>
          {docs.map((doc) => {
            const fileMeta = getFileMeta(doc.fileType)
            return (
              <div
                key={doc.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-blue-500/40 hover:shadow-md transition-all"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${fileMeta.color}`}>
                      <span className="material-symbols-outlined text-[21px]">{fileMeta.icon}</span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                        {doc.category}
                      </span>
                      {doc.accessLevel === 'STUDENT' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
                          <span className="material-symbols-outlined text-[12px]">lock</span>
                          Học viên
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {doc.title}
                    </h3>
                    {doc.courseTitle && (
                      <div className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400">
                        <span className="material-symbols-outlined text-[14px]">school</span>
                        <span className="truncate">{doc.courseTitle}</span>
                      </div>
                    )}
                    {doc.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                        {doc.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">Đăng bởi: <strong className="text-slate-700 dark:text-slate-300">{doc.authorName}</strong></span>
                    <span className="shrink-0">{doc.downloads} lượt xem</span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {doc.locked ? (
                      <Link
                        href="/login"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold transition-colors"
                      >
                        <span className="material-symbols-outlined text-[15px]">lock_open</span>
                        Đăng nhập để mở
                      </Link>
                    ) : (
                      <button
                        onClick={() => handleOpenDocument(doc)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                        Xem / Tải {fileMeta.label}
                      </button>
                    )}

                    {canModifyDoc(doc) && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEditModal(doc)}
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
                          title="Chỉnh sửa"
                        >
                          <span className="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button
                          onClick={() => handleDelete(doc)}
                          className="w-8 h-8 rounded-lg border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-500/15 flex items-center justify-center text-red-600 dark:text-red-400"
                          title="Xóa tài liệu"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {!error && <PaginationControls result={result} onPageChange={setPage} busy={loading} />}

      {/* Publish / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {editingDoc ? 'Cập nhật tài liệu học tập' : 'Đăng tài liệu cho học viên'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tài liệu sẽ hiển thị ngay trong Thư viện Học liệu và lớp học tương ứng.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tên tài liệu *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ví dụ: Giáo trình thực hành buổi 1 — Thiết lập chiến dịch cơ bản"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Danh mục
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  >
                    {CATEGORIES.filter((c) => c !== 'Tất cả').map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Định dạng tài liệu
                  </label>
                  <select
                    value={formFileType}
                    onChange={(e) => setFormFileType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  >
                    {FILE_TYPES.map((ft) => (
                      <option key={ft.value} value={ft.value}>
                        {ft.label} ({ft.value})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Gắn với lớp học (tùy chọn)
                  </label>
                  <select
                    value={formCourseId}
                    onChange={(e) => setFormCourseId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="">Tài liệu chung toàn trung tâm</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Phạm vi truy cập
                  </label>
                  <select
                    value={formAccessLevel}
                    onChange={(e) => setFormAccessLevel(e.target.value as 'PUBLIC' | 'STUDENT')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="PUBLIC">Công khai (ai cũng xem được)</option>
                    <option value="STUDENT">Nội bộ học viên (cần đăng nhập)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Đường dẫn tài liệu (PDF / Google Drive / Slide / Docs) *
                </label>
                <input
                  type="url"
                  value={formFileUrl}
                  onChange={(e) => setFormFileUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tóm tắt nội dung
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ghi chú ngắn giúp học viên biết tài liệu này dùng cho buổi học nào..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-bold transition-colors disabled:opacity-50"
                >
                  {isSaving ? 'Đang lưu...' : editingDoc ? 'Lưu thay đổi' : 'Đăng tài liệu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
