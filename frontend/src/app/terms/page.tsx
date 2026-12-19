import type { Metadata } from 'next';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { serverApiFetch } from '@/lib/api';

export const metadata: Metadata = {
  title: 'Điều khoản sử dụng | TQ Academy',
  description: 'Điều khoản sử dụng dịch vụ của TQ Academy.',
};

export default async function TermsPage() {
  let title = 'Điều khoản sử dụng';
  let content = '<p>Đang cập nhật nội dung...</p>';
  try {
    const res = await serverApiFetch('/api/pages/terms', {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(1500),
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data.title) title = data.title;
      if (data.content) content = data.content;
    }
  } catch (err) {
    console.error('Failed to load page content');
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavbar />
      <main className="tqs tqs-container flex-1">
        <article className="tqs-buy tqs-article">
          <h1>{title}</h1>
          <div className="custom-html-content" dangerouslySetInnerHTML={{ __html: content }} />
        </article>
      </main>
      <Footer />
    </div>
  );
}
