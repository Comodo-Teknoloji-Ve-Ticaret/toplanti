import PrintIcon from '@mui/icons-material/Print'
import DoneIcon from '@mui/icons-material/DoneAll'
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api/client'
import type { Badge, Meeting, Paged, Participant } from '../api/types'
import { errorMessage, useNotify } from '../components/Notifier'
import { fmtDateLong } from '../lib/format'
import { badgeSizes } from './meeting/BadgesTab'

type Printable = Badge & { qr: string }

async function collectIds(meetingId: string, filter: string) {
  const status = filter === 'unprinted' ? 'kartBasilmadi' : undefined
  const categoryId = filter.startsWith('cat:') ? filter.slice(4) : undefined
  const ids: string[] = []
  for (let page = 1; ; page++) {
    const r = await api.get<Paged<Participant>>(`/meetings/${meetingId}/participants${qs({ status, categoryId, page, pageSize: 1000 })}`)
    ids.push(...r.items.map((p) => p.id))
    if (ids.length >= r.total || r.items.length === 0) return ids
  }
}

export default function BadgePrintPage() {
  const { meetingId = '' } = useParams()
  const [params] = useSearchParams()
  const notify = useNotify()
  const size = badgeSizes[(params.get('boyut') as keyof typeof badgeSizes) ?? 'a6'] ?? badgeSizes.a6
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [badges, setBadges] = useState<Printable[] | null>(null)
  const [error, setError] = useState('')
  const [marked, setMarked] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        setMeeting(await api.get<Meeting>(`/meetings/${meetingId}`))
        const ids = params.get('ids')?.split(',').filter(Boolean) ?? await collectIds(meetingId, params.get('filtre') ?? 'all')
        if (ids.length === 0) { setBadges([]); return }
        const list = await api.post<Badge[]>(`/meetings/${meetingId}/participants/badges`, { ids })
        const withQr = await Promise.all(list.map(async (b) => ({ ...b, qr: await QRCode.toDataURL(b.badgeCode, { margin: 0, width: 360, errorCorrectionLevel: 'M' }) })))
        setBadges(withQr)
      } catch (e) { setError(errorMessage(e)) }
    })()
  }, [meetingId, params])

  const markPrinted = async () => {
    if (!badges) return
    try {
      await api.post(`/meetings/${meetingId}/participants/badges/printed`, { ids: badges.map((b) => b.id) })
      setMarked(true)
      notify(`${badges.length} kart "basıldı" olarak işaretlendi.`)
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  if (error) return <Alert severity="error" sx={{ m: 3 }}>{error}</Alert>
  if (!badges || !meeting) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}><CircularProgress /><Typography mt={2}>Kartlar hazırlanıyor…</Typography></Box>

  const small = size.h < 80
  return (
    <Box sx={{ bgcolor: '#E9ECF2', minHeight: '100vh', '@media print': { bgcolor: '#fff' } }}>
      <style>{`@page { size: A4; margin: 8mm; } @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`}</style>
      <Stack className="no-print" direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" justifyContent="space-between" sx={{ p: 2, bgcolor: '#fff', borderBottom: '1px solid #ddd', position: 'sticky', top: 0, zIndex: 2, color: '#111' }}>
        <Box><Typography fontWeight={800}>{meeting.title} — yaka kartları</Typography><Typography variant="body2" color="text.secondary">{badges.length} kart · {size.w}×{size.h} mm</Typography></Box>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" startIcon={<PrintIcon />} onClick={() => window.print()} disabled={!badges.length}>Yazdır</Button>
          <Button variant="outlined" startIcon={<DoneIcon />} onClick={markPrinted} disabled={marked || !badges.length}>{marked ? 'İşaretlendi' : 'Basıldı olarak işaretle'}</Button>
        </Stack>
      </Stack>
      {badges.length === 0 && <Alert severity="info" sx={{ m: 3 }}>Seçilen filtrede basılacak kart yok.</Alert>}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4mm', justifyContent: 'center', p: '6mm', '@media print': { p: 0, gap: '2mm', justifyContent: 'flex-start' } }}>
        {badges.map((b) => (
          <Box key={b.id} sx={{
            width: `${size.w}mm`, height: `${size.h}mm`, bgcolor: '#fff', color: '#111', border: '0.3mm dashed #bbb', borderRadius: '3mm', overflow: 'hidden',
            display: 'flex', flexDirection: small ? 'row' : 'column', breakInside: 'avoid', pageBreakInside: 'avoid', boxShadow: '0 1px 4px rgba(0,0,0,.08)', '@media print': { boxShadow: 'none' },
          }}>
            {!small && (
              <Box sx={{ bgcolor: '#1F3A93', color: '#fff', px: '4mm', py: '3mm', textAlign: 'center' }}>
                <Typography sx={{ fontSize: '3.6mm', fontWeight: 800, lineHeight: 1.15 }}>{meeting.title}</Typography>
                <Typography sx={{ fontSize: '2.6mm', opacity: 0.85 }}>{fmtDateLong(meeting.startsAt)}</Typography>
              </Box>
            )}
            <Box sx={{ flex: 1, display: 'flex', flexDirection: small ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: small ? '3mm' : '2mm', p: small ? '3mm' : '4mm', textAlign: small ? 'left' : 'center' }}>
              <Box sx={{ flex: small ? 1 : undefined, minWidth: 0 }}>
                <Typography sx={{ fontSize: small ? '4.6mm' : `${b.fullName.length > 22 ? 6 : 7.2}mm`, fontWeight: 900, lineHeight: 1.05, wordBreak: 'break-word' }}>{b.fullName}</Typography>
                {b.title && <Typography sx={{ fontSize: small ? '2.8mm' : '3.6mm', mt: '1mm' }}>{b.title}</Typography>}
                {b.organization && <Typography sx={{ fontSize: small ? '3mm' : '4mm', fontWeight: 700 }}>{b.organization}</Typography>}
                {small && b.categoryName && <Typography sx={{ fontSize: '2.8mm', fontWeight: 800, color: b.categoryColor ?? '#555', mt: '1mm', textTransform: 'uppercase' }}>{b.categoryName}</Typography>}
              </Box>
              <Box component="img" src={b.qr} alt="" sx={{ width: small ? '30mm' : `${Math.min(size.w * 0.48, 52)}mm`, height: 'auto', imageRendering: 'pixelated', mt: small ? 0 : '2mm' }} />
            </Box>
            {!small && (
              <Box sx={{ bgcolor: b.categoryColor ?? '#555', color: '#fff', textAlign: 'center', py: '2.2mm', fontSize: '4.4mm', fontWeight: 900, letterSpacing: '0.6mm', textTransform: 'uppercase' }}>
                {b.categoryName ?? 'Katılımcı'}
              </Box>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
