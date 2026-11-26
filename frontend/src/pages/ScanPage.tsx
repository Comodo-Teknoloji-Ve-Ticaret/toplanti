import CameraswitchIcon from '@mui/icons-material/Cameraswitch'
import FlashOnIcon from '@mui/icons-material/FlashOn'
import FlashOffIcon from '@mui/icons-material/FlashOff'
import SearchIcon from '@mui/icons-material/PersonSearch'
import GpsFixedIcon from '@mui/icons-material/GpsFixed'
import GpsOffIcon from '@mui/icons-material/GpsOff'
import CloudOffIcon from '@mui/icons-material/CloudOff'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import ErrorIcon from '@mui/icons-material/Cancel'
import WarningIcon from '@mui/icons-material/WarningAmber'
import KeyboardIcon from '@mui/icons-material/Keyboard'
import {
  Alert, Avatar, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, InputAdornment,
  List, ListItemAvatar, ListItemButton, ListItemText, Stack, TextField, Typography,
} from '@mui/material'
import QrScanner from 'qr-scanner'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '../api/client'
import type { DeskParticipant, Meeting, ScanResult } from '../api/types'
import { useNotify } from '../components/Notifier'
import { fmtDateTime, fmtTime } from '../lib/format'
import { useLoad } from '../lib/useLoad'

interface Fix { lat: number; lng: number; acc: number; at: number }
interface Queued { code: string; latitude: number | null; longitude: number | null; accuracy: number | null; clientTime: string }

const queueKey = (id: string) => `toplanti:kuyruk:${id}`
const readQueue = (id: string): Queued[] => { try { return JSON.parse(localStorage.getItem(queueKey(id)) ?? '[]') } catch { return [] } }
const writeQueue = (id: string, q: Queued[]) => { try { localStorage.setItem(queueKey(id), JSON.stringify(q)) } catch { /* depolama kapalı */ } }

/** Kısa bip: kabulde tiz, uyarıda pes, hatada iki pes. */
function beep(kind: 'ok' | 'warn' | 'err') {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const tones = kind === 'ok' ? [[1046, 0.12]] : kind === 'warn' ? [[523, 0.25]] : [[330, 0.15], [330, 0.15]]
    let t = ctx.currentTime
    for (const [f, d] of tones) {
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination)
      g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + d)
      o.start(t); o.stop(t + d); t += d + 0.06
    }
    setTimeout(() => ctx.close(), 1000)
  } catch { /* ses desteklenmiyor */ }
  navigator.vibrate?.(kind === 'ok' ? 120 : kind === 'warn' ? [80, 60, 80] : [200, 80, 200])
}

export default function ScanPage() {
  const { meetingId } = useParams()
  return meetingId ? <Scanner meetingId={meetingId} /> : <PickMeeting />
}

function PickMeeting() {
  const nav = useNavigate()
  const { data, loading } = useLoad(() => api.get<Meeting[]>('/meetings'), [])
  const list = (data ?? []).filter((m) => m.status === 'Active' || m.status === 'Draft')
  return (
    <Box sx={{ p: { xs: 2, md: 0 }, maxWidth: 640 }}>
      <Typography variant="h5" mb={0.5}>Okutma yapılacak toplantı</Typography>
      <Typography color="text.secondary" mb={2}>Size atanmış aktif toplantılar</Typography>
      {loading && <CircularProgress />}
      {!loading && list.length === 0 && <Alert severity="info">Size atanmış aktif bir toplantı yok. Yöneticinizden sizi toplantıya görevli olarak eklemesini isteyin.</Alert>}
      <Stack spacing={1.5}>
        {list.map((m) => (
          <Card key={m.id}>
            <CardActionArea onClick={() => nav(`/okut/${m.id}`)}>
              <CardContent>
                <Typography fontWeight={700}>{m.title}</Typography>
                <Typography variant="body2" color="text.secondary">{fmtDateTime(m.startsAt)}{m.venue ? ` · ${m.venue}` : ''}</Typography>
                <Typography variant="body2" mt={1}><b>{m.attended}</b> / {m.invited} giriş</Typography>
              </CardContent>
            </CardActionArea>
          </Card>
        ))}
      </Stack>
    </Box>
  )
}

