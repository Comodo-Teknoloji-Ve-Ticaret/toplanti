import EmailIcon from '@mui/icons-material/EmailOutlined'
import SmsIcon from '@mui/icons-material/SmsOutlined'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import LockIcon from '@mui/icons-material/Lock'
import { Alert, Box, Button, Card, CardContent, Chip, Grid, InputAdornment, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Channel, IntegrationStatus, Setting } from '../api/types'
import { errorMessage, useNotify } from '../components/Notifier'
import { useLoad } from '../lib/useLoad'

const groups: { name: string; channel: Channel; icon: React.ReactNode; status: keyof IntegrationStatus; testHint: string }[] = [
  { name: 'E-posta (SMTP)', channel: 'Email', icon: <EmailIcon />, status: 'email', testHint: 'ornek@alanadi.com' },
  { name: 'WhatsApp (Gupshup)', channel: 'WhatsApp', icon: <WhatsAppIcon />, status: 'whatsApp', testHint: '0532 123 45 67' },
  { name: 'SMS', channel: 'Sms', icon: <SmsIcon />, status: 'sms', testHint: '0532 123 45 67' },
]
const selects: Record<string, string[]> = { 'smtp.security': ['StartTls', 'Ssl', 'None'], 'sms.provider': ['None', 'Netgsm', 'IletiMerkezi'] }

export default function SettingsPage() {
  const notify = useNotify()
  const { data, reload } = useLoad(() => api.get<Setting[]>('/settings'), [])
  const { data: status, reload: reloadStatus } = useLoad(() => api.get<IntegrationStatus>('/settings/status'), [])
  const [values, setValues] = useState<Record<string, string>>({})
  const [dirty, setDirty] = useState<Set<string>>(new Set())
  const [test, setTest] = useState<Record<string, string>>({})

  useEffect(() => { if (data) { setValues(Object.fromEntries(data.map((s) => [s.key, s.isSecret ? '' : s.value ?? '']))); setDirty(new Set()) } }, [data])

  const save = async (group: string) => {
    const keys = (data ?? []).filter((s) => s.group === group && dirty.has(s.key)).map((s) => s.key)
    if (!keys.length) return notify('Değişiklik yok.', 'info')
    try {
      await api.put('/settings', { values: Object.fromEntries(keys.map((k) => [k, values[k]])) })
      notify('Ayarlar kaydedildi. Gizli değerler şifrelenerek saklandı.')
      reload(); reloadStatus()
    } catch (e) { notify(errorMessage(e), 'error') }
  }
  const sendTest = async (channel: Channel) => {
    try {
      const r = await api.post<{ success: boolean; error: string | null }>('/settings/test', { channel, to: test[channel] ?? '' })
      notify(r.success ? 'Test mesajı gönderildi.' : `Gönderilemedi: ${r.error}`, r.success ? 'success' : 'error')
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <Box>
      <Typography variant="h5">Entegrasyonlar</Typography>
      <Typography color="text.secondary" mb={2}>Toplu e-posta, WhatsApp ve SMS sağlayıcılarının bağlantı bilgileri</Typography>
      <Alert severity="info" icon={<LockIcon />} sx={{ mb: 2 }}>
        Şifre ve API anahtarları veritabanında AES ile şifreli tutulur ve hiçbir zaman ekrana geri gönderilmez. Değiştirmek için yeni değeri yazın; boş bırakılan gizli alan değişmez.
      </Alert>
      <Grid container spacing={2}>
        {groups.map((g) => {
          const fields = (data ?? []).filter((s) => s.group === g.name)
          const ok = status?.[g.status]
          return (
            <Grid key={g.name} size={{ xs: 12, lg: 4 }}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
                    <Stack direction="row" spacing={1} alignItems="center">{g.icon}<Typography variant="h6">{g.name}</Typography></Stack>
                    <Chip size="small" color={ok ? 'success' : 'default'} label={ok ? 'Bağlı' : 'Simülasyon'} />
                  </Stack>
                  <Stack spacing={1.5}>
                    {fields.map((s) => {
                      const onChange = (v: string) => { setValues({ ...values, [s.key]: v }); setDirty(new Set(dirty).add(s.key)) }
                      return selects[s.key] ? (
                        <TextField key={s.key} select label={s.label} value={values[s.key] ?? ''} onChange={(e) => onChange(e.target.value)} helperText={s.hint}>
                          {selects[s.key].map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                        </TextField>
                      ) : (
                        <TextField key={s.key} label={s.label} type={s.isSecret ? 'password' : 'text'} value={values[s.key] ?? ''} onChange={(e) => onChange(e.target.value)}
                          placeholder={s.isSecret && s.hasValue ? '•••••••• (kayıtlı)' : undefined} helperText={s.hint} autoComplete="off"
                          slotProps={s.isSecret ? { input: { endAdornment: <InputAdornment position="end">{s.hasValue ? <Chip size="small" label="kayıtlı" /> : null}</InputAdornment> } } : undefined} />
                      )
                    })}
                    <Button variant="contained" onClick={() => save(g.name)}>Kaydet</Button>
                    <Stack direction="row" spacing={1}>
                      <TextField placeholder={g.testHint} value={test[g.channel] ?? ''} onChange={(e) => setTest({ ...test, [g.channel]: e.target.value })} />
                      <Button variant="outlined" onClick={() => sendTest(g.channel)} disabled={!ok}>Test</Button>
                    </Stack>
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          )
        })}
      </Grid>
    </Box>
  )
}
