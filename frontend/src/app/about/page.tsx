'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import TopNavbar from '@/components/layout/TopNavbar';
import Footer from '@/components/layout/Footer';
import { useRole } from '@/context/RoleContext';
import { fetchPublicPage, setClientCache } from '@/lib/clientCache';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';

const MySwal = withReactContent(Swal);

const defaultData = {
  hero: {
    title: 'Về TQ Academy',
    desc: 'Trung tâm đào tạo thực chiến về Facebook Ads, TikTok Ads và vận hành livestream — lộ trình rõ ràng, giảng viên kèm sát và ca học được trung tâm sắp xếp bài bản.',
  },
  vision: {
    title: 'Tầm nhìn',
    desc: 'Trở thành học viện đào tạo thương mại điện tử và quảng cáo thực chiến đáng tin cậy, giúp học viên ứng dụng trực tiếp vào hoạt động kinh doanh thực tế.',
  },
  mission: {
    title: 'Sứ mệnh',
    desc: 'Chuẩn hóa quy trình học đi đôi với hành: kèm sửa bài trực tiếp trên chiến dịch thật, lưu trữ video buổi học và tài liệu cập nhật liên tục.',
  },
  stats: [
    { value: '100%', label: 'Thực hành trên chiến dịch thật' },
    { value: '2 trong 1', label: 'Học trực tuyến & xem lại video' },
    { value: '1 - 1', label: 'Hỗ trợ học vụ & xếp ca học' },
  ] as { value: string; label: string }[],
  teamTitle: 'Đội ngũ giảng viên & học vụ',
  teamDesc: 'Đồng hành từ lúc xếp lớp, sửa bài thực tế đến khi học viên tự vận hành hiệu quả.',
  team: [] as { name: string; role: string; avatar: string }[]
};

