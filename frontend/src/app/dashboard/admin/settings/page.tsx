'use client';

import React, { useState } from 'react';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import RichTextEditor from '@/components/ui/RichTextEditor';
import {
  DEFAULT_PUBLIC_UI_CMS,
  parsePublicUiCms,
  type PublicUiCmsConfig,
} from '@/lib/publicUiCms';
import EventConceptSettingsPanel from '@/components/admin/EventConceptSettingsPanel';
import AiFeatureFlagsCard from '@/components/ai/AiFeatureFlagsCard';
import {
  EVENT_CONCEPT_UPDATED_EVENT,
  parseEventConceptSettings,
  type EventConceptSettings,
} from '@/lib/eventConcepts';
import {
  fetchNotifications as fetchCachedNotifications,
  fetchPublicPage,
  invalidateClientCache,
} from '@/lib/clientCache';
import { uploadAdminMediaSlot } from '@/lib/imageUploadClient';
const MySwal = withReactContent(Swal);

function CmsUploadButton({
  slotKey,
  label,
  onUploaded,
}: {
  slotKey: string;
  label: string;
  onUploaded: (url: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label
      className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[#102A4C] hover:bg-[#19864C] px-2.5 text-xs font-semibold text-white transition-colors ${
        busy ? 'opacity-60 pointer-events-none' : ''
      }`}
      style={{ color: '#FFFFFF' }}
      title="Tải ảnh từ máy tính"
    >
      <span className="material-symbols-outlined text-[15px]">upload_file</span>
      <span>{busy ? 'Đang tải...' : 'Tải ảnh'}</span>
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          setBusy(true);
          try {
            const url = await uploadAdminMediaSlot(slotKey, file, label);
            onUploaded(url);
            MySwal.fire({
              icon: 'success',
              title: 'Đã tải ảnh lên!',
              text: 'Nhấn "Lưu thay đổi" ở cuối trang để lưu cấu hình.',
              toast: true,
              position: 'top-end',
              timer: 2200,
              showConfirmButton: false,
            });
          } catch (err: any) {
            MySwal.fire({
              icon: 'error',
              title: 'Lỗi tải ảnh',
              text: err?.message || 'Không thể tải ảnh lên.',
            });
          } finally {
            setBusy(false);
          }
        }}
      />
    </label>
  );
}

export default function AdminSettingsPage() {
  const [activeTab, setActiveTab] = useState('home');

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    const allowed = ['home', 'event_concept', 'landing', 'login_ui', 'contact', 'ui', 'pages', 'notifications', 'telegram', 'ai'];
    if (requested && allowed.includes(requested)) setActiveTab(requested);
  }, []);

  const [homeSettings, setHomeSettings] = useState({
    title: '',
    desc: '',
    slogan: '',
    videoLink: '',
    copyright: '',
    maintenance_mode: 'false',
    affiliate_enabled: 'false',
  });

  const [contactSettings, setContactSettings] = useState({
    hotline: '',
    email: '',
    facebook: '',
    zalo: '',
    tiktok: '',
    map_iframe: '',
    address: '',
    working_hours: ''
  });

  const [uiSettings, setUiSettings] = useState({
    logo: '',
    favicon: ''
  });

  const [eventConceptSettings, setEventConceptSettings] = useState<EventConceptSettings>(() =>
    parseEventConceptSettings(null)
  );
  const eventConceptDirtyRef = React.useRef(false);

  // Page CMS settings
  const [selectedPage, setSelectedPage] = useState('terms');
  const [pageContent, setPageContent] = useState('');
  const [pageTitle, setPageTitle] = useState('');

  // Notification settings
  const [notifTitle, setNotifTitle] = useState('');
  const [notifContent, setNotifContent] = useState('');
  const [notifType, setNotifType] = useState('ADMIN_PROMO');
  const [notifications, setNotifications] = useState<any[]>([]);

  // Discount settings
  
  const [telegramSettings, setTelegramSettings] = useState({
      telegram_bot_token: '',
      telegram_chat_id: '',
      groq_api_key: ''
    });

  const [discountSettings, setDiscountSettings] = useState({
    discount_HOC_VIEN: '10'
  });

  // Landing page dynamic sections
  const [loginSettings, setLoginSettings] = useState({
    title1: '',
    title2: '',
    subtitle: '',
    features: [
      { icon: 'dashboard', color: 'text-secondary', title: 'Học tập tập trung', desc: 'Lịch học, tài liệu và video buổi học ở cùng một nơi.' },
      { icon: 'analytics', color: 'text-primary', title: 'Theo dõi tiến độ', desc: 'Xem tiến độ từng buổi học và bài tập.' },
      { icon: 'groups', color: 'text-primary', title: 'Phân quyền theo vai trò', desc: 'Không gian riêng cho học viên, giảng viên và ban đào tạo.' }
    ] as any[]
  });

  const [furniroCms, setFurniroCms] = useState<PublicUiCmsConfig>(DEFAULT_PUBLIC_UI_CMS);

  const [homeStats, setHomeStats] = useState({
    orders: '1,284',
    revenue: '45.2M',
    users: '342',
    growth: '+24.8%'
  });

  const [homeFeatures, setHomeFeatures] = useState({
    title: 'Tính năng nổi bật',
    desc: 'Công nghệ hàng đầu được tích hợp sẵn để giúp bạn bứt phá doanh thu.',
    list: [
      { icon: 'bolt', color: 'text-cyan-400', bgColor: 'bg-cyan-500/10', title: 'Tự động hóa toàn diện', desc: 'Thiết lập kịch bản một lần, hệ thống sẽ tự động chạy chiến dịch 24/7 mà không cần giám sát.' },
      { icon: 'analytics', color: 'text-blue-400', bgColor: 'bg-blue-500/10', title: 'Phân tích AI', desc: 'Thuật toán AI liên tục đánh giá và điều hướng dòng tiền vào các chiến dịch hiệu quả nhất.' },
      { icon: 'shield_lock', color: 'text-teal-400', bgColor: 'bg-teal-500/10', title: 'Bảo mật tuyệt đối', desc: 'Dữ liệu khách hàng và ngân sách được mã hóa đa tầng, chống gian lận click (click tặc) 100%.' }
    ] as any[]
  });

  const [homeServices, setHomeServices] = useState({
    title: 'Dịch vụ cung cấp',
    desc: 'Mở rộng phễu khách hàng trên các nền tảng mạng xã hội tỷ người dùng.',
    list: [
      { icon: 'play_circle', color: 'text-[#00f2fe]', title: 'TikTok Ads', desc: 'Bắt trend thần tốc. Phân phối video viral đến hàng triệu Gen Z và Millennials.', glow: 'rgba(0,242,254,0.1)', link: '/academy' },
      { icon: 'thumb_up', color: 'text-[#1877F2]', title: 'Facebook Ads', desc: 'Tối ưu chi phí chuyển đổi (CPA). Re-targeting chính xác từng tệp khách truy cập.', glow: 'rgba(24,119,242,0.1)', link: '/academy' },
      { icon: 'search', color: 'text-[#EA4335]', title: 'Google SEO & Ads', desc: 'Chiếm lĩnh Top 1 Google. Đón đầu nhu cầu tìm kiếm của khách hàng có ý định mua cao.', glow: 'rgba(234,67,53,0.1)', link: '/academy' }
    ] as any[]
  });

  // Fetch settings
  React.useEffect(() => {
    fetchPublicPage('home-furniro')
      .then(data => {
        if (data?.content) {
          setFurniroCms(parsePublicUiCms(data.content));
        }
      })
      .catch(() => {});

    fetch('/api/admin/settings', { credentials: 'include', headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) } })
      .then(res => res.json())
      .then(data => {
        if (data.contact_hotline !== undefined) {
          setContactSettings({
            hotline: data.contact_hotline || '',
            email: data.contact_email || '',
            facebook: data.contact_facebook || '',
            zalo: data.contact_zalo || '',
            tiktok: data.contact_tiktok || '',
            map_iframe: data.contact_map_iframe || '',
            address: data.contact_address || '123 Đường Tôn Đức Thắng, Quận 1, TP. Hồ Chí Minh',
            working_hours: data.contact_working_hours || 'Thứ 2 - Thứ 6: 08:00 - 18:00\\nThứ 7: 08:00 - 12:00'
          });
        }
        
        if (data.telegram_bot_token !== undefined || data.groq_api_key !== undefined) {
          setTelegramSettings({
            telegram_bot_token: data.telegram_bot_token || '',
            telegram_chat_id: data.telegram_chat_id || '',
            groq_api_key: data.groq_api_key || ''
          });
        }

        setHomeSettings({ 
          title: data.home_title || '',
          desc: data.home_desc || '',
          videoLink: data.home_video_link || '',
          slogan: data.footer_desc || '',
          copyright: data.footer_copyright || '',
          maintenance_mode: data.maintenance_mode || 'false',
          affiliate_enabled: data.affiliate_enabled === 'true' ? 'true' : 'false',
        });
        setUiSettings({
          logo: data.ui_logo || '',
          favicon: data.ui_favicon || ''
        });
        if (!eventConceptDirtyRef.current) {
          setEventConceptSettings(parseEventConceptSettings(data));
        }
        setDiscountSettings({
          discount_HOC_VIEN: data.discount_HOC_VIEN || '10'
        });
        setLoginSettings(prev => ({
          title1: data.login_title1 !== undefined ? data.login_title1 : prev.title1,
          title2: data.login_title2 !== undefined ? data.login_title2 : prev.title2,
          subtitle: data.login_subtitle !== undefined ? data.login_subtitle : prev.subtitle,
          features: data.login_features_list ? JSON.parse(data.login_features_list) : prev.features
        }));
        
        try {
          if (data.home_features_list) {
            setHomeFeatures({
              title: data.home_features_title || 'Tính năng nổi bật',
              desc: data.home_features_desc || 'Công nghệ hàng đầu được tích hợp sẵn để giúp bạn bứt phá doanh thu.',
              list: JSON.parse(data.home_features_list)
            });
          }
          if (data.home_services_list) {
            setHomeServices({
              title: data.home_services_title || 'Dịch vụ cung cấp',
              desc: data.home_services_desc || 'Mở rộng phễu khách hàng trên các nền tảng mạng xã hội tỷ người dùng.',
              list: JSON.parse(data.home_services_list)
            });
          }
          if (data.home_stats_orders) {
            setHomeStats({
              orders: data.home_stats_orders || '1,284',
              revenue: data.home_stats_revenue || '45.2M',
              users: data.home_stats_users || '342',
              growth: data.home_stats_growth || '+24.8%'
            });
          }
        } catch(e) { console.error('Parse JSON failed', e) }
      })
      .catch(err => console.error(err));
  }, []);

  // Fetch page content when selectedPage changes
  React.useEffect(() => {
    if (activeTab === 'pages') {
      fetchPublicPage(selectedPage)
        .then(data => {
          setPageTitle(data?.title || '');
          setPageContent(data?.content || '');
        })
        .catch(err => console.error(err));
    } else if (activeTab === 'notifications') {
      loadNotifications();
    }
  }, [activeTab, selectedPage]);

  const loadNotifications = async (force = false) => {
    try {
      const token = localStorage.getItem('tq_token');
      const data = await fetchCachedNotifications({ token, force });
      if (Array.isArray(data)) {
        setNotifications(data);
      }
    } catch (err) {
      console.error('Lỗi tải thông báo', err);
    }
  };

  const handleSave = async () => {
    if (activeTab === 'pages') {
      try {
        const token = localStorage.getItem('tq_token');
        const res = await fetch(`/api/admin/pages/${selectedPage}`, { credentials: 'include',
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ title: pageTitle, content: pageContent })
        });
        if (res.ok) {
          invalidateClientCache(`/api/pages/${encodeURIComponent(selectedPage)}`);
          MySwal.fire({ icon: 'success', title: 'Thành công', text: 'Đã lưu nội dung trang!' });
        } else {
        MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Lưu cài đặt thất bại.' });
      }
    } catch (err) {
      console.error(err);
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Đã có lỗi xảy ra.' });
    }
    return;
    }

    // Save global settings
    try {
      const token = localStorage.getItem('tq_token');
      const payload = {
        home_title: homeSettings.title,
        home_desc: homeSettings.desc,
        home_video_link: homeSettings.videoLink,
        footer_desc: homeSettings.slogan,
        footer_copyright: homeSettings.copyright,
        maintenance_mode: homeSettings.maintenance_mode,
        affiliate_enabled: homeSettings.affiliate_enabled,
        ui_logo: uiSettings.logo,
        ui_favicon: uiSettings.favicon,
        event_concept: eventConceptSettings.concept,
        event_effects_intensity: eventConceptSettings.intensity,
        event_banner_enabled: eventConceptSettings.bannerEnabled ? 'true' : 'false',
        event_banner_text: eventConceptSettings.bannerText,
        event_banner_cta_label: eventConceptSettings.bannerCtaLabel,
        event_banner_cta_href: eventConceptSettings.bannerCtaHref,
        event_primary_color: eventConceptSettings.primaryColor,
        event_secondary_color: eventConceptSettings.secondaryColor,
        event_button_color: eventConceptSettings.buttonColor,
        event_particle_color: eventConceptSettings.particleColor,
        event_apply_global_colors: eventConceptSettings.applyGlobalColors ? 'true' : 'false',
        telegram_bot_token: telegramSettings.telegram_bot_token,
          telegram_chat_id: telegramSettings.telegram_chat_id,
          groq_api_key: telegramSettings.groq_api_key,

        contact_hotline: contactSettings.hotline,
        contact_email: contactSettings.email,
        contact_facebook: contactSettings.facebook,
        contact_zalo: contactSettings.zalo,
        contact_tiktok: contactSettings.tiktok,
        contact_map_iframe: contactSettings.map_iframe,
        contact_address: contactSettings.address,
        contact_working_hours: contactSettings.working_hours,
        discount_HOC_VIEN: discountSettings.discount_HOC_VIEN,
        login_title1: loginSettings.title1,
        login_title2: loginSettings.title2,
        login_subtitle: loginSettings.subtitle,
        login_features_list: JSON.stringify(loginSettings.features),
        home_features_title: homeFeatures.title,
        home_features_desc: homeFeatures.desc,
        home_features_list: JSON.stringify(homeFeatures.list),
        home_services_title: homeServices.title,
        home_services_desc: homeServices.desc,
        home_services_list: JSON.stringify(homeServices.list),
        home_stats_orders: homeStats.orders,
        home_stats_revenue: homeStats.revenue,
        home_stats_users: homeStats.users,
        home_stats_growth: homeStats.growth
      };
      const responses = await Promise.all([
        fetch('/api/admin/settings', { credentials: 'include',
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify(payload)
        }),
        fetch('/api/admin/pages/home-furniro', { credentials: 'include',
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            title: 'Cấu hình Giao diện Furniro TQ Academy',
            content: JSON.stringify(furniroCms)
          })
        })
      ]);
      invalidateClientCache('/api/settings');
      invalidateClientCache('/api/pages/home-furniro');
      if (responses.some(res => !res.ok)) throw new Error('save failed');
      window.dispatchEvent(
        new CustomEvent(EVENT_CONCEPT_UPDATED_EVENT, { detail: eventConceptSettings })
      );
      MySwal.fire({ icon: 'success', title: 'Thành công', text: 'Đã lưu toàn bộ cấu hình & giao diện!' })
    } catch (err) {
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể lưu cài đặt' });
    }
  };

  const handleSendNotification = async () => {
    if (!notifTitle || !notifContent) {
      return MySwal.fire({ icon: 'warning', title: 'Chưa đủ thông tin', text: 'Vui lòng nhập tiêu đề và nội dung thông báo.' });
    }
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch('/api/admin/notifications', { credentials: 'include',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ title: notifTitle, content: notifContent, type: notifType })
      });
      if (res.ok) {
        invalidateClientCache('/api/notifications');
        MySwal.fire({ icon: 'success', title: 'Đã phát sóng!', text: 'Thông báo đã được gửi đến tất cả người dùng.' });
        setNotifTitle('');
        setNotifContent('');
        loadNotifications(true);
      } else {
        MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể gửi thông báo.' });
      }
    } catch (err) {
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Đã xảy ra lỗi kết nối.' });
    }
  };

  const handleDeleteNotification = async (id: string) => {
    const result = await MySwal.fire({
      title: 'Xóa thông báo này?',
      text: "Người dùng sẽ không nhìn thấy thông báo này nữa.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Đồng ý, Xóa',
      cancelButtonText: 'Hủy'
    });
    if (!result.isConfirmed) return;

    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch(`/api/admin/notifications/${id}`, { credentials: 'include',
        method: 'DELETE',
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      if (res.ok) {
        invalidateClientCache('/api/notifications');
        MySwal.fire('Đã xóa', 'Xóa thông báo thành công', 'success');
        loadNotifications(true);
      } else {
        MySwal.fire('Lỗi', 'Không thể xóa', 'error');
      }
    } catch (err) {
      MySwal.fire('Lỗi', 'Có lỗi xảy ra', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="academy-page-title text-on-surface">Cài đặt hệ thống</h1>
        <p className="text-on-surface-variant font-body-md text-sm md:text-base">Quản lý cấu hình, giao diện và thông tin liên hệ của Website</p>
      </div>

      <div className="glass-panel p-4 md:p-6 space-y-6">
        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-outline-variant/30 pb-3 mt-4">
          {['home', 'event_concept', 'landing', 'login_ui', 'contact', 'ui', 'pages', 'notifications', 'telegram', 'ai'].map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 text-xs font-semibold transition-colors rounded-lg flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === tab 
                  ? 'bg-[#EAF3FD] text-[#0A54C2] dark:bg-[#143560] dark:text-[#8EC5FF]' 
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low dark:hover:bg-white/5'
              }`}
            >
              {tab === 'home' && (
                <>
                  <span className="material-symbols-outlined text-sm">home</span>
                  Cấu hình chung
                </>
              )}
              {tab === 'event_concept' && (
                <>
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  Concept sự kiện
                </>
              )}
              {tab === 'landing' && (
                <>
                  <span className="material-symbols-outlined text-sm">web</span>
                  Giao diện Trang chủ
                </>
              )}
              {tab === 'login_ui' && (
                <>
                  <span className="material-symbols-outlined text-sm">login</span>
                  Giao diện Đăng nhập
                </>
              )}
              {tab === 'contact' && (
                <>
                  <span className="material-symbols-outlined text-sm">contact_support</span>
                  Liên hệ
                </>
              )}
              {tab === 'ui' && (
                <>
                  <span className="material-symbols-outlined text-sm">palette</span>
                  Giao diện
                </>
              )}
              {tab === 'pages' && (
                <>
                  <span className="material-symbols-outlined text-sm">article</span>
                  Nội dung trang
                </>
              )}

              
              {tab === 'telegram' && (
                <>
                  <span className="material-symbols-outlined text-sm">smart_toy</span>
                  API & Bot
                </>
              )}
              {tab === 'ai' && (
                <>
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  Trợ lý AI
                </>
              )}
              {tab === 'notifications' && (
                <>
                  <span className="material-symbols-outlined text-sm">campaign</span>
                  Phát thông báo
                </>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="min-h-[300px]">
          {activeTab === 'ai' && <AiFeatureFlagsCard />}

          {activeTab === 'event_concept' && (
            <EventConceptSettingsPanel
              value={eventConceptSettings}
              onChange={(next) => {
                eventConceptDirtyRef.current = true;
                setEventConceptSettings(next);
              }}
              onQuickSave={handleSave}
            />
          )}

          {activeTab === 'home' && (
            <div className="space-y-4 max-w-2xl">
              <div className="space-y-2 p-4 rounded-xl bg-orange-500/10 border border-orange-500/30 mb-6">
                <div className="flex items-center justify-between">
                  <label className="text-base font-bold text-orange-400 flex items-center gap-2">
                    <span className="material-symbols-outlined">engineering</span>
                    Chế độ Bảo trì Web
                  </label>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      className="sr-only peer"
                      checked={homeSettings.maintenance_mode === 'true'}
                      onChange={(e) => setHomeSettings({...homeSettings, maintenance_mode: e.target.checked ? 'true' : 'false'})}
                    />
                    <div className="w-11 h-6 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                  </label>
                </div>
                <p className="text-sm text-orange-400/80 mt-2">Khi bật, tất cả người dùng (trừ Admin) sẽ bị chuyển hướng đến trang Bảo trì hệ thống.</p>
              </div>
              <div className="space-y-2 p-4 rounded-xl bg-surface-variant/30 border border-outline-variant/30 mb-6">
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="affiliate-enabled" className="text-base font-bold text-on-surface flex items-center gap-2 cursor-pointer">
                    <span className="material-symbols-outlined" aria-hidden="true">handshake</span>
                    Chương trình tiếp thị liên kết
                  </label>
                  <label className="relative inline-flex shrink-0 items-center cursor-pointer">
                    <input
                      id="affiliate-enabled"
                      type="checkbox"
                      role="switch"
                      aria-describedby="affiliate-enabled-hint"
                      className="sr-only peer"
                      checked={homeSettings.affiliate_enabled === 'true'}
                      onChange={(e) => setHomeSettings({...homeSettings, affiliate_enabled: e.target.checked ? 'true' : 'false'})}
                    />
                    <div className="w-11 h-6 bg-surface-variant peer-focus-visible:ring-2 peer-focus-visible:ring-primary rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                  </label>
                </div>
                <p id="affiliate-enabled-hint" className="text-sm text-on-surface-variant mt-2">Mặc định đang tắt. Khi bật, học viên thấy mục giới thiệu trong menu và dùng được chương trình. Nhấn &quot;Lưu thay đổi&quot; để áp dụng.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Slogan</label>
                <RichTextEditor 
                  value={homeSettings.slogan}
                  onChange={(val) => setHomeSettings({...homeSettings, slogan: val})}
                  placeholder="Nhập slogan / mô tả Footer..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link Video Banner</label>
                <input 
                  type="text" 
                  value={homeSettings.videoLink}
                  onChange={(e) => setHomeSettings({...homeSettings, videoLink: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập link video banner..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Copyright Footer</label>
                <input 
                  type="text" 
                  value={homeSettings.copyright}
                  onChange={(e) => setHomeSettings({...homeSettings, copyright: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="VD: © 2026 TQ Academy. Tất cả quyền được bảo lưu."
                />
              </div>
            </div>
          )}

          {activeTab === 'contact' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl">
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Hotline</label>
                <input 
                  type="text" 
                  value={contactSettings.hotline}
                  onChange={(e) => setContactSettings({...contactSettings, hotline: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập hotline..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Email</label>
                <input 
                  type="email" 
                  value={contactSettings.email}
                  onChange={(e) => setContactSettings({...contactSettings, email: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập email..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link Facebook</label>
                <input 
                  type="text" 
                  value={contactSettings.facebook}
                  onChange={(e) => setContactSettings({...contactSettings, facebook: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập link facebook..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link Zalo / Số điện thoại (Zalo.me)</label>
                <input 
                  type="text" 
                  value={contactSettings.zalo}
                  onChange={(e) => setContactSettings({...contactSettings, zalo: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập link zalo..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link TikTok</label>
                <input 
                  type="text" 
                  value={contactSettings.tiktok}
                  onChange={(e) => setContactSettings({...contactSettings, tiktok: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập link TikTok..."
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-label-sm text-on-surface">Địa chỉ</label>
                <input 
                  type="text" 
                  value={contactSettings.address}
                  onChange={(e) => setContactSettings({...contactSettings, address: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập địa chỉ..."
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-label-sm text-on-surface">Giờ làm việc</label>
                <textarea 
                  rows={2}
                  value={contactSettings.working_hours}
                  onChange={(e) => setContactSettings({...contactSettings, working_hours: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập giờ làm việc..."
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-label-sm text-on-surface">Mã nhúng Bản đồ Google Maps (iframe)</label>
                <input 
                  type="text" 
                  value={contactSettings.map_iframe}
                  onChange={(e) => setContactSettings({...contactSettings, map_iframe: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder='VD: <iframe src="https://www.google.com/maps/embed?..." ...></iframe>'
                />
              </div>
            </div>
          )}

          {activeTab === 'ui' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link Logo</label>
                <input 
                  type="text" 
                  value={uiSettings.logo}
                  onChange={(e) => setUiSettings({...uiSettings, logo: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập đường dẫn logo (URL)..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Link Favicon</label>
                <input 
                  type="text" 
                  value={uiSettings.favicon}
                  onChange={(e) => setUiSettings({...uiSettings, favicon: e.target.value})}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Nhập đường dẫn favicon (URL)..."
                />
              </div>
            </div>
          )}
          {activeTab === 'pages' && (
            <div className="space-y-4 max-w-4xl">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="space-y-2 md:w-1/3">
                  <label className="text-sm font-label-sm text-on-surface">Chọn trang để sửa</label>
                  <select 
                    value={selectedPage}
                    onChange={(e) => setSelectedPage(e.target.value)}
                    className="input-glass w-full text-on-surface bg-surface"
                  >
                    <option value="terms">Điều khoản dịch vụ</option>
                    <option value="privacy">Chính sách bảo mật</option>
                  </select>
                </div>
                <div className="space-y-2 flex-1">
                  <label className="text-sm font-label-sm text-on-surface">Tiêu đề trang</label>
                  <input 
                    type="text" 
                    value={pageTitle}
                    onChange={(e) => setPageTitle(e.target.value)}
                    className="input-glass w-full text-on-surface placeholder-white/30"
                    placeholder="VD: Điều khoản sử dụng..."
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Nội dung HTML / Văn bản</label>
                <RichTextEditor 
                  value={pageContent}
                  onChange={(val) => setPageContent(val)}
                  placeholder="Nhập nội dung..."
                />
              </div>
            </div>
          )}

          
          {activeTab === 'telegram' && (
            <div className="space-y-6 max-w-2xl animate-fade-in-up">
              <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/30">
                <p className="text-sm text-blue-400 font-medium">Hệ thống sẽ gửi thông báo (đơn hàng mới, đăng ký, đăng nhập...) về Telegram của bạn qua Bot này.</p>
              </div>
              <div className="space-y-4 bg-surface/50 border border-outline-variant/30 rounded-xl p-6">
                <div className="space-y-2">
                  <label className="text-sm font-label-sm text-on-surface">Telegram Bot Token</label>
                  <input
                    type="text"
                    value={telegramSettings.telegram_bot_token || ''}
                    onChange={(e) => setTelegramSettings({ ...telegramSettings, telegram_bot_token: e.target.value })}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2 text-on-surface focus:outline-none focus:border-primary transition-colors"
                    placeholder="VD: 123456789:ABCdefGHIjklMNOpqr"
                  />
                  <p className="text-xs text-on-surface-variant">Tạo bot mới tại @BotFather để lấy Token.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-label-sm text-on-surface">Telegram Chat ID</label>
                  <input
                    type="text"
                    value={telegramSettings.telegram_chat_id || ''}
                    onChange={(e) => setTelegramSettings({ ...telegramSettings, telegram_chat_id: e.target.value })}
                    className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2 text-on-surface focus:outline-none focus:border-primary transition-colors"
                    placeholder="VD: 123456789"
                  />
                  <p className="text-xs text-on-surface-variant">ID của tài khoản hoặc group muốn nhận thông báo (Lấy từ @userinfobot).</p>
                  </div>
                  <div className="space-y-2 mt-4 pt-4 border-t border-outline-variant/30">
                    <label className="text-sm font-label-sm text-on-surface">Groq API Key (Dành cho AI Chatbot)</label>
                    <input
                      type="text"
                      value={telegramSettings.groq_api_key || ''}
                      onChange={(e) => setTelegramSettings({ ...telegramSettings, groq_api_key: e.target.value })}
                      className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-2 text-on-surface focus:outline-none focus:border-primary transition-colors"
                      placeholder="VD: gsk_..."
                    />
                    <p className="text-xs text-on-surface-variant">AI sẽ sử dụng mã này để phản hồi tự động. Lấy mã tại console.groq.com.</p>
                  </div>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-6 max-w-2xl">
              <div className="p-4 rounded-xl bg-orange-500/10 border border-orange-500/30">
                <p className="text-sm text-orange-400 font-medium">Thông báo sẽ được gửi và hiển thị ở mục Chuông Thông báo của tất cả người dùng trên hệ thống.</p>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Tiêu đề thông báo</label>
                <input 
                  type="text" 
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                  placeholder="Ví dụ: Lớp thực hành tuần này đổi sang 19:00!"
                />
              </div>
              
              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Mục đích thông báo</label>
                <select 
                  value={notifType}
                  onChange={(e) => setNotifType(e.target.value)}
                  className="input-glass w-full text-on-surface placeholder-white/30"
                >
                  <option value="ADMIN_PROMO" className="bg-surface text-on-surface">🎉 Khuyến mãi / Sự kiện</option>
                  <option value="ADMIN_INFO" className="bg-surface text-on-surface">ℹ️ Thông tin chung</option>
                  <option value="ADMIN_WARN" className="bg-surface text-on-surface">⚠️ Cảnh báo / Bảo trì</option>
                  <option value="ADMIN_SUCCESS" className="bg-surface text-on-surface">✅ Thông báo thành công</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-label-sm text-on-surface">Nội dung chi tiết</label>
                <textarea 
                  rows={4}
                  value={notifContent}
                  onChange={(e) => setNotifContent(e.target.value)}
                  className="input-glass w-full text-on-surface placeholder-white/30 resize-none py-3"
                  placeholder="Nhập nội dung thông báo..."
                />
              </div>
              <div className="flex justify-end pt-4 border-b border-white/10 pb-6">
                <button 
                  onClick={handleSendNotification}
                  className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-2.5 rounded-xl font-medium transition-colors flex items-center gap-2 shadow-[0_0_15px_rgba(249,115,22,0.3)]"
                >
                  <span className="material-symbols-outlined">campaign</span>
                  Phát sóng ngay
                </button>
              </div>

              <div className="mt-8">
                <h3 className="text-xl font-bold text-on-surface mb-4">Lịch sử thông báo đã gửi</h3>
                <div className="space-y-3">
                  {notifications.map((n: any) => (
                    <div key={n.id} className="bg-surface-variant/20 p-4 rounded-xl border border-outline-variant/20 flex justify-between items-start gap-4 hover:bg-surface-variant/40 transition-colors">
                      <div>
                        <h4 className="font-bold text-on-surface">{n.title}</h4>
                        <p className="text-sm text-on-surface-variant mt-1 line-clamp-2">{n.content}</p>
                        <span className="text-xs text-on-surface-variant/70 mt-2 block">{new Date(n.createdAt).toLocaleString('vi-VN')}</span>
                      </div>
                      <button 
                        onClick={() => handleDeleteNotification(n.id)}
                        className="text-red-400 hover:text-red-300 p-2 bg-red-500/10 hover:bg-red-500/20 rounded-lg transition-colors shrink-0"
                        title="Xóa thông báo"
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  ))}
                  {notifications.length === 0 && (
                    <p className="text-on-surface-variant text-center py-4">Chưa có thông báo nào</p>
                  )}
                </div>
              </div>
            </div>
          )}
          {activeTab === 'login_ui' && (
            <div className="space-y-8 animate-fade-in-up max-w-4xl">
              <div className="bg-surface/50 border border-outline-variant/30 rounded-xl p-6 space-y-4">
                <h3 className="text-xl font-bold text-on-surface border-b border-outline-variant/30 pb-2">Nội dung Trang Đăng nhập</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-on-surface">Tiêu đề dòng 1</label>
                    <input type="text" className="input-glass w-full" value={loginSettings.title1} onChange={e => setLoginSettings({...loginSettings, title1: e.target.value})} placeholder="VD: Kiến tạo chuẩn mực" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-on-surface">Tiêu đề dòng 2</label>
                    <input type="text" className="input-glass w-full" value={loginSettings.title2} onChange={e => setLoginSettings({...loginSettings, title2: e.target.value})} placeholder="VD: truyền thông số." />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <label className="text-sm font-medium text-on-surface">Mô tả ngắn</label>
                    <input type="text" className="input-glass w-full" value={loginSettings.subtitle} onChange={e => setLoginSettings({...loginSettings, subtitle: e.target.value})} placeholder="VD: Hệ thống vận hành tự động..." />
                  </div>
                </div>

                <div className="space-y-4 mt-8">
                  <div className="flex items-center justify-between">
                    <h4 className="text-lg font-semibold text-primary">Danh sách Tính năng (Tối đa 3) <a href="https://fonts.google.com/icons?icon.set=Material+Symbols" target="_blank" rel="noreferrer" className="text-sm font-normal text-blue-400 hover:underline ml-2">(Tra cứu mã Icon)</a></h4>
                    <button onClick={() => setLoginSettings({...loginSettings, features: [...loginSettings.features, { icon: 'star', color: 'text-cyan-400', title: 'Tính năng mới', desc: 'Mô tả tính năng' }]})} className="btn-primary py-1.5 px-3 text-sm">
                      <span className="material-symbols-outlined text-sm mr-1">add</span> Thêm Tính năng
                    </button>
                  </div>
                  
                  {loginSettings.features.map((item, index) => (
                    <div key={index} className="flex flex-col gap-3 p-4 bg-background/50 rounded-lg border border-outline-variant/30">
                      <div className="flex justify-between items-center">
                         <span className="font-bold text-on-surface-variant">Tính năng #{index + 1}</span>
                         <button onClick={() => setLoginSettings({...loginSettings, features: loginSettings.features.filter((_, i) => i !== index)})} className="text-red-400 hover:text-red-300">
                           <span className="material-symbols-outlined">delete</span>
                         </button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        <input type="text" placeholder="Tiêu đề (VD: Tăng tương tác)" className="input-glass" value={item.title} onChange={e => { const newList = [...loginSettings.features]; newList[index].title = e.target.value; setLoginSettings({...loginSettings, features: newList}); }} />
                        <input type="text" placeholder="Icon (VD: thumb_up)" className="input-glass" value={item.icon} onChange={e => { const newList = [...loginSettings.features]; newList[index].icon = e.target.value; setLoginSettings({...loginSettings, features: newList}); }} />
                        <input type="text" placeholder="Màu Icon (Tailwind class, VD: text-blue-400)" className="input-glass" value={item.color} onChange={e => { const newList = [...loginSettings.features]; newList[index].color = e.target.value; setLoginSettings({...loginSettings, features: newList}); }} />
                      </div>
                      <input type="text" placeholder="Mô tả" className="input-glass w-full" value={item.desc} onChange={e => { const newList = [...loginSettings.features]; newList[index].desc = e.target.value; setLoginSettings({...loginSettings, features: newList}); }} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'landing' && (
            <div className="space-y-6 animate-fade-in-up max-w-5xl">
              <div className="p-4 rounded-xl bg-[#EAF3FD] dark:bg-[#143560] border border-[#3385F0]/30 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-[#1B2124] dark:text-white font-medium">
                  Chỉnh sửa trực tiếp toàn bộ nội dung, ảnh, nút bấm và tiêu đề trên <strong>Trang chủ, Khóa học, Tài liệu &amp; Liên hệ</strong>. Admin cũng có thể bấm nút <strong>“Sửa nhanh giao diện”</strong> ở góc trái dưới Trang chủ để gõ sửa tại chỗ.
                </p>
                <button
                  type="button"
                  onClick={() => setFurniroCms(DEFAULT_PUBLIC_UI_CMS)}
                  className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-xs font-semibold text-on-surface hover:bg-surface-container"
                >
                  Khôi phục mặc định
                </button>
              </div>

              {/* 1. HERO SECTION */}
              <div className="bg-surface border border-outline-variant rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-on-surface border-b border-outline-variant pb-2">
                  1. Khối Mở đầu (Hero Studio &amp; Thẻ nổi nền kem)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Dòng nhãn nhỏ phía trên</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.hero.eyebrow}
                      onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, eyebrow: e.target.value } })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Tiêu đề chính — Dòng 1</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.hero.titleLine1}
                      onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, titleLine1: e.target.value } })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Tiêu đề chính — Dòng 2</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.hero.titleLine2}
                      onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, titleLine2: e.target.value } })}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Đoạn mô tả giới thiệu</label>
                    <textarea
                      rows={2}
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.hero.description}
                      onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, description: e.target.value } })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Ảnh chính Khung mở đầu (Hero)</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                        value={furniroCms.hero.heroImage}
                        onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, heroImage: e.target.value } })}
                      />
                      <CmsUploadButton
                        slotKey="hero"
                        label="Ảnh chính Khung mở đầu (Hero)"
                        onUploaded={(url) =>
                          setFurniroCms((prev) => ({
                            ...prev,
                            hero: { ...prev.hero, heroImage: url },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Nút chính (Chữ &amp; Đường dẫn)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        className="input-glass px-3 py-2 rounded-lg text-sm"
                        value={furniroCms.hero.primaryCtaLabel}
                        onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, primaryCtaLabel: e.target.value } })}
                      />
                      <input
                        type="text"
                        className="input-glass px-3 py-2 rounded-lg text-sm"
                        value={furniroCms.hero.primaryCtaHref}
                        onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, primaryCtaHref: e.target.value } })}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Nút phụ (Chữ &amp; Đường dẫn)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        className="input-glass px-3 py-2 rounded-lg text-sm"
                        value={furniroCms.hero.secondaryCtaLabel}
                        onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, secondaryCtaLabel: e.target.value } })}
                      />
                      <input
                        type="text"
                        className="input-glass px-3 py-2 rounded-lg text-sm"
                        value={furniroCms.hero.secondaryCtaHref}
                        onChange={e => setFurniroCms({ ...furniroCms, hero: { ...furniroCms.hero, secondaryCtaHref: e.target.value } })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. BROWSE CATEGORIES (3 CARDS) */}
              <div className="bg-surface border border-outline-variant rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-on-surface border-b border-outline-variant pb-2">
                  2. Hệ Sinh Thái Học Tập (3 Thẻ Danh mục)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Tiêu đề mục</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.rangeTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, rangeTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Mô tả mục</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.rangeSubtitle}
                      onChange={e => setFurniroCms({ ...furniroCms, rangeSubtitle: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {furniroCms.categories.map((cat, idx) => (
                    <div key={idx} className="p-3.5 rounded-lg border border-outline-variant bg-background space-y-2">
                      <span className="text-xs font-bold text-primary">Danh mục #{idx + 1}</span>
                      <input
                        type="text"
                        placeholder="Tên danh mục"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={cat.label}
                        onChange={e => {
                          const next = [...furniroCms.categories];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setFurniroCms({ ...furniroCms, categories: next });
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Mô tả phụ"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={cat.subtitle}
                        onChange={e => {
                          const next = [...furniroCms.categories];
                          next[idx] = { ...next[idx], subtitle: e.target.value };
                          setFurniroCms({ ...furniroCms, categories: next });
                        }}
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Link ảnh (/images/...)"
                          className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                          value={cat.image}
                          onChange={e => {
                            const next = [...furniroCms.categories];
                            next[idx] = { ...next[idx], image: e.target.value };
                            setFurniroCms({ ...furniroCms, categories: next });
                          }}
                        />
                        <CmsUploadButton
                          slotKey={`ecosystem-${idx}`}
                          label={`Ảnh Hệ sinh thái #0${idx + 1}`}
                          onUploaded={(url) => {
                            setFurniroCms((prev) => {
                              const next = [...prev.categories];
                              next[idx] = { ...next[idx], image: url };
                              return { ...prev, categories: next };
                            });
                          }}
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Đường dẫn (/academy)"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={cat.href}
                        onChange={e => {
                          const next = [...furniroCms.categories];
                          next[idx] = { ...next[idx], href: e.target.value };
                          setFurniroCms({ ...furniroCms, categories: next });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. COURSES HEADING & ROOMS CAROUSEL */}
              <div className="bg-surface border border-outline-variant rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-on-surface border-b border-outline-variant pb-2">
                  3. Tiêu đề Khóa học &amp; Băng truyền Không gian Lớp học
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Tiêu đề phần Khóa học</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.coursesTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, coursesTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Dòng hướng dẫn dưới tiêu đề Khóa học</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.coursesSubtitle}
                      onChange={e => setFurniroCms({ ...furniroCms, coursesSubtitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Tiêu đề Băng truyền (Nền cát ấm)</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.roomsTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, roomsTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Mô tả Băng truyền</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.roomsDescription}
                      onChange={e => setFurniroCms({ ...furniroCms, roomsDescription: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  {furniroCms.rooms.map((slide, idx) => (
                    <div key={idx} className="p-3 rounded-lg border border-outline-variant bg-background space-y-2">
                      <span className="text-xs font-bold text-primary">Slide #{idx + 1}</span>
                      <input
                        type="text"
                        placeholder="Nhãn phụ"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={slide.tag}
                        onChange={e => {
                          const next = [...furniroCms.rooms];
                          next[idx] = { ...next[idx], tag: e.target.value };
                          setFurniroCms({ ...furniroCms, rooms: next });
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Tiêu đề slide"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={slide.title}
                        onChange={e => {
                          const next = [...furniroCms.rooms];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setFurniroCms({ ...furniroCms, rooms: next });
                        }}
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Ảnh (/images/...)"
                          className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                          value={slide.image}
                          onChange={e => {
                            const next = [...furniroCms.rooms];
                            next[idx] = { ...next[idx], image: e.target.value };
                            setFurniroCms({ ...furniroCms, rooms: next });
                          }}
                        />
                        <CmsUploadButton
                          slotKey={`room-${idx}`}
                          label={`Ảnh Trải nghiệm #0${idx + 1}`}
                          onUploaded={(url) => {
                            setFurniroCms((prev) => {
                              const next = [...prev.rooms];
                              next[idx] = { ...next[idx], image: url };
                              return { ...prev, rooms: next };
                            });
                          }}
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Link (/documents)"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={slide.href}
                        onChange={e => {
                          const next = [...furniroCms.rooms];
                          next[idx] = { ...next[idx], href: e.target.value };
                          setFurniroCms({ ...furniroCms, rooms: next });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. GALLERY & 4 GUARANTEES & SUBPAGE BANNERS */}
              <div className="bg-surface border border-outline-variant rounded-xl p-5 space-y-4">
                <h3 className="text-base font-bold text-on-surface border-b border-outline-variant pb-2">
                  4. Bộ ghép ảnh #TQAcademy, 4 Cam kết &amp; Tiêu đề Banner trang con
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Banner trang Khóa học</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.academyBannerTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, academyBannerTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Banner trang Tài liệu</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.documentsBannerTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, documentsBannerTitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-on-surface-variant mb-1">Banner trang Liên hệ</label>
                    <input
                      type="text"
                      className="input-glass w-full px-3 py-2 rounded-lg text-sm"
                      value={furniroCms.contactBannerTitle}
                      onChange={e => setFurniroCms({ ...furniroCms, contactBannerTitle: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                  {furniroCms.features.map((feat, idx) => (
                    <div key={idx} className="p-3 rounded-lg border border-outline-variant bg-background space-y-2">
                      <span className="text-xs font-bold text-primary">Cam kết #{idx + 1}</span>
                      <input
                        type="text"
                        placeholder="Mã Icon Material"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={feat.icon}
                        onChange={e => {
                          const next = [...furniroCms.features];
                          next[idx] = { ...next[idx], icon: e.target.value };
                          setFurniroCms({ ...furniroCms, features: next });
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Tiêu đề cam kết"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={feat.title}
                        onChange={e => {
                          const next = [...furniroCms.features];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setFurniroCms({ ...furniroCms, features: next });
                        }}
                      />
                      <input
                        type="text"
                        placeholder="Mô tả ngắn"
                        className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                        value={feat.text}
                        onChange={e => {
                          const next = [...furniroCms.features];
                          next[idx] = { ...next[idx], text: e.target.value };
                          setFurniroCms({ ...furniroCms, features: next });
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-on-surface-variant mb-2">
                    3 Ảnh Không gian Lớp học cuối trang (Tải ảnh từ máy hoặc dán link ảnh)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {furniroCms.galleryImages.slice(0, 3).map((imgUrl, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          placeholder={`Ảnh không gian #${idx + 1}`}
                          className="input-glass w-full px-2.5 py-1.5 rounded text-xs"
                          value={imgUrl}
                          onChange={e => {
                            const next = [...furniroCms.galleryImages];
                            next[idx] = e.target.value;
                            setFurniroCms({ ...furniroCms, galleryImages: next });
                          }}
                        />
                        <CmsUploadButton
                          slotKey={`gallery-${idx}`}
                          label={`Ảnh Không gian lớp học #0${idx + 1}`}
                          onUploaded={(url) => {
                            setFurniroCms((prev) => {
                              const next = [...prev.galleryImages];
                              next[idx] = url;
                              return { ...prev, galleryImages: next };
                            });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {activeTab !== 'notifications' && activeTab !== 'ai' && (
        <div className="flex justify-start pt-4 border-t border-white/10">
          <button 
            onClick={handleSave}
            className="btn-primary px-6 py-2.5 rounded-full font-body-md font-bold flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-sm">save</span>
            Lưu thay đổi
          </button>
        </div>
        )}
      </div>
    </div>
  );
}
