'use client'

import React, { useState } from 'react'
import Swal from 'sweetalert2'
import withReactContent from 'sweetalert2-react-content'

const MySwal = withReactContent(Swal)

const fieldClass =
  'block w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50/70 dark:bg-[#0D1522] px-4 text-sm text-[#0F2942] dark:text-white transition-colors placeholder:text-slate-400 focus:border-[#102A4C] focus:bg-white dark:focus:bg-[#131C2B] focus:outline-none'

export default function ContactForm() {
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsSubmitting(true)

    const formData = new FormData(e.currentTarget)
    const data = {
      name: formData.get('name'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      subject: formData.get('subject'),
      message: formData.get('message'),
    }

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await res.json()

      if (res.ok) {
        MySwal.fire({
          icon: 'success',
          title: 'Đã gửi thành công!',
          text: 'Bộ phận học vụ sẽ liên hệ lại với bạn trong thời gian sớm nhất.',
        })
        ;(e.target as HTMLFormElement).reset()
      } else {
        MySwal.fire({
          icon: 'error',
          title: 'Lỗi',
          text: result.error || 'Có lỗi xảy ra khi gửi tin nhắn.',
        })
      }
    } catch {
      MySwal.fire({
        icon: 'error',
        title: 'Lỗi kết nối',
        text: 'Vui lòng kiểm tra lại kết nối mạng.',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-xs font-bold text-[#0F2942] dark:text-slate-200">
            Họ và tên của bạn *
          </label>
          <input
            type="text"
            id="name"
            name="name"
            required
            placeholder="Nguyễn Văn A"
            className={`${fieldClass} h-11`}
          />
        </div>

        <div>
          <label htmlFor="phone" className="mb-1.5 block text-xs font-bold text-[#0F2942] dark:text-slate-200">
            Số điện thoại
          </label>
          <input
            type="tel"
            id="phone"
            name="phone"
            placeholder="0912 345 678"
            className={`${fieldClass} h-11`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-bold text-[#0F2942] dark:text-slate-200">
            Địa chỉ Email *
          </label>
          <input
            type="email"
            id="email"
            name="email"
            required
            placeholder="hocvien@gmail.com"
            className={`${fieldClass} h-11`}
          />
        </div>

        <div>
          <label htmlFor="subject" className="mb-1.5 block text-xs font-bold text-[#0F2942] dark:text-slate-200">
            Chủ đề cần hỗ trợ
          </label>
          <select
            id="subject"
            name="subject"
            className={`${fieldClass} h-11 cursor-pointer`}
          >
            <option value="Tư vấn lộ trình & xếp lớp">Tư vấn lộ trình &amp; xếp lớp</option>
            <option value="Lịch khai giảng & ca học Live">Lịch khai giảng &amp; ca học Live</option>
            <option value="Hỗ trợ tài khoản học viên">Hỗ trợ tài khoản học viên</option>
            <option value="Khác">Khác</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="message" className="mb-1.5 block text-xs font-bold text-[#0F2942] dark:text-slate-200">
          Nội dung lời nhắn *
        </label>
        <textarea
          id="message"
          name="message"
          required
          rows={4}
          placeholder="Mình muốn hỏi về lịch học lớp thực chiến..."
          className={`${fieldClass} py-3 resize-y`}
        />
      </div>

      <div className="pt-1">
        <button
          type="submit"
          disabled={isSubmitting}
          className="furniro-btn-gold h-11 w-full sm:w-52 px-6 text-sm font-semibold disabled:opacity-50"
          style={{ color: '#FFFFFF' }}
        >
          <span>{isSubmitting ? 'Đang gửi...' : 'Gửi yêu cầu hỗ trợ'}</span>
          {!isSubmitting && (
            <span className="material-symbols-outlined text-[17px]">send</span>
          )}
        </button>
      </div>
    </form>
  )
}
