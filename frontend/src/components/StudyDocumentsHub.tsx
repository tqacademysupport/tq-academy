'use client'

import React, { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRole } from '@/context/RoleContext'
import { usePublicUiCms } from '@/hooks/usePublicUiCms'
import '@/components/store/store.css'
import { useCourses } from '@/hooks/useCourses'
import { teachableCourses } from '@/lib/teachableCourses'
import { publicCourseTitle } from '@/lib/publicCourseTitle'
import PaginationControls from '@/components/PaginationControls'
import { useDebouncedSearch, usePaginatedList } from '@/hooks/usePaginatedList'

export interface StudyDocumentItem {
  id: string
  title: string
  category: string
  courseId?: string | null
  courseTitle?: string | null
  scheduleId?: string | null
  scheduleName?: string | null
  scheduleCode?: string | null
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
  { value: 'Tất cả', label: 'Tất cả' },
  { value: 'Giáo trình', label: 'Giáo trình' },
  { value: 'Slide bài giảng', label: 'Slide bài giảng' },
  { value: 'Bài tập thực hành', label: 'Bài tập' },
  { value: 'Tài liệu tham khảo', label: 'Tham khảo' },
  { value: 'Biểu mẫu', label: 'Biểu mẫu' },
] as const

const FILE_TYPES = [
  { value: 'PDF', label: 'PDF', icon: 'picture_as_pdf' },
  { value: 'SLIDE', label: 'Slide', icon: 'co_present' },
  { value: 'DOC', label: 'Tài liệu', icon: 'description' },
  { value: 'SHEET', label: 'Bảng tính', icon: 'table_chart' },
  { value: 'VIDEO', label: 'Video', icon: 'smart_display' },
  { value: 'LINK', label: 'Học liệu số', icon: 'menu_book' },
] as const

interface CategoryVisual {
  icon: string
  accentBar: string
  iconBox: string
  codeLabel: string
}

function getCategoryVisual(category: string, fileType: string): CategoryVisual {
  const cat = (category || '').toLowerCase()
  if (cat.includes('slide')) {
    return {
      icon: 'co_present',
      accentBar: 'bg-[#0284C7]',
      iconBox: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-500/30',
      codeLabel: 'Slide bài giảng',
    }
  }
  if (cat.includes('bài tập')) {
    return {
      icon: 'assignment_turned_in',
      accentBar: 'bg-[#19864C]',
      iconBox: 'bg-[#EFF8F3] text-[#166534] border-[#CBEAD7] dark:bg-[#13291E] dark:text-[#6EE7B7] dark:border-[#19864C]/30',
      codeLabel: 'Bài tập thực hành',
    }
  }
  if (cat.includes('biểu mẫu')) {
    return {
      icon: 'fact_check',
      accentBar: 'bg-[#0F766E]',
      iconBox: 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1] dark:bg-[#112726] dark:text-[#5EEAD4] dark:border-[#0F766E]/30',
      codeLabel: 'Biểu mẫu thực chiến',
    }
  }
  if (cat.includes('tham khảo')) {
    return {
      icon: 'library_books',
      accentBar: 'bg-[#3730A3]',
      iconBox: 'bg-[#EEF2FF] text-[#3730A3] border-[#C7D2FE] dark:bg-[#1A1B36] dark:text-[#A5B4FC] dark:border-[#4F46E5]/30',
      codeLabel: 'Tài liệu tham khảo',
    }
  }
  // Default: Giáo trình
  const fallbackIcon =
    fileType === 'PDF'
      ? 'picture_as_pdf'
      : fileType === 'VIDEO'
      ? 'smart_display'
      : fileType === 'SHEET'
      ? 'table_chart'
      : 'menu_book'
  return {
    icon: fallbackIcon,
    accentBar: 'bg-primary',
    iconBox: 'bg-[#F1F5F9] text-on-surface border-[#CBD5E1] dark:bg-[#162234] dark:text-[#93C5FD] dark:border-white/15',
    codeLabel: category || 'Giáo trình',
  }
}

