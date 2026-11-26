import QrIcon from '@mui/icons-material/QrCode2'
import PlaceIcon from '@mui/icons-material/PlaceOutlined'
import InsightsIcon from '@mui/icons-material/InsightsOutlined'
import SendIcon from '@mui/icons-material/SendOutlined'
import LockIcon from '@mui/icons-material/LockOutlined'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import { Alert, Box, Button, IconButton, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { DEMO } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { appPath } from '../lib/paths'
import { errorMessage } from '../components/Notifier'

const features = [
  { icon: <QrIcon />, title: 'QR yaka kartı', text: 'Excel\'den aktarılan her katılımcıya tahmin edilemez kodlu kart; tek tıkla toplu baskı.' },
  { icon: <PlaceIcon />, title: 'Konumlu giriş', text: 'Görevliler telefon kamerasıyla okutur; her girişin saati, kapısı ve konumu kaydedilir.' },
  { icon: <InsightsIcon />, title: 'Canlı rapor', text: 'Davetlilerin kaçta kaçı geldi, hangi saatte, hangi kapıdan — anlık ve Excel\'e aktarılabilir.' },
  { icon: <SendIcon />, title: 'Toplu bildirim', text: 'E-posta (QR ekli davetiye), Gupshup ile WhatsApp ve SMS ile katılımcılara tek seferde ulaşın.' },
]

export default function LoginPage() {
  const { user, login, ready } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [userName, setUserName] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (ready && user) return <Navigate to={user.role === 'Staff' ? '/okut' : '/'} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const u = await login(userName, password)
      const from = (loc.state as { from?: string } | null)?.from
      nav(u.mustChangePassword ? '/profil' : from && from !== '/giris' ? from : u.role === 'Staff' ? '/okut' : '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' } }}>
      <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', justifyContent: 'center', p: 8, color: '#fff',
        background: 'radial-gradient(circle at 20% 20%, #3654C7 0%, #1F3A93 45%, #121F55 100%)' }}>
        <Stack direction="row" spacing={1.5} alignItems="center" mb={5}>
          <Box component="img" src={appPath('/favicon.svg')} alt="" sx={{ width: 44, height: 44, borderRadius: 2, boxShadow: 3 }} />
          <Typography variant="h5">Toplantı Takip</Typography>
        </Stack>
        <Typography variant="h4" sx={{ maxWidth: 520, mb: 2, lineHeight: 1.25 }}>
          Davetten girişe, girişten rapora — toplantınızın her adımı tek ekranda.
        </Typography>
        <Typography sx={{ opacity: 0.8, maxWidth: 520, mb: 5 }}>
          Yaka kartını basın, kapıda telefonla okutun, kimin geldiğini anında görün.
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, maxWidth: 620 }}>
          {features.map((f) => (
            <Paper key={f.title} sx={{ p: 2, bgcolor: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.15)', backdropFilter: 'blur(4px)' }} elevation={0}>
              <Stack direction="row" spacing={1} alignItems="center" mb={0.5}>{f.icon}<Typography fontWeight={700}>{f.title}</Typography></Stack>
              <Typography variant="body2" sx={{ opacity: 0.85 }}>{f.text}</Typography>
            </Paper>
          ))}
        </Box>
      </Box>
      <Box sx={{ display: 'grid', placeItems: 'center', p: 3, bgcolor: 'background.default' }}>
        <Paper component="form" onSubmit={submit} variant="outlined" sx={{ p: { xs: 3, sm: 5 }, width: '100%', maxWidth: 420 }}>
          <Stack spacing={2.5}>
            <Box>
              <Box sx={{ width: 48, height: 48, borderRadius: 3, bgcolor: 'primary.main', color: '#fff', display: 'grid', placeItems: 'center', mb: 2 }}><LockIcon /></Box>
              <Typography variant="h5">Giriş yap</Typography>
              <Typography color="text.secondary" variant="body2">Yönetici, görevli veya izleyici hesabınızla.</Typography>
            </Box>
            {DEMO && (
              <Alert severity="info">
                <b>Demo sürümü</b> — bir hesaba tıklayın:
                <Stack direction="row" spacing={1} mt={1} flexWrap="wrap" useFlexGap>
                  {[['admin', 'Admin2026!guvenli', 'Yönetici'], ['gorevli1', 'Gorevli2026!', 'Görevli'], ['izleyici', 'Gorevli2026!', 'İzleyici']].map(([u, p, l]) => (
                    <Button key={u} size="small" variant="outlined" onClick={() => { setUserName(u); setPassword(p) }}>{l}</Button>
                  ))}
                </Stack>
              </Alert>
            )}
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="Kullanıcı adı" value={userName} onChange={(e) => setUserName(e.target.value)} autoComplete="username" autoFocus required size="medium" />
            <TextField
              label="Şifre" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required size="medium"
              slotProps={{ input: { endAdornment: (
                <InputAdornment position="end"><IconButton onClick={() => setShow(!show)} edge="end" aria-label="Şifreyi göster">{show ? <VisibilityOff /> : <Visibility />}</IconButton></InputAdornment>
              ) } }}
            />
            <Button type="submit" variant="contained" size="large" disabled={busy}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</Button>
            <Typography variant="caption" color="text.secondary" textAlign="center">
              5 hatalı denemede hesap 15 dakika kilitlenir. Oturumunuz şifreli bağlantı ve kısa ömürlü anahtarlarla korunur.
            </Typography>
          </Stack>
        </Paper>
      </Box>
    </Box>
  )
}
