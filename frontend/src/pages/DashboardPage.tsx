import AddIcon from '@mui/icons-material/Add'
import EventIcon from '@mui/icons-material/EventOutlined'
import GroupsIcon from '@mui/icons-material/GroupsOutlined'
import HowToRegIcon from '@mui/icons-material/HowToRegOutlined'
import PercentIcon from '@mui/icons-material/PercentOutlined'
import PlaceIcon from '@mui/icons-material/PlaceOutlined'
import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, Grid, LinearProgress, Skeleton, Stack, Typography } from '@mui/material'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { IntegrationStatus, Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import MeetingDialog from '../components/MeetingDialog'
import StatCard from '../components/StatCard'
import { fmtDateTime, fmtNum, statusLabel } from '../lib/format'
import { useLoad } from '../lib/useLoad'

export default function DashboardPage() {
  const { can, user } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const { data: meetings, loading } = useLoad(() => api.get<Meeting[]>('/meetings'), [], 15000)
  const { data: status } = useLoad(() => api.get<IntegrationStatus>('/settings/status'), [])
  const list = meetings ?? []
  const active = list.filter((m) => m.status === 'Active')
  const invited = active.reduce((a, m) => a + m.invited, 0)
  const attended = active.reduce((a, m) => a + m.attended, 0)
  const rate = invited ? Math.round((attended * 1000) / invited) / 10 : 0

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} mb={3}>
        <Box>
          <Typography variant="h5">Hoş geldiniz, {user?.fullName.split(' ')[0]}</Typography>
          <Typography color="text.secondary">Aktif toplantıların anlık katılım durumu</Typography>
        </Box>
        {can('Admin') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>Yeni toplantı</Button>}
      </Stack>

      {status && can('Admin') && (!status.email || !status.whatsApp || !status.sms) && (
        <Alert severity="info" sx={{ mb: 3 }} action={<Button color="inherit" size="small" onClick={() => nav('/entegrasyonlar')}>Ayarla</Button>}>
          {[!status.email && 'E-posta (SMTP)', !status.whatsApp && 'WhatsApp (Gupshup)', !status.sms && 'SMS'].filter(Boolean).join(', ')} henüz bağlı değil —
          bu kanallardan yapılan gönderimler <b>simülasyon</b> olarak işlenir.
        </Alert>
      )}

      <Grid container spacing={2} mb={3}>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Aktif toplantı" value={fmtNum(active.length)} icon={<EventIcon />} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Davetli" value={fmtNum(invited)} icon={<GroupsIcon />} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Gelen" value={fmtNum(attended)} icon={<HowToRegIcon />} color="success.main" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Katılım oranı" value={`%${rate}`} icon={<PercentIcon />} color="secondary.main" progress={rate} /></Grid>
      </Grid>

      <Typography variant="h6" mb={1.5}>Toplantılar</Typography>
      {loading && !meetings ? (
        <Grid container spacing={2}>{[1, 2, 3].map((i) => <Grid key={i} size={{ xs: 12, md: 6, lg: 4 }}><Skeleton variant="rounded" height={170} /></Grid>)}</Grid>
      ) : list.length === 0 ? (
        <Card><CardContent><Typography color="text.secondary">Henüz toplantı yok. "Yeni toplantı" ile başlayın.</Typography></CardContent></Card>
      ) : (
        <Grid container spacing={2}>
          {list.map((m) => {
            const r = m.invited ? (m.attended * 100) / m.invited : 0
            return (
              <Grid key={m.id} size={{ xs: 12, md: 6, lg: 4 }}>
                <Card sx={{ height: '100%' }}>
                  <CardActionArea onClick={() => nav(`/toplantilar/${m.id}`)} sx={{ height: '100%' }}>
                    <CardContent>
                      <Stack direction="row" justifyContent="space-between" spacing={1} mb={1}>
                        <Typography fontWeight={700} sx={{ lineHeight: 1.3 }}>{m.title}</Typography>
                        <Chip size="small" label={statusLabel[m.status]} color={m.status === 'Active' ? 'success' : 'default'} variant="outlined" />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">{fmtDateTime(m.startsAt)}</Typography>
                      {m.venue && <Stack direction="row" spacing={0.5} alignItems="center" color="text.secondary"><PlaceIcon sx={{ fontSize: 16 }} /><Typography variant="body2" noWrap>{m.venue}</Typography></Stack>}
                      <Stack direction="row" justifyContent="space-between" alignItems="baseline" mt={2}>
                        <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums' }}>{fmtNum(m.attended)} <Typography component="span" color="text.secondary">/ {fmtNum(m.invited)}</Typography></Typography>
                        <Typography fontWeight={700} color="success.main">%{r.toFixed(1)}</Typography>
                      </Stack>
                      <LinearProgress variant="determinate" value={r} color="success" sx={{ mt: 1, height: 8, borderRadius: 4 }} />
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            )
          })}
        </Grid>
      )}
      <MeetingDialog open={open} onClose={() => setOpen(false)} onSaved={(m) => { setOpen(false); nav(`/toplantilar/${m.id}`) }} />
    </Box>
  )
}