export default function StudyDocumentsHub({ mode = 'public' }: { mode?: 'public' | 'dashboard' }) {
  const { user, role } = useRole()
  const { cms } = usePublicUiCms()
  const { courses } = useCourses()

  const canPublish = role === 'ADMIN' || role === 'INSTRUCTOR'
  const publishCourses = teachableCourses(courses, role, user?.id)

  const [page, setPage] = useState(1)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectedCategory, setSelectedCategory] = useState<string>('Tất cả')
  const [selectedCourseId, setSelectedCourseId] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // Modal state for publishing / editing
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingDoc, setEditingDoc] = useState<StudyDocumentItem | null>(null)
  const [formTitle, setFormTitle] = useState('')
  const [formCategory, setFormCategory] = useState('Giáo trình')
  const [formCourseId, setFormCourseId] = useState('')
  const [formScheduleId, setFormScheduleId] = useState('')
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

  const filterLegacyDocuments = useCallback(
    (items: StudyDocumentItem[]) => {
      const search = q.toLocaleLowerCase('vi')
      return items.filter(
        (doc) =>
          (selectedCategory === 'Tất cả' || doc.category === selectedCategory) &&
          (selectedCourseId === 'ALL' || doc.courseId === selectedCourseId) &&
          (!search ||
            [doc.title, doc.description, doc.authorName, doc.courseTitle].some((value) =>
              value?.toLocaleLowerCase('vi').includes(search)
            ))
      )
    },
    [q, selectedCategory, selectedCourseId]
  )

  const { result, loading, error, refresh, setResult } = usePaginatedList(
    '/api/documents?' + params,
    page,
    PAGE_SIZE,
    filterLegacyDocuments,
    setPage,
    user?.id
  )
  const docs = result?.items ?? []
  const totalDocs = result?.total ?? docs.length
  const hasFilters = Boolean(q || selectedCategory !== 'Tất cả' || selectedCourseId !== 'ALL')

  const openCreateModal = () => {
    setEditingDoc(null)
    setFormTitle('')
    setFormCategory('Giáo trình')
    setFormCourseId('')
    setFormScheduleId('')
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
    setFormScheduleId(doc.scheduleId || '')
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
          scheduleId: formCourseId ? (formScheduleId || null) : null,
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
        setResult(
          (prev) =>
            prev && {
              ...prev,
              items: prev.items.map((item) =>
                item.id === doc.id ? { ...item, downloads: data.downloads } : item
              ),
            }
        )
        const targetUrl = data.fileUrl || doc.fileUrl
        if (targetUrl) window.open(targetUrl, '_blank', 'noopener,noreferrer')
        return
      }
      if (res.status === 401 || res.status === 403) {
        const data = await res.json().catch(() => ({}))
        alert(data.error || 'Bạn không có quyền mở tài liệu này.')
        refresh()
        return
      }
    } catch {
      // Fallback to direct open
    }
    if (doc.fileUrl) window.open(doc.fileUrl, '_blank', 'noopener,noreferrer')
  }

  const canModifyDoc = (doc: StudyDocumentItem) => {
    if (role === 'ADMIN') return true
    if (role === 'INSTRUCTOR' && doc.authorId === user?.id) return true
    return false
  }

  return (
    <div className="space-y-6">
      {/* Compact Dashboard Header (the public page renders its own heading) */}
      {mode === 'dashboard' && (
        <div className="rounded-xl border border-outline-variant dark:border-white/10 bg-white dark:bg-[#111822] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-bold text-on-surface dark:text-white">
              Thư viện Học liệu Lớp học
            </h1>
            <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-400">
              Toàn bộ giáo trình, slide thuyết giảng và bài tập thực hành dành cho học viên chính thức.
            </p>
          </div>
          {canPublish && (
            <button
              type="button"
              onClick={openCreateModal}
              style={{ color: '#FFFFFF' }}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary hover:bg-[#183B68] text-white text-xs font-semibold transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]">upload_file</span>
              Đăng tài liệu mới
            </button>
          )}
        </div>
      )}

      {mode === 'public' ? (
        <div className="tqs">
          <div className="tqs-section-head">
            <div>
              <h1>{cms.documentsBannerTitle || 'Thư viện tài liệu'}</h1>
              <p>Giáo trình, slide bài giảng và bài tập theo từng khóa học.</p>
            </div>
            {canPublish && (
              <button type="button" className="tqs-btn green" onClick={openCreateModal}>Đăng tài liệu</button>
            )}
          </div>

          <div className="tqs-tabs" role="group" aria-label="Phân loại tài liệu">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.value}
                type="button"
                aria-pressed={selectedCategory === cat.value}
                onClick={() => { setSelectedCategory(cat.value); setPage(1) }}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="tqs-searchbar">
            <input
              type="search"
              className="tqs-field"
              aria-label="Tìm tài liệu"
              placeholder="Tìm giáo trình, bài tập…"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
            />
            {courses.length > 0 && (
              <select
                className="tqs-field"
                aria-label="Lọc theo học phần"
                value={selectedCourseId}
                onChange={(e) => { setSelectedCourseId(e.target.value); setPage(1) }}
              >
                <option value="ALL">Tất cả học phần</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{publicCourseTitle(c.title)}</option>
                ))}
              </select>
            )}
          </div>

          {!loading && !error && docs.length > 0 && (
            <p className="tqs-muted tqs-count" role="status">
              {totalDocs} tài liệu
              {!user && (
                <>
                  {' · Học viên đã ghi danh? '}
                  <Link href="/login?redirect=/documents" className="tqs-link">Đăng nhập để mở tài liệu nội bộ</Link>
                </>
              )}
            </p>
          )}

          {loading && docs.length === 0 ? (
            <div className="tqs-empty tqs-section" role="status">Đang tải tài liệu…</div>
          ) : error ? (
            <div className="tqs-empty tqs-section" role="alert">
              Không thể tải thư viện tài liệu.
              <div className="tqs-actions">
                <button type="button" className="tqs-btn secondary" onClick={refresh}>Thử lại</button>
              </div>
            </div>
          ) : docs.length === 0 ? (
            <div className="tqs-empty tqs-section">
              {hasFilters ? 'Không tìm thấy tài liệu phù hợp.' : 'Chưa có tài liệu nào được đăng.'}
              {hasFilters && (
                <div className="tqs-actions">
                  <button
                    type="button"
                    className="tqs-btn secondary"
                    onClick={() => { setSelectedCategory('Tất cả'); setSelectedCourseId('ALL'); setSearchQuery(''); setPage(1) }}
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="tqs-grid tqs-docs" aria-busy={loading}>
              {docs.map((doc) => (
                <article key={doc.id} className="tqs-card">
                  <div className="tqs-card-body">
                    <span className="tqs-pill">{getCategoryVisual(doc.category, doc.fileType).codeLabel}</span>
                    <h3>{doc.title}</h3>
                    {doc.courseTitle && <p className="tqs-muted">{publicCourseTitle(doc.courseTitle)}</p>}
                    {doc.description && <p className="tqs-muted line-clamp-2">{doc.description}</p>}
                    <p className="tqs-muted">
                      GV. {doc.authorName}
                      {doc.downloads > 0 ? ` · ${doc.downloads} lượt mở` : ''}
                      {doc.accessLevel === 'STUDENT' ? ' · Dành cho học viên' : ' · Đọc tự do'}
                    </p>
                    <div className="tqs-card-price">
                      {doc.locked && user ? (
                        <span className="tqs-muted">Chỉ dành cho học viên đã ghi danh</span>
                      ) : doc.locked ? (
                        <Link href="/login?redirect=/documents" className="tqs-btn secondary small">Đăng nhập</Link>
                      ) : (
                        <button type="button" className="tqs-btn green small" onClick={() => handleOpenDocument(doc)}>
                          Mở tài liệu
                        </button>
                      )}
                      {canModifyDoc(doc) && (
                        <span className="inline-flex gap-2">
                          <button type="button" className="tqs-btn secondary small" onClick={() => openEditModal(doc)}>Sửa</button>
                          <button type="button" className="tqs-btn secondary small" onClick={() => handleDelete(doc)}>Xóa</button>
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Unified Architectural Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] p-2.5 sm:px-3.5 sm:py-3 shadow-[0_2px_12px_rgba(15,41,66,0.03)] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Category Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 xl:pb-0">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.value
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.value)
                  setPage(1)
                }}
                aria-pressed={active}
                style={active ? { color: '#FFFFFF' } : undefined}
                className={`shrink-0 px-3 py-1.5 rounded-lg text-xs transition-all whitespace-nowrap ${
                  active
                    ? 'bg-primary text-white font-semibold shadow-2xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-primary dark:hover:text-white font-medium'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Right Controls: Course Filter, Search, View Switcher, Action */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {courses.length > 0 && (
            <select
              aria-label="Lọc theo học phần"
              value={selectedCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value)
                setPage(1)
              }}
              className="h-9 min-w-0 max-w-[200px] px-3 rounded-lg bg-slate-50 dark:bg-[#0D1522] border border-slate-200 dark:border-white/15 text-xs font-medium text-[#0F2942] dark:text-slate-100 focus:border-primary focus:bg-white focus:outline-none"
            >
              <option value="ALL">Tất cả học phần</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 sm:flex-none sm:w-52">
            <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              aria-label="Tìm tài liệu"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Tìm giáo trình, bài tập..."
              className="h-9 w-full pl-8 pr-3 rounded-lg bg-slate-50 dark:bg-[#0D1522] border border-slate-200 dark:border-white/15 text-xs text-[#0F2942] dark:text-slate-100 placeholder:text-slate-400 focus:border-primary focus:bg-white focus:outline-none"
            />
          </div>

          {/* Grid / Index View Toggle */}
          <div
            className="hidden sm:inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#0D1522] p-0.5 h-9"
            role="group"
            aria-label="Chế độ hiển thị"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              title="Dạng thẻ học liệu"
              className={`h-7 w-8 inline-flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-[#1A2639] text-on-surface dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-primary dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">grid_view</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              title="Dạng bảng mục lục"
              className={`h-7 w-8 inline-flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-[#1A2639] text-on-surface dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-primary dark:hover:text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">view_list</span>
            </button>
          </div>

        </div>
      </div>

      {/* Subtle Context Summary Line */}
      {!loading && !error && docs.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-0.5">
          <span>
            Hiển thị <strong className="text-[#0F2942] dark:text-white">{docs.length}</strong>
            {totalDocs > docs.length ? ` / ${totalDocs}` : ''} học liệu chính thức
            {selectedCategory !== 'Tất cả' ? ` · mục ${selectedCategory}` : ''}
          </span>
        </div>
      )}

      {/* Document Display */}
      {loading && docs.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-52 rounded-xl bg-white dark:bg-[#181614] border border-[#E6DFD3] dark:border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/70 dark:bg-rose-950/30 dark:border-rose-900/50 py-10 px-6 text-center text-sm text-rose-800 dark:text-rose-200"
        >
          Không thể tải thư viện học liệu.{' '}
          <button type="button" onClick={refresh} className="underline font-semibold ml-1">
            Thử lại
          </button>
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#181614] border border-[#E6DFD3] dark:border-white/10 p-12 text-center space-y-3">
          <span className="inline-flex size-12 items-center justify-center rounded-full bg-[#FAF7F2] dark:bg-white/5 text-[#9A8F7E]">
            <span className="material-symbols-outlined text-2xl">folder_open</span>
          </span>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-on-surface dark:text-white">
              {hasFilters ? 'Không tìm thấy học liệu phù hợp' : 'Chưa có học liệu nào được đăng'}
            </h3>
            {hasFilters && (
              <p className="text-xs text-[#6E6A63] dark:text-slate-400">
                Thử đổi bộ lọc học phần hoặc xóa từ khóa tìm kiếm để xem toàn bộ thư viện.
              </p>
            )}
          </div>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('Tất cả')
                setSelectedCourseId('ALL')
                setSearchQuery('')
                setPage(1)
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg border border-[#D6CEBF] text-xs font-semibold text-on-surface dark:text-white hover:border-[#B88E2F]"
            >
              Xóa bộ lọc
            </button>
          ) : (
            canPublish && (
              <button
                type="button"
                onClick={openCreateModal}
                style={{ color: '#FFFFFF' }}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary hover:bg-[#183B68] text-white text-xs font-semibold transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                Đăng học liệu đầu tiên
              </button>
            )
          )}
        </div>
      ) : viewMode === 'list' ? (
        /* Structured University Syllabus Table View */
        <div
          aria-busy={loading}
          className={`overflow-hidden rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] shadow-[0_2px_12px_rgba(15,41,66,0.03)] transition-opacity ${
            loading ? 'opacity-60' : ''
          }`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1522] text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3.5">Học liệu &amp; Tóm tắt</th>
                  <th className="px-4 py-3.5">Học phần</th>
                  <th className="px-4 py-3.5">Phân loại</th>
                  <th className="px-4 py-3.5">Truy cập</th>
                  <th className="px-5 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/10 text-sm">
                {docs.map((doc) => {
                  const visual = getCategoryVisual(doc.category, doc.fileType)
                  const displayCourse = doc.courseTitle
                    ? doc.courseTitle
                    : 'Tài liệu chung'

                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-[#FAF8F4]/80 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="px-5 py-4 max-w-md">
                        <div className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${visual.iconBox}`}
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              {visual.icon}
                            </span>
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-on-surface dark:text-white leading-snug">
                              {doc.title}
                            </div>
                            {doc.description && (
                              <p className="mt-0.5 mb-0 text-xs text-[#6E6A63] dark:text-slate-400 line-clamp-1">
                                {doc.description}
                              </p>
                            )}
                            <div className="mt-1 text-[11px] text-[#8C857B]">
                              GV. {doc.authorName}
                              {doc.downloads > 0 ? ` · ${doc.downloads} lượt mở` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs font-medium text-[#3A3A3A] dark:text-slate-300 whitespace-nowrap">
                        {displayCourse}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="text-xs font-semibold text-[#57534E] dark:text-slate-300">
                          {visual.codeLabel}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        {doc.accessLevel === 'STUDENT' ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#EAD7B3] bg-[#FFF8EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#9A7320]">
                            <span className="material-symbols-outlined text-[12px]">lock</span>
                            Học viên
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#CBEAD7] bg-[#EFF8F3] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                            Đọc tự do
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {doc.locked && user ? (
                            <span className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-dashed border-[#D5CCBC] dark:border-white/15 text-[#6E6A63] dark:text-slate-400 text-xs font-semibold">
                              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">lock</span>
                              Chỉ dành cho học viên đã ghi danh
                            </span>
                          ) : doc.locked ? (
                            <Link
                              href="/login?redirect=/documents"
                              className="inline-flex items-center gap-1 h-8 px-3 rounded-md border border-[#D5CCBC] dark:border-white/15 bg-white dark:bg-transparent text-on-surface dark:text-slate-200 hover:border-[#B88E2F] hover:text-[#9A7320] text-xs font-semibold transition-colors no-underline"
                            >
                              <span className="material-symbols-outlined text-[14px]">lock_open</span>
                              Đăng nhập
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenDocument(doc)}
                              style={{ color: '#FFFFFF' }}
                              className="inline-flex items-center gap-1 h-8 px-3.5 rounded-md bg-primary hover:bg-[#183B68] text-white text-xs font-semibold transition-colors"
                            >
                              Mở tài liệu
                              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                                arrow_outward
                              </span>
                            </button>
                          )}
                          {canModifyDoc(doc) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(doc)}
                                className="size-8 rounded-md border border-[#E2DACB] dark:border-white/15 hover:bg-[#FAF7F2] dark:hover:bg-white/10 inline-flex items-center justify-center text-[#57534E] dark:text-slate-300"
                                title="Chỉnh sửa"
                              >
                                <span className="material-symbols-outlined text-[15px]">edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(doc)}
                                className="size-8 rounded-md border border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center text-rose-600 dark:text-rose-400"
                                title="Xóa"
                              >
                                <span className="material-symbols-outlined text-[15px]">delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Editorial Academic Folio Card Grid */
        <div
          aria-busy={loading}
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 transition-opacity duration-150 ease-out motion-reduce:transition-none ${
            loading ? 'opacity-60' : ''
          }`}
        >
          {docs.map((doc) => {
            const visual = getCategoryVisual(doc.category, doc.fileType)
            const displayCourse = doc.courseTitle
              ? doc.courseTitle
              : null

            return (
              <article
                key={doc.id}
                className="group relative overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#131C2B] flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[0_14px_28px_-8px_rgba(15,41,66,0.1)]"
              >
                {/* Top Category Spine Accent */}
                <div className={`h-[3px] w-full ${visual.accentBar}`} />

                <div className="p-5 pb-4 space-y-3">
                  {/* Top Meta Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${visual.iconBox}`}
                      >
                        <span className="material-symbols-outlined text-[17px]">{visual.icon}</span>
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {visual.codeLabel}
                      </span>
                    </div>

                    {doc.accessLevel === 'STUDENT' ? (
                      <span className="inline-flex items-center gap-1 shrink-0 rounded-md border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-on-surface dark:text-slate-200">
                        <span className="material-symbols-outlined text-[12px]">lock</span>
                        Học viên
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 shrink-0 rounded-md border border-[#CBEAD7] dark:border-[#19864C]/35 bg-[#EFF8F3] dark:bg-[#13291E] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534] dark:text-[#6EE7B7]">
                        Đọc tự do
                      </span>
                    )}
                  </div>

                  {/* Course Eyebrow + Document Title + Summary */}
                  <div className="space-y-1.5">
                    {displayCourse && (
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#19864C] dark:text-primary">
                        <span className="material-symbols-outlined text-[14px] shrink-0">school</span>
                        <span className="truncate">{displayCourse}</span>
                      </div>
                    )}

                    <h3 className="mb-0 text-[15.5px] sm:text-[16px] font-bold text-[#0F2942] dark:text-white leading-[1.38] line-clamp-2 group-hover:text-[#19864C] transition-colors">
                      {doc.title}
                    </h3>

                    {doc.description && (
                      <p className="mb-0 pt-0.5 text-[13px] leading-[1.6] text-slate-600 dark:text-slate-400 line-clamp-2">
                        {doc.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Editorial Footer Bar */}
                <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-white/[0.02] border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div className="min-w-0 text-xs text-slate-500 dark:text-slate-400 truncate">
                    <span>GV. </span>
                    <strong className="font-semibold text-[#0F2942] dark:text-slate-200">
                      {doc.authorName}
                    </strong>
                    {doc.downloads > 0 && (
                      <span className="text-slate-400"> · {doc.downloads} lượt mở</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 ml-auto">
                    {doc.locked && user ? (
                      <span className="inline-flex items-center gap-1 min-h-8 px-3 py-1 rounded-lg border border-dashed border-slate-300 dark:border-white/15 text-slate-500 dark:text-slate-400 text-xs font-semibold">
                        <span aria-hidden="true" className="material-symbols-outlined text-[14px]">lock</span>
                        Chỉ dành cho học viên đã ghi danh
                      </span>
                    ) : doc.locked ? (
                      <Link
                        href="/login?redirect=/documents"
                        className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0D1522] text-on-surface dark:text-slate-200 hover:border-primary hover:bg-slate-100 text-xs font-semibold transition-colors no-underline"
                      >
                        <span className="material-symbols-outlined text-[14px]">lock_open</span>
                        Đăng nhập
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenDocument(doc)}
                        style={{ color: '#FFFFFF' }}
                        className="inline-flex items-center gap-1 h-8 px-3.5 rounded-lg bg-primary hover:bg-[#163863] text-white text-xs font-semibold transition-colors"
                      >
                        Mở tài liệu
                        <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                          arrow_outward
                        </span>
                      </button>
                    )}

                    {canModifyDoc(doc) && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(doc)}
                          className="size-8 rounded-md border border-[#E2DACB] dark:border-white/15 bg-white dark:bg-transparent hover:bg-[#FAF7F2] dark:hover:bg-white/10 flex items-center justify-center text-[#57534E] dark:text-slate-300"
                          title="Chỉnh sửa"
                          aria-label="Chỉnh sửa tài liệu"
                        >
                          <span className="material-symbols-outlined text-[15px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(doc)}
                          className="size-8 rounded-md border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-transparent hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center text-rose-600 dark:text-rose-400"
                          title="Xóa tài liệu"
                          aria-label="Xóa tài liệu"
                        >
                          <span className="material-symbols-outlined text-[15px]">delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {!error && <PaginationControls result={result} onPageChange={setPage} busy={loading} />}

        </>
      )}

      {/* Publish / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111822] border border-outline-variant dark:border-white/10 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-on-surface dark:text-white">
                  {editingDoc ? 'Cập nhật tài liệu học tập' : 'Đăng tài liệu cho học viên'}
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Tài liệu sẽ hiển thị ngay trong Thư viện Học liệu và học phần tương ứng.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="size-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                  >
                    {CATEGORIES.filter((c) => c.value !== 'Tất cả').map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.value}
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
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
                    Gắn với học phần (tùy chọn)
                  </label>
                  <select
                    value={formCourseId}
                    onChange={(e) => {
                      setFormCourseId(e.target.value)
                      setFormScheduleId('')
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                  >
                    <option value="">Tài liệu chung toàn trung tâm</option>
                    {formCourseId && !publishCourses.some((c) => c.id === formCourseId) && (
                      <option value={formCourseId} disabled>
                        {editingDoc?.courseTitle || 'Khóa học khác'} (bạn không phụ trách)
                      </option>
                    )}
                    {publishCourses.map((c) => (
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
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                  >
                    <option value="PUBLIC">Đọc tự do (ai cũng xem được)</option>
                    <option value="STUDENT">
                      {formScheduleId
                        ? 'Nội bộ học viên của lớp đã chọn'
                        : formCourseId
                          ? 'Nội bộ học viên (đã ghi danh khóa)'
                          : 'Nội bộ học viên (cần đăng nhập)'}
                    </option>
                  </select>
                </div>
              </div>

              {formCourseId && (() => {
                const selectedCourse = publishCourses.find((c) => c.id === formCourseId)
                const classList = selectedCourse?.schedules ?? []
                if (classList.length === 0) return null
                return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Gắn riêng cho lớp học phần (tùy chọn)
                    </label>
                    <select
                      value={formScheduleId}
                      onChange={(e) => setFormScheduleId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                    >
                      <option value="">Tất cả lớp trong khóa học</option>
                      {classList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {(s.code ? `[${s.code}] ` : '') + s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              })()}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Đường dẫn tài liệu (PDF / Google Drive / Slide / Docs) *
                </label>
                <input
                  type="url"
                  value={formFileUrl}
                  onChange={(e) => setFormFileUrl(e.target.value)}
                  placeholder="https://drive.google.com/file/d/..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] dark:bg-[#16202C] border border-outline-variant dark:border-white/15 text-sm text-on-surface dark:text-white focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  style={{ color: '#FFFFFF' }}
                  className="px-5 py-2.5 rounded-xl bg-primary hover:bg-[#183B68] text-white text-xs font-bold transition-colors disabled:opacity-50"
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
