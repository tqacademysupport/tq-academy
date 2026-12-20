import Link from 'next/link';
import { serverApiFetch } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let title = 'Chi tiết bài viết';
  try {
    const res = await serverApiFetch(`/api/posts/${id}`, { cache: 'no-store' });
    if (res && res.ok) {
      const data = await res.json();
      title = data.title;
    }
  } catch (err) {}
  return { title };
}

export default async function BlogPostDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let post: any = null;

  try {
    const res = await serverApiFetch(`/api/posts/${id}`, { cache: 'no-store' });
    if (res && res.ok) {
      post = await res.json();
    }
  } catch (err) {
    console.error(err);
  }

  if (!post) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
        <span className="material-symbols-outlined text-6xl text-error">error</span>
        <h2 className="text-2xl font-bold text-[var(--on-surface)]">Không tìm thấy bài viết</h2>
        <p className="text-[var(--on-surface-variant)]">Bài viết này có thể đã bị xóa hoặc không còn công khai.</p>
        <Link href="/dashboard/blog" className="mt-4 px-6 py-2 bg-primary text-on-primary rounded-xl font-medium flex items-center gap-2">
          <span className="material-symbols-outlined">arrow_back</span>
          Quay lại danh sách
        </Link>
      </div>
    );
  }

  return (
    <article className="tq-card max-w-4xl mx-auto w-full p-6 sm:p-8">
      {/* Back button */}
      <div className="mb-5">
        <Link href="/dashboard/blog" className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-[#086fb5] transition-colors">
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Quay lại Blog
        </Link>
      </div>

      {/* Header */}
      <header className="mb-6 flex flex-col gap-3">
        <span className="self-start px-3 py-1 rounded-full bg-[#eaf2ff] dark:bg-[#086fb5]/20 text-[#086fb5] dark:text-[#7dc1ff] text-xs font-semibold uppercase tracking-wider">
          {post.category === 'tiktok' ? 'TikTok Tips' : post.category === 'fb' ? 'FB Ads' : post.category === 'seo' ? 'SEO' : post.category}
        </span>
        <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold text-on-surface leading-tight">
          {post.title}
        </h1>
        <div className="flex items-center gap-4 text-on-surface-variant text-xs mt-1 border-b border-outline-variant pb-5">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">calendar_today</span>
            {new Date(post.createdAt).toLocaleDateString('vi-VN')}
          </span>
          <span className="w-1 h-1 rounded-full bg-on-surface-variant"></span>
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-[16px]">visibility</span>
            {post.views} lượt xem
          </span>
        </div>
      </header>

      {/* Thumbnail */}
      <div className="w-full aspect-[21/9] rounded-xl overflow-hidden mb-6 relative border border-outline-variant">
        <img src={post.thumbnail} alt={post.title} className="w-full h-full object-cover" />
      </div>

      {/* Content */}
      <div
        className="prose dark:prose-invert max-w-none text-on-surface text-base leading-relaxed prose-headings:text-on-surface prose-a:text-primary prose-strong:text-on-surface prose-blockquote:border-primary prose-blockquote:bg-surface-container prose-blockquote:px-5 prose-blockquote:py-2 prose-blockquote:rounded-r-xl"
        dangerouslySetInnerHTML={{ __html: post.content }}
      />
    </article>
  );
}
