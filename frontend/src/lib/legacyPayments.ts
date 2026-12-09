const paymentDetails = /ngân hàng|chuyển khoản|nạp (?:tiền|học phí)|tổng nạp|số dư|số tài khoản|hoàn tiền|cộng tiền|balance|vietqr|sepay|mbbank|momo|nâng cấp đại lý|\/dashboard\/(?:admin\/)?(?:deposits?|transactions|refunds|upgrade)(?:\b|\/)/iu

export function mentionsLegacyPayments(text: string) {
  return paymentDetails.test(text.normalize('NFC')) || isLegacyPaymentMessage(text)
}

export function isLegacyPaymentMessage(text: string) {
  return /\[(?:INVOICE|INVOICE_CANCELLED|PAYMENT_SUCCESS):/i.test(text)
}

export function isLearningNotice(notice: { title?: string; content?: string }) {
  return !mentionsLegacyPayments([notice.title, notice.content].join(' '))
}