export default function AboutPage() {
  const { role } = useRole();
  const isAdmin = role === 'ADMIN';
  
  const [data, setData] = useState<any>(defaultData);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPublicPage('about')
      .then(resData => {
        if (resData && resData.content) {
          try {
            setData(JSON.parse(resData.content));
          } catch(e) {}
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    try {
      const token = localStorage.getItem('tq_token');
      const res = await fetch('/api/admin/pages/about', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ title: 'Giới thiệu', content: JSON.stringify(data) })
      });
      if (res.ok) {
        setClientCache('/api/pages/about', { title: 'Giới thiệu', content: JSON.stringify(data) });
        MySwal.fire({ icon: 'success', title: 'Lưu thành công', toast: true, position: 'top-end', timer: 2000, showConfirmButton: false });
        setIsEditing(false);
      }
    } catch (err) {
      MySwal.fire({ icon: 'error', title: 'Lỗi', text: 'Không thể lưu thay đổi' });
    }
  };

  const editClass = isEditing ? 'outline-none ring-2 ring-primary/30 ring-dashed rounded px-1 cursor-text transition-all bg-primary/5' : '';

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col relative bg-background">
        <TopNavbar />
        <main className="flex-1 flex items-center justify-center py-24 text-sm text-on-surface-variant">
          Đang tải nội dung giới thiệu...
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col relative">
      <TopNavbar />

      {isAdmin && (
        <div className="fixed bottom-6 right-6 z-50 flex gap-2.5">
          {isEditing ? (
            <>
              <button type="button" onClick={() => setIsEditing(false)} className="bg-surface border border-outline-variant text-on-surface hover:bg-surface-container px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-1.5">
                Hủy
              </button>
              <button type="button" onClick={handleSave} className="bg-[#086fb5] hover:bg-[#065a94] !text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-1.5 transition-colors">
                <span className="material-symbols-outlined text-[18px]">save</span>
                Lưu thay đổi
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setIsEditing(true)} className="bg-[#086fb5] hover:bg-[#065a94] !text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-1.5 transition-colors">
              <span className="material-symbols-outlined text-[18px]">edit</span>
              Chỉnh sửa trang
            </button>
          )}
        </div>
      )}

      <main className={`tqs tqs-container flex-1 ${isEditing ? 'border-4 border-dashed border-primary/50' : ''}`}>
        
        {/* Hero Section */}
        <section className="tqs-hero !block text-center">
          <div className="max-w-3xl mx-auto flex flex-col items-center">
            <span className="tqs-eyebrow">TQ ACADEMY · ĐÀO TẠO THỰC CHIẾN</span>
            <h1
              className={`mx-auto text-center ${editClass}`}
              contentEditable={isEditing}
              suppressContentEditableWarning
              onBlur={e => setData({...data, hero: {...data.hero, title: e.currentTarget.textContent}})}
            >{data.hero.title}</h1>

            <p
              className={`mx-auto text-center ${editClass}`}
              contentEditable={isEditing}
              suppressContentEditableWarning
              onBlur={e => setData({...data, hero: {...data.hero, desc: e.currentTarget.textContent}})}
            >{data.hero.desc}</p>
          </div>
        </section>

        {/* Mission/Vision Section */}
        <section className="tqs-section">
          <div className="tqs-duo">
            <div className={`tqs-buy ${isEditing ? 'ring-2 ring-primary/50' : ''}`}>
              <h2 
                className={`mb-3 ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, vision: {...data.vision, title: e.currentTarget.textContent}})}
              >{data.vision.title}</h2>
              <p 
                className={`tqs-muted ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, vision: {...data.vision, desc: e.currentTarget.textContent}})}
              >{data.vision.desc}</p>
            </div>

            <div className={`tqs-buy ${isEditing ? 'ring-2 ring-primary/50' : ''}`}>
              <h2 
                className={`mb-3 ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, mission: {...data.mission, title: e.currentTarget.textContent}})}
              >{data.mission.title}</h2>
              <p 
                className={`tqs-muted ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, mission: {...data.mission, desc: e.currentTarget.textContent}})}
              >{data.mission.desc}</p>
            </div>
          </div>
        </section>

        {/* Stats Strip */}
        {(isEditing || (Array.isArray(data.stats) && data.stats.length > 0)) && (
        <section className={`tqs-section tqs-buy ${isEditing ? 'ring-2 ring-primary/50' : ''}`}>
          <div className="flex flex-wrap justify-center gap-8">
            {data.stats.map((stat: any, index: number) => (
              <div key={index} className="text-center relative group min-w-[150px]">
                {isEditing && (
                  <button 
                    onClick={() => {
                      const newStats = [...data.stats];
                      newStats.splice(index, 1);
                      setData({...data, stats: newStats});
                    }}
                    className="absolute -top-4 -right-4 bg-red-500/80 hover:bg-red-500 text-white w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20"
                    title="Xóa số liệu này"
                  >
                    <span className="material-symbols-outlined text-sm">close</span>
                  </button>
                )}
                <div 
                  className={`text-3xl font-bold text-[#086fb5] mb-2 ${editClass}`}
                  contentEditable={isEditing}
                  suppressContentEditableWarning
                  onBlur={e => {
                    const newStats = [...data.stats];
                    newStats[index].value = e.currentTarget.textContent;
                    setData({...data, stats: newStats});
                  }}
                >{stat.value}</div>
                <div 
                  className={`text-sm font-semibold text-on-surface-variant uppercase tracking-wider mt-2 ${editClass}`}
                  contentEditable={isEditing}
                  suppressContentEditableWarning
                  onBlur={e => {
                    const newStats = [...data.stats];
                    newStats[index].label = e.currentTarget.textContent;
                    setData({...data, stats: newStats});
                  }}
                >{stat.label}</div>
              </div>
            ))}
            {isEditing && (
              <button 
                onClick={() => {
                  setData({...data, stats: [...data.stats, { value: '0', label: 'Mới' }]});
                }}
                className="flex flex-col items-center justify-center border-2 border-dashed border-primary/50 hover:bg-primary/10 rounded-2xl p-6 transition-colors text-center min-w-[150px]"
              >
                <span className="material-symbols-outlined text-4xl text-primary mb-2">add_circle</span>
                <span className="font-label-sm text-primary uppercase">Thêm số liệu</span>
              </button>
            )}
          </div>
        </section>
        )}

        {/* Team Section */}
        {(isEditing || (Array.isArray(data.team) && data.team.length > 0)) && (
        <section className={`tqs-section ${isEditing ? 'ring-2 ring-primary/50' : ''}`}>
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-8">
              <h2 
                className={`mb-3 inline-block ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, teamTitle: e.currentTarget.textContent})}
              >{data.teamTitle}</h2>
              <p 
                className={`tqs-muted max-w-2xl mx-auto ${editClass}`}
                contentEditable={isEditing}
                suppressContentEditableWarning
                onBlur={e => setData({...data, teamDesc: e.currentTarget.textContent})}
              >{data.teamDesc}</p>
            </div>

            <div className="flex flex-wrap justify-center gap-6">
              {data.team.map((member: any, index: number) => (
                <div key={index} className="tqs-person text-center group relative w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.2rem)] min-w-[200px]">
                  {isEditing && (
                    <button 
                      onClick={() => {
                        const newTeam = [...data.team];
                        newTeam.splice(index, 1);
                        setData({...data, team: newTeam});
                      }}
                      className="absolute -top-4 -right-4 bg-red-500/80 hover:bg-red-500 text-white w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-20"
                      title="Xóa nhân sự này"
                    >
                      <span className="material-symbols-outlined text-sm">close</span>
                    </button>
                  )}
                  <div className="relative w-24 h-24 mx-auto mb-4 rounded-full overflow-hidden border-2 border-white/10 group-hover:border-primary/50 transition-colors">
                    <Image
                      src={member.avatar || 'https://lh3.googleusercontent.com/a/ACg8ocLw_w1B6G_J-YgH1x0jUo9n1f7_z8UvT3B-n-UfO9d7=s288-c-no'}
                      alt={member.name}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                  
                  {isEditing && (
                    <input 
                      className="w-full text-xs bg-surface-variant/50 p-1 rounded outline-none mb-3 text-on-surface text-center" 
                      placeholder="Nhập link ảnh..." 
                      value={member.avatar} 
                      onChange={e => {
                        const newTeam = [...data.team];
                        newTeam[index].avatar = e.target.value;
                        setData({...data, team: newTeam});
                      }} 
                    />
                  )}

                  <h3 
                    className={`text-lg font-bold text-on-surface mb-1 ${editClass}`}
                    contentEditable={isEditing}
                    suppressContentEditableWarning
                    onBlur={e => {
                      const newTeam = [...data.team];
                      newTeam[index].name = e.currentTarget.textContent;
                      setData({...data, team: newTeam});
                    }}
                  >{member.name}</h3>
                  
                  <p 
                    className={`text-sm font-medium text-primary ${editClass}`}
                    contentEditable={isEditing}
                    suppressContentEditableWarning
                    onBlur={e => {
                      const newTeam = [...data.team];
                      newTeam[index].role = e.currentTarget.textContent;
                      setData({...data, team: newTeam});
                    }}
                  >{member.role}</p>
                </div>
              ))}
              
              {isEditing && (
                <button 
                  onClick={() => {
                    setData({...data, team: [...data.team, { name: 'Tên mới', role: 'Vị trí', avatar: '' }]});
                  }}
                  className="bg-surface border-2 border-dashed border-primary/50 hover:bg-primary/10 rounded-2xl flex flex-col items-center justify-center p-6 min-h-[250px] transition-colors w-full sm:w-[calc(50%-0.75rem)] lg:w-[calc(25%-1.2rem)] min-w-[200px]"
                >
                  <span className="material-symbols-outlined text-4xl text-primary mb-2">person_add</span>
                  <span className="text-sm font-bold text-primary uppercase">Thêm nhân sự</span>
                </button>
              )}
            </div>
          </div>
        </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
