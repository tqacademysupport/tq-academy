/**
 * Chuẩn giao diện HTML Email Học vụ TQ ACADEMY (tương thích Gmail Web/iOS/Android & Outlook)
 * Dùng chung cho cả 7 luồng gửi mail ở Backend:
 * 1. sendVerificationEmail (OTP 6 chữ số)
 * 2. /api/auth/forgot-password (Đặt lại mật khẩu)
 * 3. /api/contact (Thông báo nội bộ Admin + Tự động xác nhận cho người liên hệ)
 * 4. /api/admin/support-tickets/:id/reply (Phản hồi hỗ trợ học viên)
 * 5. /api/admin/send-email (Soạn & gửi email trực tiếp / kiểm tra tên miền, có nhận `badge` tùy chọn)
 * 6. buildAcademicEmailHtml / sendAcademicEmail (Lịch học, xin vắng, video recording, thông báo học vụ)
 */

export const escapeHtml = (input: string) =>
  String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export const getPublicSiteOrigin = () =>
  (
    process.env.STOREFRONT_URL?.trim() ||
    process.env.PUBLIC_SITE_URL?.trim() ||
    process.env.AUTH_PUBLIC_SITE_URL?.trim() ||
    'https://www.tqacademy.click'
  ).replace(/\/+$/, '')

export const getLmsSiteOrigin = () => {
  const explicit =
    process.env.LMS_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_LMS_URL?.trim() ||
    process.env.LMS_URL?.trim() ||
    process.env.LMS_PUBLIC_SITE_URL?.trim() ||
    ''
  if (explicit) return explicit.replace(/\/+$/, '')
  const publicOrigin = getPublicSiteOrigin()
  try {
    const parsed = new URL(publicOrigin)
    const host = parsed.hostname.toLowerCase()
    if (host === 'tqacademy.click' || host === 'www.tqacademy.click') {
      return 'https://lms.tqacademy.click'
    }
  } catch {}
  return publicOrigin
}

export const formatTextParagraphs = (input: string): string[] => {
  const blocks = String(input || '')
    .split(/\r?\n\s*\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => escapeHtml(part).replace(/\r?\n/g, '<br/>'))

  return blocks.length > 0 ? blocks : [escapeHtml(String(input || '').trim())]
}

export interface TqAcademyEmailLayoutOptions {
  badge?: string
  title: string
  preheader?: string
  greeting?: string
  paragraphs: string[] // HTML-safe paragraphs (allow <strong> / <em> when already escaped)
  otpCode?: string
  calloutTitle?: string
  calloutHtml?: string
  ctaLabel?: string
  ctaUrl?: string
  footerNote?: string
}

