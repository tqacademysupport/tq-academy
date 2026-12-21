'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useRole } from '@/context/RoleContext'

function AffiliatePage() {
  const router = useRouter()
  const { user } = useRole()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<any>(null)
  const [copySuccess, setCopySuccess] = useState(false)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const res = await fetch('/api/referrals', { credentials: 'include',
        headers: { ...(localStorage.getItem('tq_token') ? { Authorization: `Bearer ${localStorage.getItem('tq_token')}` } : {}) },
      })
      const d = await res.json()
      if (d.success) {
        if (!d.affiliateEnabled) {
          router.push('/dashboard')
          return
        }
        setData(d)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const referralLink =
    typeof window !== 'undefined' && data?.referralCode
      ? `${window.location.origin}/register?ref=${data.referralCode}`
      : ''

  const handleCopy = () => {
    if (!referralLink) return
    navigator.clipboard.writeText(referralLink)
    setCopySuccess(true)
    setTimeout(() => setCopySuccess(false), 2000)
  }

  const fmt = (val: number) => new Intl.NumberFormat('vi-VN').format(Number(val) || 0)

  if (loading) {
    return (
      <div className="space-y-5 max-w-5xl mx-auto">
        <div className="h-24 tq-card animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-44 tq-card animate-pulse" />
          <div className="h-44 tq-card animate-pulse" />
        </div>
      </div>
    )
  }

  const milestoneCount = Number(data?.milestoneCount || 3)
  const milestoneReward = Number(data?.milestoneReward || 50000)
  const totalValid = Number(data?.totalValidReferrals || 0)
  const currentProgress = totalValid % milestoneCount
  const progressPercent = Math.min(100, (currentProgress / milestoneCount) * 100)

  const totalEarned =
    data?.rewards
      ?.filter((r: any) => r.status === 'COMPLETED')
      .reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0) || 0
  const pendingEarned =
    data?.rewards
      ?.filter((r: any) => r.status === 'PENDING')
      .reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0) || 0

  return (
    <div className="space-y-5 max-w-5xl mx-auto w-full min-w-0">
      <div className="tq-card p-5 flex items-center gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-[#eaf2ff] dark:bg-[#086fb5]/20 flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[#086fb5] dark:text-[#7dc1ff] text-2xl">
            handshake
          </span>
        </div>
        <div className="min-w-0">
          <h1 className="academy-page-title text-on-surface">Giới thiệu bạn bè &amp; Hoa hồng</h1>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
            Chia sẻ liên kết cá nhân của {user?.name || 'bạn'} và nhận {fmt(milestoneReward)} đ cho mỗi {milestoneCount} thành viên mới đăng ký hợp lệ.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
        <div className="tq-card p-5 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-on-surface">Liên kết giới thiệu của bạn</h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1 leading-relaxed">
              Gửi liên kết này cho bạn bè. Khi đủ {milestoneCount} lượt đăng ký hợp lệ, phần thưởng sẽ được cộng sau khi học vụ xét duyệt.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-2 w-full">
            <input
              type="text"
              readOnly
              value={referralLink}
              className="flex-1 min-w-0 w-full bg-surface-container/60 border border-outline-variant rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-mono text-[#086fb5] dark:text-[#7dc1ff] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="btn-primary w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">
                {copySuccess ? 'check' : 'content_copy'}
              </span>
              {copySuccess ? 'Đã sao chép' : 'Sao chép'}
            </button>
          </div>
        </div>

        <div className="tq-card p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-semibold text-on-surface-variant">Tiến độ mốc thưởng</span>
              <span className="text-xs font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                {currentProgress} / {milestoneCount} người
              </span>
            </div>
            <div className="w-full bg-surface-container rounded-full h-2 overflow-hidden">
              <div
                className="bg-[#086fb5] h-2 rounded-full transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-on-surface-variant mt-2">
              Tổng lượt giới thiệu hợp lệ: <strong className="text-on-surface tabular-nums">{totalValid}</strong> người
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="tq-kpi">
              <span className="text-xs text-on-surface-variant">Đã nhận</span>
              <strong className="mt-1 block text-lg sm:text-xl font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                +{fmt(totalEarned)} đ
              </strong>
            </div>
            <div className="tq-kpi">
              <span className="text-xs text-on-surface-variant">Đang chờ duyệt</span>
              <strong className="mt-1 block text-lg sm:text-xl font-bold tabular-nums text-[#f05a28]">
                +{fmt(pendingEarned)} đ
              </strong>
            </div>
          </div>
        </div>
      </div>

      <div className="tq-card overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant">
          <h2 className="text-base font-bold text-on-surface">Lịch sử giới thiệu</h2>
        </div>
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse whitespace-nowrap min-w-[600px]">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container/60 text-on-surface-variant text-xs font-semibold">
                <th className="px-5 py-3">Thời gian</th>
                <th className="px-5 py-3">Chi tiết</th>
                <th className="px-5 py-3">Hoa hồng</th>
                <th className="px-5 py-3">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/60 text-sm">
              {!data?.rewards?.length ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-sm text-on-surface-variant">
                    Chưa có ai đăng ký qua liên kết của bạn.
                  </td>
                </tr>
              ) : (
                data.rewards.map((r: any) => (
                  <tr key={r.id} className="hover:bg-surface-container/35 transition-colors">
                    <td className="px-5 py-3.5 text-xs text-on-surface-variant tabular-nums">
                      {new Date(r.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-on-surface">{r.reason || 'Hoa hồng giới thiệu'}</div>
                      <div className="text-xs text-on-surface-variant">
                        {r.referredUser?.name} {r.referredUser?.email}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-bold tabular-nums text-[#086fb5] dark:text-[#7dc1ff]">
                      {fmt(r.amount)} đ
                    </td>
                    <td className="px-5 py-3.5">
                      {r.status === 'COMPLETED' && (
                        <span className="inline-flex rounded-full bg-[#eaf2ff] dark:bg-[#086fb5]/20 px-2.5 py-0.5 text-xs font-semibold text-[#086fb5] dark:text-[#7dc1ff]">
                          Đã duyệt
                        </span>
                      )}
                      {r.status === 'PENDING' && (
                        <span className="inline-flex rounded-full bg-[#fff0e7] dark:bg-[#f05a28]/15 px-2.5 py-0.5 text-xs font-semibold text-[#c9471a] dark:text-[#ff9c78]">
                          Chờ duyệt
                        </span>
                      )}
                      {r.status === 'REJECTED' && (
                        <span
                          className="inline-flex rounded-full bg-rose-50 dark:bg-rose-950/40 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
                          title={r.reason || ''}
                        >
                          Từ chối
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default AffiliatePage
