const tz = 'Europe/Istanbul'
const dt = new Intl.DateTimeFormat('tr-TR', { timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const dLong = new Intl.DateTimeFormat('tr-TR', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })
const tm = new Intl.DateTimeFormat('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit' })
const tms = new Intl.DateTimeFormat('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit' })

export const fmtDateTime = (s?: string | null) => (s ? dt.format(new Date(s)) : '—')
export const fmtDateLong = (s?: string | null) => (s ? dLong.format(new Date(s)) : '—')
export const fmtTime = (s?: string | null) => (s ? tm.format(new Date(s)) : '—')
export const fmtTimeSec = (s?: string | null) => (s ? tms.format(new Date(s)) : '—')
export const fmtNum = (n: number) => n.toLocaleString('tr-TR')
export const fmtPhone = (p?: string | null) => {
  if (!p) return ''
  if (p.length === 12 && p.startsWith('90')) return `+90 ${p.slice(2, 5)} ${p.slice(5, 8)} ${p.slice(8, 10)} ${p.slice(10)}`
  return `+${p}`
}

/** UTC ISO → <input type="datetime-local"> değeri (İstanbul saati). */
export function toLocalInput(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(new Date(iso).getTime() + 3 * 3600 * 1000)
  return d.toISOString().slice(0, 16)
}

/** <input type="datetime-local"> (İstanbul) → UTC ISO */
export function fromLocalInput(v: string) {
  if (!v) return null
  return new Date(`${v}:00+03:00`).toISOString()
}

export const channelLabel = { Email: 'E-posta', WhatsApp: 'WhatsApp', Sms: 'SMS' } as const
export const audienceLabel = { All: 'Tüm davetliler', Attended: 'Gelenler', NotAttended: 'Gelmeyenler', Category: 'Kategori' } as const
export const statusLabel = { Draft: 'Taslak', Active: 'Aktif', Completed: 'Tamamlandı', Cancelled: 'İptal' } as const
export const campaignStatusLabel = { Queued: 'Sırada', Sending: 'Gönderiliyor', Completed: 'Tamamlandı', Failed: 'Başarısız', Cancelled: 'İptal edildi' } as const
export const resultLabel = { Accepted: 'Kabul', Duplicate: 'Tekrar', Unknown: 'Geçersiz kart', WrongMeeting: 'Başka toplantı' } as const
export const resultColor = { Accepted: 'success', Duplicate: 'warning', Unknown: 'error', WrongMeeting: 'error' } as const