function Scanner({ meetingId }: { meetingId: string }) {
  const notify = useNotify()
  const nav = useNavigate()
  const video = useRef<HTMLVideoElement>(null)
  const scanner = useRef<QrScanner | null>(null)
  const fix = useRef<Fix | null>(null)
  const last = useRef<{ code: string; at: number }>({ code: '', at: 0 })
  const busy = useRef(false)
  const [gps, setGps] = useState<Fix | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const [camError, setCamError] = useState<string | null>(null)
  const [cameras, setCameras] = useState<QrScanner.Camera[]>([])
  const [camIndex, setCamIndex] = useState(0)
  const [flash, setFlash] = useState<boolean | null>(null)
  const [result, setResult] = useState<ScanResult | null>(null)
  const [counts, setCounts] = useState<{ invited: number; attended: number } | null>(null)
  const [queue, setQueue] = useState<Queued[]>(() => readQueue(meetingId))
  const [search, setSearch] = useState(false)
  const [typed, setTyped] = useState('')
  const { data: meeting, error: meetingError } = useLoad(() => api.get<Meeting>(`/meetings/${meetingId}`), [meetingId])

  useEffect(() => { if (meeting) setCounts({ invited: meeting.invited, attended: meeting.attended }) }, [meeting])

  // Konum: sürekli izlenir; her okutmaya son konum eklenir.
  useEffect(() => {
    if (!navigator.geolocation) { setGpsError('Bu cihaz konum desteklemiyor'); return }
    const id = navigator.geolocation.watchPosition(
      (p) => { const f = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; fix.current = f; setGps(f); setGpsError(null) },
      (e) => setGpsError(e.code === e.PERMISSION_DENIED ? 'Konum izni verilmedi' : 'Konum alınamıyor'),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  const show = useCallback((r: ScanResult) => {
    setResult(r)
    setCounts({ invited: r.invited, attended: r.attended })
    beep(r.result === 'Accepted' ? 'ok' : r.result === 'Duplicate' ? 'warn' : 'err')
  }, [])

  const location = () => {
    const f = fix.current
    return f && Date.now() - f.at < 120000 ? { latitude: f.lat, longitude: f.lng, accuracy: f.acc } : { latitude: null, longitude: null, accuracy: null }
  }

  const submit = useCallback(async (code: string) => {
    const now = Date.now()
    if (busy.current || (code === last.current.code && now - last.current.at < 3500)) return
    last.current = { code, at: now }
    busy.current = true
    const payload: Queued = { code, ...location(), clientTime: new Date().toISOString() }
    try {
      show(await api.post<ScanResult>(`/meetings/${meetingId}/scan`, payload))
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        const q = [...readQueue(meetingId), payload]
        writeQueue(meetingId, q)
        setQueue(q)
        beep('warn')
        notify('İnternet yok: okutma kuyruğa alındı, bağlantı gelince gönderilecek.', 'warning')
      } else {
        beep('err')
        notify(e instanceof Error ? e.message : 'Hata', 'error')
      }
    } finally {
      busy.current = false
    }
  }, [meetingId, notify, show])

  // Kuyruktaki (çevrimdışı) okutmaları gönder
  const flush = useCallback(async () => {
    let q = readQueue(meetingId)
    while (q.length) {
      try { await api.post<ScanResult>(`/meetings/${meetingId}/scan`, q[0]) }
      catch (e) { if (e instanceof ApiError && e.status === 0) break }
      q = q.slice(1)
      writeQueue(meetingId, q)
      setQueue(q)
    }
  }, [meetingId])
  useEffect(() => {
    const t = setInterval(() => { if (readQueue(meetingId).length) flush() }, 10000)
    window.addEventListener('online', flush)
    return () => { clearInterval(t); window.removeEventListener('online', flush) }
  }, [flush, meetingId])

  // Kamera
  useEffect(() => {
    if (!video.current) return
    const s = new QrScanner(video.current, (r) => submit(r.data.trim()), {
      preferredCamera: 'environment', highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 8, returnDetailedScanResult: true,
    })
    scanner.current = s
    let cancelled = false
    s.start()
      .then(async () => {
        if (cancelled) return
        setCamError(null)
        try {
          setFlash((await s.hasFlash()) ? false : null)
          setCameras(await QrScanner.listCameras(true))
        } catch { /* fener/kamera listesi desteklenmiyor */ }
      })
      .catch(() => { if (!cancelled) setCamError('Kameraya erişilemedi. Tarayıcı izinlerini kontrol edin (sayfa HTTPS üzerinden açılmalı).') })
    return () => { cancelled = true; s.stop(); s.destroy(); scanner.current = null }
  }, [submit])

  // Sonuç kartı birkaç saniye sonra kendiliğinden kapanır (sıradaki kişi için hazır)
  useEffect(() => {
    if (!result) return
    const t = setTimeout(() => setResult(null), result.result === 'Accepted' ? 2600 : 4500)
    return () => clearTimeout(t)
  }, [result])

  const switchCamera = async () => {
    if (!scanner.current || cameras.length < 2) return
    const next = (camIndex + 1) % cameras.length
    setCamIndex(next)
    await scanner.current.setCamera(cameras[next].id)
  }

  const toggleFlash = async () => {
    if (!scanner.current) return
    await scanner.current.toggleFlash()
    setFlash(scanner.current.isFlashOn())
  }

  if (meetingError) return <Alert severity="error" sx={{ m: 2 }}>{meetingError}</Alert>

  const rate = counts?.invited ? Math.round((counts.attended * 100) / counts.invited) : 0
  return (
    <Box sx={{ maxWidth: 720, mx: 'auto' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: { xs: 2, md: 0 }, py: 1.5 }} spacing={1}>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={800} noWrap>{meeting?.title ?? '…'}</Typography>
          <Stack direction="row" spacing={0.5} mt={0.5} flexWrap="wrap" useFlexGap>
            {gps ? <Chip size="small" color={gps.acc <= 50 ? 'success' : 'warning'} icon={<GpsFixedIcon />} label={`Konum ±${Math.round(gps.acc)} m`} />
              : <Chip size="small" color="default" icon={<GpsOffIcon />} label={gpsError ?? 'Konum bekleniyor…'} />}
            {queue.length > 0 && <Chip size="small" color="warning" icon={<CloudOffIcon />} label={`${queue.length} bekleyen`} onClick={flush} />}
          </Stack>
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{counts?.attended ?? '–'}<Typography component="span" color="text.secondary">/{counts?.invited ?? '–'}</Typography></Typography>
          <Typography variant="caption" color="text.secondary">giriş · %{rate}</Typography>
        </Box>
      </Stack>

      <Box sx={{ position: 'relative', bgcolor: '#000', aspectRatio: { xs: '3 / 4', sm: '4 / 3' }, borderRadius: { md: 3 }, overflow: 'hidden' }}>
        <video ref={video} style={{ width: '100%', height: '100%', objectFit: 'cover' }} muted playsInline />
        {camError && <Alert severity="error" sx={{ position: 'absolute', top: 16, left: 16, right: 16 }}>{camError}</Alert>}
        <Stack direction="row" spacing={1} sx={{ position: 'absolute', bottom: 12, right: 12 }}>
          {flash !== null && <IconButton onClick={toggleFlash} sx={{ bgcolor: 'rgba(0,0,0,.5)', color: '#fff' }} aria-label="Fener">{flash ? <FlashOffIcon /> : <FlashOnIcon />}</IconButton>}
          {cameras.length > 1 && <IconButton onClick={switchCamera} sx={{ bgcolor: 'rgba(0,0,0,.5)', color: '#fff' }} aria-label="Kamera değiştir"><CameraswitchIcon /></IconButton>}
        </Stack>
        {result && <ResultOverlay r={result} onClose={() => setResult(null)} />}
      </Box>

      <Stack spacing={1.5} sx={{ p: { xs: 2, md: 0 }, mt: { md: 2 } }}>
        <Button variant="contained" size="large" startIcon={<SearchIcon />} onClick={() => setSearch(true)}>Kartını unutan: isimle bul</Button>
        <TextField
          placeholder="Kodu elle yaz veya el tipi okuyucu ile okut" value={typed} onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && typed.trim()) { submit(typed.trim()); setTyped('') } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><KeyboardIcon /></InputAdornment> } }}
        />
        {gpsError && <Alert severity="warning">{gpsError}. Okutma yine çalışır ancak konum kaydedilmez. Tarayıcı ayarlarından bu siteye konum izni verin.</Alert>}
        <Button onClick={() => nav('/okut')} color="inherit" size="small">Başka toplantı seç</Button>
      </Stack>
      <DeskSearch open={search} meetingId={meetingId} onClose={() => setSearch(false)} onResult={(r) => { setSearch(false); show(r) }} location={location} />
    </Box>
  )
}