export function buildTqAcademyEmailHtml(opts: TqAcademyEmailLayoutOptions): string {
  const siteOrigin = getPublicSiteOrigin()
  const lmsOrigin = getLmsSiteOrigin()
  const badge = escapeHtml(opts.badge || 'THÔNG BÁO HỌC VỤ')
  const title = escapeHtml(opts.title)
  const preheader = escapeHtml(opts.preheader || opts.title)

  const greetingHtml = opts.greeting
    ? `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#1E293B;">${opts.greeting}</p>`
    : ''

  const bodyHtml = opts.paragraphs
    .filter(Boolean)
    .map(
      (line) =>
        `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.7;color:#334155;">${line}</p>`
    )
    .join('')

  const otpHtml = opts.otpCode
    ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0;">
        <tr>
          <td align="center" style="background-color:#FAF8F5;border:1px solid #E5DEC9;border-radius:10px;padding:20px 24px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#64748B;margin-bottom:8px;">
              MÃ XÁC THỰC BẢO MẬT (6 CHỮ SỐ)
            </div>
            <div style="font-family:'Courier New',Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#102A4C;">
              ${escapeHtml(opts.otpCode)}
            </div>
            <div style="font-size:12px;color:#64748B;margin-top:8px;">
              Mã có hiệu lực trong 15 phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
            </div>
          </td>
        </tr>
      </table>`
    : ''

  const calloutBlock =
    opts.calloutTitle || opts.calloutHtml
      ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;">
        <tr>
          <td style="background-color:#FAF8F5;border:1px solid #EAE4D7;border-left:3px solid #B88E2F;border-radius:8px;padding:16px 18px;">
            ${
              opts.calloutTitle
                ? `<div style="font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#9A7320;margin-bottom:6px;">${escapeHtml(opts.calloutTitle)}</div>`
                : ''
            }
            ${
              opts.calloutHtml
                ? `<div style="font-size:14px;line-height:1.65;color:#334155;">${opts.calloutHtml}</div>`
                : ''
            }
          </td>
        </tr>
      </table>`
      : ''

  const ctaBlock =
    opts.ctaLabel && opts.ctaUrl
      ? `
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px 0;">
        <tr>
          <td align="left" style="border-radius:8px;background-color:#102A4C;">
            <a href="${escapeHtml(opts.ctaUrl)}" target="_blank" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
              ${escapeHtml(opts.ctaLabel)} &rarr;
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:10px 0 0 0;font-size:12px;line-height:1.5;color:#64748B;word-break:break-all;">
        Hoặc mở trực tiếp liên kết: <a href="${escapeHtml(opts.ctaUrl)}" style="color:#102A4C;text-decoration:underline;">${escapeHtml(opts.ctaUrl)}</a>
      </p>`
      : ''

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F1EA;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E6E1D6;border-radius:12px;overflow:hidden;">
          <!-- Top Brand Accent -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#102A4C 0%,#19864C 52%,#B88E2F 100%);background-color:#102A4C;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <!-- Crisp Light Header (keeps #102A4C & #19864C PNG logo sharp) -->
          <tr>
            <td style="padding:22px 28px 18px 28px;border-bottom:1px solid #EFECE6;background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="middle">
                    <a href="${siteOrigin}" target="_blank" style="text-decoration:none;">
                      <img src="${siteOrigin}/tq-academy-header.png" alt="TQ ACADEMY" height="32" style="display:block;height:32px;width:auto;border:0;outline:none;" />
                    </a>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:#FFF8EB;border:1px solid #E8D5B0;color:#9A7320;font-size:10px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">
                      ${badge}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Main Content -->
          <tr>
            <td style="padding:28px 28px 26px 28px;background-color:#FFFFFF;">
              <h1 style="margin:0 0 18px 0;font-size:21px;line-height:1.35;font-weight:700;color:#102A4C;">
                ${title}
              </h1>
              ${greetingHtml}
              ${bodyHtml}
              ${otpHtml}
              ${calloutBlock}
              ${ctaBlock}
            </td>
          </tr>
          <!-- Institutional Footer -->
          <tr>
            <td style="padding:20px 28px;background-color:#FAF8F5;border-top:1px solid #EFECE6;">
              <div style="font-size:13px;font-weight:700;color:#102A4C;margin-bottom:6px;">
                Trung tâm Đào tạo Thực chiến TQ ACADEMY
              </div>
              <div style="font-size:12px;color:#475569;margin-bottom:8px;">
                <a href="${siteOrigin}" style="color:#102A4C;text-decoration:none;font-weight:600;">Trang chủ</a>
                &nbsp;&middot;&nbsp;
                <a href="${siteOrigin}/academy" style="color:#102A4C;text-decoration:none;">Khóa học</a>
                &nbsp;&middot;&nbsp;
                <a href="${lmsOrigin}/dashboard" style="color:#102A4C;text-decoration:none;font-weight:600;">Cổng LMS</a>
                &nbsp;&middot;&nbsp;
                <a href="${siteOrigin}/documents" style="color:#102A4C;text-decoration:none;">Học liệu</a>
                &nbsp;&middot;&nbsp;
                <a href="${siteOrigin}/contact" style="color:#102A4C;text-decoration:none;">Liên hệ</a>
              </div>
              <div style="font-size:11px;line-height:1.55;color:#64748B;">
                ${escapeHtml(
                  opts.footerNote ||
                    'Email được gửi từ hệ thống học vụ tự động TQ Academy (no-reply@tqacademy.click). Cần hỗ trợ vui lòng truy cập Cổng học viên hoặc trang Liên hệ.'
                )}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
