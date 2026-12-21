'use client';

import Image from 'next/image';
import { useState, useEffect } from 'react';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import RichTextEditor from '@/components/ui/RichTextEditor';
const MySwal = withReactContent(Swal);

export default function AdminBlogPage() {
  const [posts, setPosts] = useState<any[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<any>(null);
  const [editorContent, setEditorContent] = useState('');

  // Fetch posts on mount
  useEffect(() => {
    fetchPosts();
  }, []);

  const fetchPosts = async () => {
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch('/api/admin/posts', { credentials: 'include',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        const data = await res.json();
        const formatted = data.map((p: any) => ({
          ...p,
          date: new Date(p.createdAt).toLocaleDateString('vi-VN')
        }));
        setPosts(formatted);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(posts.map(p => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleToggleStatus = async (id: string) => {
    const post = posts.find(p => p.id === id);
    if (!post) return;
    const newStatus = post.status === 'Công khai' ? 'Bản nháp' : 'Công khai';
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch(`/api/admin/posts/${id}`, { credentials: 'include',
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ ...post, status: newStatus })
      });
      if (res.ok) {
        setPosts(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleOpenModal = (post: any = null) => {
    setEditingPost(post);
    setEditorContent(post?.content || '');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setEditingPost(null);
    setEditorContent('');
    setIsModalOpen(false);
  };

  const handleSavePost = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const title = formData.get('title') as string;
    const category = formData.get('category') as string;
    const thumbnail = formData.get('thumbnail') as string;

    const payload = {
      title,
      category,
      thumbnail: thumbnail || 'https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?q=80&w=800&auto=format&fit=crop',
      content: editorContent,
      status: editingPost ? editingPost.status : 'Bản nháp'
    };

    try {
      const token = localStorage.getItem('tq_token');
      const url = editingPost 
        ? `/api/admin/posts/${editingPost.id}`
        : `/api/admin/posts`;
      const method = editingPost ? 'PUT' : 'POST';

      const res = await fetch(url, { credentials: 'include',
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        fetchPosts();
        setIsModalOpen(false);
        MySwal.fire({ icon: 'success', title: 'Thành công', text: 'Đã lưu bài viết!' });
      }
    } catch (err) {
      console.error(err);
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể lưu bài viết' });
    }
  };

  const handleDeletePost = async (id: string) => {
    const __confirmResult = await MySwal.fire({ title: 'Xác nhận', text: 'Bạn có chắc chắn muốn xóa bài viết này?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Đồng ý', cancelButtonText: 'Hủy' });
    if (__confirmResult.isConfirmed) {
      try {
        const token = localStorage.getItem('tq_token');
        const res = await fetch(`/api/admin/posts/${id}`, { credentials: 'include',
          method: 'DELETE',
          headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
        });
        if (res.ok) {
          setPosts(posts.filter(p => p.id !== id));
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h1 className="academy-page-title text-on-surface">
            Quản lý Bài viết
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Thêm, sửa, xóa các bài viết và thông báo học thuật.
          </p>
        </div>
        <button onClick={() => handleOpenModal()} className="btn-primary h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2">
          <span className="material-symbols-outlined text-[18px]">edit_document</span>
          Viết bài mới
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="tq-kpi p-4 flex items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf2ff] text-[#086fb5] dark:bg-primary-container dark:text-on-primary-container">
            <span className="material-symbols-outlined text-[20px]">article</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-on-surface-variant">Tổng bài viết</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{posts.length}</p>
          </div>
        </div>

        <div className="tq-kpi p-4 flex items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf2ff] text-[#086fb5] dark:bg-primary-container dark:text-on-primary-container">
            <span className="material-symbols-outlined text-[20px]">visibility</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-on-surface-variant">Lượt xem (30 ngày)</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{posts.reduce((sum, p) => sum + (p.views || 0), 0).toLocaleString()}</p>
          </div>
        </div>

        <div className="tq-kpi p-4 flex items-center gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff0e7] text-[#ec6a31] dark:bg-[#f07524]/15 dark:text-[#ff9c78]">
            <span className="material-symbols-outlined text-[20px]">draft</span>
          </div>
          <div>
            <p className="text-xs font-semibold text-on-surface-variant">Bản nháp</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-on-surface">{posts.filter(p => p.status === 'Bản nháp').length}</p>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="tq-card p-3.5 flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-96">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">
            search
          </span>
          <input
            type="text"
            placeholder="Tìm kiếm theo tiêu đề..."
            className="w-full h-9 pl-9 pr-4 rounded-xl bg-background border border-outline-variant text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/75 focus:outline-none focus:border-primary"
          />
        </div>
        <select className="w-full md:w-auto h-9 px-3.5 rounded-xl bg-background border border-outline-variant text-xs sm:text-sm text-on-surface focus:outline-none focus:border-primary cursor-pointer">
          <option value="all">Tất cả chuyên mục</option>
          <option value="tiktok">TikTok Tips</option>
          <option value="fb">FB Ads</option>
          <option value="seo">SEO</option>
        </select>
      </div>

      {/* Table Content */}
      <div className="tq-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead>
              <tr className="border-b border-outline-variant/80 bg-background/70 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                <th className="px-4 py-3 w-12 text-center">
                  <input
                    type="checkbox"
                    onChange={handleSelectAll}
                    checked={posts.length > 0 && selectedIds.length === posts.length}
                    className="w-4 h-4 rounded cursor-pointer accent-[#086fb5]"
                  />
                </th>
                <th className="py-3 pr-4 w-24">Ảnh bìa</th>
                <th className="px-4 py-3">Tiêu đề</th>
                <th className="px-4 py-3">Chuyên mục</th>
                <th className="px-4 py-3">Ngày đăng</th>
                <th className="px-4 py-3">Lượt xem</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/65 text-xs sm:text-sm">
              {posts.map((post) => (
                <tr key={post.id} className="hover:bg-background/60 transition-colors group">
                  <td className="px-4 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(post.id)}
                      onChange={() => handleSelect(post.id)}
                      className="w-4 h-4 rounded cursor-pointer accent-[#086fb5]"
                    />
                  </td>
                  <td className="py-3.5 pr-4">
                    <div className="w-16 h-11 relative rounded-lg overflow-hidden bg-surface-container border border-outline-variant/75">
                      <Image
                        src={post.thumbnail}
                        alt={post.title}
                        fill
                        className="object-cover"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-on-surface line-clamp-2 max-w-sm group-hover:text-primary transition-colors">
                      {post.title}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-primary-container text-on-primary-container whitespace-nowrap">
                      {post.category}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-on-surface-variant whitespace-nowrap tabular-nums text-xs">
                    {post.date}
                  </td>
                  <td className="px-4 py-3.5 text-on-surface-variant font-semibold tabular-nums text-xs">
                    {post.views.toLocaleString()}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-col items-start gap-1">
                      <div
                        onClick={() => handleToggleStatus(post.id)}
                        className={`w-10 h-5 flex items-center rounded-full p-1 cursor-pointer transition-colors ${post.status === 'Công khai' ? 'bg-[#086fb5]' : 'bg-outline/40'}`}
                      >
                        <div className={`bg-white w-3 h-3 rounded-full shadow-xs transform transition-transform ${post.status === 'Công khai' ? 'translate-x-5' : 'translate-x-0'}`} />
                      </div>
                      <span className={`text-[11px] font-semibold whitespace-nowrap ${post.status === 'Công khai' ? 'text-primary' : 'text-on-surface-variant'}`}>{post.status}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-center gap-1.5">
                      <button type="button" onClick={() => handleOpenModal(post)} className="p-2 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary-container transition-colors" title="Chỉnh sửa">
                        <span className="material-symbols-outlined text-[20px]">edit</span>
                      </button>
                      <button 
                        onClick={() => handleDeletePost(post.id)}
                        className="p-2 rounded-xl text-[var(--on-surface-variant)] hover:text-[var(--error)] hover:bg-[rgba(255,180,171,0.1)] transition-all" 
                        title="Xóa"
                      >
                        <span className="material-symbols-outlined text-[20px]">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-outline-variant/30 flex items-center justify-between text-[var(--on-surface-variant)] font-body-sm">
          <span>Hiển thị 1 - {posts.length} trong {posts.length} bài viết</span>
          <div className="flex items-center gap-2">
            <button className="p-1 rounded-lg hover:bg-surface-variant transition-colors disabled:opacity-50" disabled>
              <span className="material-symbols-outlined text-[20px]">chevron_left</span>
            </button>
            <button className="p-1 rounded-lg hover:bg-surface-variant transition-colors disabled:opacity-50" disabled>
              <span className="material-symbols-outlined text-[20px]">chevron_right</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleCloseModal}></div>
          <div className="bg-surface w-full max-w-2xl relative z-10 rounded-2xl overflow-hidden border border-outline-variant flex flex-col max-h-[90vh] shadow-2xl">
            <div className="p-6 border-b border-outline-variant/50 flex justify-between items-center bg-surface-container-low">
              <h2 className="text-xl font-bold text-on-surface">
                {editingPost ? 'Chỉnh sửa Bài viết' : 'Viết Bài mới'}
              </h2>
              <button onClick={handleCloseModal} className="text-[var(--on-surface-variant)] hover:text-[var(--error)] transition-colors rounded-lg p-1 hover:bg-[rgba(255,180,171,0.1)]">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex flex-col gap-5 custom-scrollbar">
              <form id="blog-form" onSubmit={handleSavePost} className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <label className="font-label-sm text-[var(--on-surface-variant)] font-medium">Tiêu đề <span className="text-[var(--error)]">*</span></label>
                  <input type="text" name="title" defaultValue={editingPost?.title} placeholder="Nhập tiêu đề bài viết..." className="input-glass w-full px-4 py-2.5 rounded-xl font-body-md bg-surface-container-high/50 border border-outline-variant/50 focus:outline-none focus:border-[var(--primary)] focus:bg-surface-variant text-[var(--on-surface)] transition-all" required />
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="flex flex-col gap-2">
                    <label className="font-label-sm text-[var(--on-surface-variant)] font-medium">Chuyên mục</label>
                    <div className="relative">
                      <select name="category" defaultValue={editingPost?.category || 'tiktok'} className="input-glass w-full px-4 py-2.5 rounded-xl font-body-md bg-surface-container-high/50 border border-outline-variant/50 focus:outline-none focus:border-[var(--primary)] focus:bg-surface-variant text-[var(--on-surface)] transition-all appearance-none cursor-pointer" required>
                        <option value="tiktok" className="bg-[var(--surface)]">TikTok Tips</option>
                        <option value="fb" className="bg-[var(--surface)]">FB Ads</option>
                        <option value="seo" className="bg-[var(--surface)]">SEO</option>
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[var(--on-surface-variant)] pointer-events-none">
                        expand_more
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-2">
                    <label className="font-label-sm text-[var(--on-surface-variant)] font-medium">URL Ảnh Bìa</label>
                    <input type="text" name="thumbnail" defaultValue={editingPost?.thumbnail} placeholder="https://..." className="input-glass w-full px-4 py-2.5 rounded-xl font-body-md bg-surface-container-high/50 border border-outline-variant/50 focus:outline-none focus:border-[var(--primary)] focus:bg-surface-variant text-[var(--on-surface)] transition-all" />
                  </div>
                </div>
                
                <div className="flex flex-col gap-2">
                  <label className="font-label-sm text-[var(--on-surface-variant)] font-medium">Nội dung</label>
                  <RichTextEditor 
                    value={editorContent}
                    onChange={setEditorContent}
                    placeholder="Viết nội dung bài viết..."
                  />
                </div>
              </form>
            </div>
            
            <div className="p-6 border-t border-outline-variant/50 flex justify-end gap-4 bg-surface-container-highest/20">
              <button onClick={handleCloseModal} className="px-6 py-2.5 rounded-xl font-label-sm font-semibold text-[var(--on-surface-variant)] hover:text-[var(--on-surface)] hover:bg-surface-variant transition-all">
                Hủy
              </button>
              <button type="submit" form="blog-form" className="btn-primary px-6 py-2.5 rounded-xl font-label-sm font-semibold flex items-center gap-2 glow-hover transition-all">
                <span className="material-symbols-outlined text-[20px]">save</span>
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