function ResultOverlay({ r, onClose }: { r: ScanResult; onClose: () => void }) {
  const ok = r.result === 'Accepted'
  const warn = r.result === 'Duplicate'
  const bg = ok ? '#1B5E20' : warn ? '#E65100' : '#B71C1C'
  const Icon = ok ? CheckCircleIcon : warn ? WarningIcon : ErrorIcon
  const p = r.participant
  return (
    <Box onClick={onClose} sx={{ position: 'absolute', inset: 0, bgcolor: bg, color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 3, textAlign: 'center', animation: 'pop .18s ease-out', '@keyframes pop': { from: { opacity: 0, transform: 'scale(.96)' } } }}>
      <Icon sx={{ fontSize: 88, mb: 1 }} />
      <Typography variant="h4" fontWeight={900} letterSpacing={1}>{ok ? 'GİRİŞ ONAYLANDI' : warn ? 'TEKRAR OKUTMA' : r.result === 'WrongMeeting' ? 'BAŞKA TOPLANTI' : 'GEÇERSİZ KART'}</Typography>
      {p && <Typography variant="h5" mt={2} fontWeight={700}>{p.fullName}</Typography>}
      {p && (p.title || p.organization) && <Typography sx={{ opacity: 0.9 }}>{[p.title, p.organization].filter(Boolean).join(' · ')}</Typography>}
      {p?.categoryName && <Chip label={p.categoryName} sx={{ mt: 1.5, bgcolor: p.categoryColor ?? '#fff', color: '#fff', fontWeight: 800, border: '2px solid #fff' }} />}
      <Typography mt={2} sx={{ opacity: 0.95 }}>{r.message}</Typography>
      {warn && r.firstCheckInAt && <Typography variant="body2" sx={{ opacity: 0.85 }}>İlk giriş: {fmtTime(r.firstCheckInAt)}</Typography>}
      {r.outsideGeofence && <Chip sx={{ mt: 1.5, bgcolor: 'rgba(255,255,255,.2)', color: '#fff' }} label={`Dikkat: salondan ${Math.round(r.distanceMeters ?? 0)} m uzakta okutuldu`} />}
      <Typography variant="caption" sx={{ position: 'absolute', bottom: 12, opacity: 0.7 }}>Kapatmak için dokunun</Typography>
    </Box>
  )
}

