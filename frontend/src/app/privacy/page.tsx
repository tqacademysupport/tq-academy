import type { Metadata } from 'next';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { serverApiFetch } from '@/lib/api';

export const metadata: Metadata = {
  title: 'Chính sách bảo mật | TQ Academy',
  description: 'Chính sách bảo mật thông tin của TQ Academy.',
};

export default async function PrivacyPage() {
  let title = 'Chính sách bảo mật';
  let content = '<p>Đang cập nhật nội dung...</p>';
  try {
    const res = await serverApiFetch('/api/pages/privacy', {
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
