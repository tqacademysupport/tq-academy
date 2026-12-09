'use client';

import Link from 'next/link'
import Image from 'next/image'
import { FOOTER_LINKS } from '@/lib/constants'
import { useEffect, useState } from 'react'

export default function Footer() {
  const [settings, setSettings] = useState<any>({});

  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => setSettings(data))
      .catch(() => {});
  }, []);

  const footerDesc = "TQ Academy tổ chức các lớp học trực tuyến cùng giảng viên, với chương trình rõ ràng và tài liệu được cập nhật theo từng khóa.";
  const fbLink = settings.contact_facebook || "";
  const zaloLink = settings.contact_zalo || "";
  const tiktokLink = settings.contact_tiktok || "";
  const email = settings.contact_email;
  const hotline = settings.contact_hotline || "0853.111.999";
  const copyright = settings.footer_copyright || "© 2026 TQ Academy. Trung tâm đào tạo trực tuyến.";

  return (
    <footer className="w-full border-t border-outline-variant bg-surface py-10 sm:py-12">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Top row */}
        <div className="flex flex-col justify-between items-start gap-6 lg:flex-row lg:gap-10 mb-8">
          {/* Brand */}
          <div className="flex flex-col gap-3">
            <Link href="/" className="inline-flex items-center w-fit">
              <img
                src="/tq-academy-header.svg"
                alt="TQ Academy"
                className="h-8 w-auto object-contain dark:bg-white dark:px-2.5 dark:py-1 dark:rounded-lg"
              />
            </Link>
            <p className="text-on-surface-variant text-sm max-w-xs leading-relaxed">{footerDesc}</p>
          </div>

          {/* Links */}
          <div className="flex flex-wrap gap-4 md:gap-10">
            {FOOTER_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="text-on-surface-variant text-sm font-medium hover:text-on-surface transition-colors whitespace-nowrap"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Contact Info & Social icons */}
          <div className="flex flex-wrap lg:flex-col items-start w-full lg:w-auto gap-4">
            <div className="text-left space-y-2 min-w-0">
              <div className="flex items-center gap-2 text-on-surface-variant text-sm">
                <span className="material-symbols-outlined text-[18px]">call</span>
                <span>{hotline}</span>
              </div>
              {email && (
                <div className="flex items-center gap-2 text-on-surface-variant text-sm">
                  <span className="material-symbols-outlined text-[18px]">mail</span>
                  <a href={`mailto:${email}`} className="break-all hover:underline">{email}</a>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              {fbLink && (
                <a href={fbLink} target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-surface-variant/30 border border-outline-variant/30 flex items-center justify-center hover:bg-blue-500/10 hover:border-blue-500/30 transition-all">
                  <span className="text-xs font-semibold">FB</span><span className="sr-only"> Facebook</span>
                </a>
              )}
              {zaloLink && (
                <a href={zaloLink} target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-surface-variant/30 border border-outline-variant/30 flex items-center justify-center hover:bg-blue-400/10 hover:border-blue-400/30 transition-all font-bold text-blue-500 text-xs">
                  Zalo
                </a>
              )}
              {tiktokLink && (
                <a href={tiktokLink} target="_blank" rel="noopener noreferrer" className="w-10 h-10 rounded-xl bg-surface-variant/30 border border-outline-variant/30 flex items-center justify-center hover:bg-cyan-500/10 hover:border-cyan-500/30 transition-all">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">music_note</span><span className="sr-only">TikTok</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-outline-variant/30 pt-8 flex justify-center sm:justify-start items-center">
          <p className="text-on-surface-variant text-xs font-medium">{copyright}</p>
        </div>
      </div>
    </footer>
  )
}