function DeskSearch({ open, meetingId, onClose, onResult, location }: {
  open: boolean; meetingId: string; onClose: () => void; onResult: (r: ScanResult) => void
  location: () => { latitude: number | null; longitude: number | null; accuracy: number | null }
}) {
  const notify = useNotify()
  const [q, setQ] = useState('')
  const [list, setList] = useState<DeskParticipant[]>([])
  useEffect(() => { if (open) { setQ(''); setList([]) } }, [open])
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return }
    const t = setTimeout(() => api.get<DeskParticipant[]>(`/meetings/${meetingId}/participants/desk?q=${encodeURIComponent(q)}`).then(setList).catch(() => {}), 250)
    return () => clearTimeout(t)
  }, [q, meetingId])

  const checkIn = async (p: DeskParticipant) => {
    try { onResult(await api.post<ScanResult>(`/meetings/${meetingId}/checkin-manual`, { participantId: p.id, ...location(), clientTime: new Date().toISOString() })) }
    catch (e) { notify(e instanceof Error ? e.message : 'Hata', 'error') }
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>İsimle giriş</DialogTitle>
      <DialogContent>
        <TextField autoFocus placeholder="Ad, soyad veya kurum (en az 2 harf)" value={q} onChange={(e) => setQ(e.target.value)} sx={{ mt: 1 }} />
        <List>
          {list.map((p) => (
            <ListItemButton key={p.id} onClick={() => checkIn(p)} disabled={!!p.checkedInAt}>
              <ListItemAvatar><Avatar sx={{ bgcolor: p.categoryColor ?? 'grey.500' }}>{p.fullName.slice(0, 1)}</Avatar></ListItemAvatar>
              <ListItemText primary={p.fullName} secondary={[p.title, p.organization, p.categoryName].filter(Boolean).join(' · ')} />
              {p.checkedInAt ? <Chip size="small" color="success" label={`Geldi ${fmtTime(p.checkedInAt)}`} /> : <Chip size="small" color="primary" label="Giriş yap" />}
            </ListItemButton>
          ))}
          {q.trim().length >= 2 && list.length === 0 && <Typography color="text.secondary" sx={{ p: 2 }}>Sonuç yok.</Typography>}
        </List>
      </DialogContent>
    </Dialog>
  )
}
