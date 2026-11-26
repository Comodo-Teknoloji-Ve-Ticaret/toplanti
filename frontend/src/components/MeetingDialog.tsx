import MyLocationIcon from '@mui/icons-material/MyLocation'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Meeting, MeetingStatus } from '../api/types'
import { fromLocalInput, statusLabel, toLocalInput } from '../lib/format'
import { errorMessage, useNotify } from './Notifier'

interface Props { open: boolean; meeting?: Meeting | null; onClose: () => void; onSaved: (m: Meeting) => void }

export default function MeetingDialog({ open, meeting, onClose, onSaved }: Props) {
  const notify = useNotify()
  const [f, setF] = useState({ title: '', description: '', venue: '', address: '', startsAt: '', endsAt: '', latitude: '', longitude: '', geofenceMeters: '300', status: 'Active' as MeetingStatus })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setF({
      title: meeting?.title ?? '', description: meeting?.description ?? '', venue: meeting?.venue ?? '', address: meeting?.address ?? '',
      startsAt: toLocalInput(meeting?.startsAt) || toLocalInput(new Date(Date.now() + 86400000).toISOString()).slice(0, 11) + '10:00',
      endsAt: toLocalInput(meeting?.endsAt), latitude: meeting?.latitude?.toString() ?? '', longitude: meeting?.longitude?.toString() ?? '',
      geofenceMeters: String(meeting?.geofenceMeters ?? 300), status: meeting?.status ?? 'Active',
    })
  }, [open, meeting])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const useMyLocation = () => {
    if (!navigator.geolocation) return notify('Tarayıcı konum desteklemiyor.', 'error')
    navigator.geolocation.getCurrentPosition(
      (p) => setF((x) => ({ ...x, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) })),
      () => notify('Konum alınamadı. Tarayıcı izinlerini kontrol edin.', 'error'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const body = {
        title: f.title, description: f.description || null, venue: f.venue || null, address: f.address || null,
        startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt),
        latitude: f.latitude ? Number(f.latitude.replace(',', '.')) : null, longitude: f.longitude ? Number(f.longitude.replace(',', '.')) : null,
        geofenceMeters: Number(f.geofenceMeters) || 300, status: f.status,
      }
      const m = meeting ? await api.put<Meeting>(`/meetings/${meeting.id}`, body) : await api.post<Meeting>('/meetings', body)
      notify(meeting ? 'Toplantı güncellendi.' : 'Toplantı oluşturuldu.')
      onSaved(m)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{meeting ? 'Toplantıyı düzenle' : 'Yeni toplantı'}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2} sx={{ pt: 1 }}>
          <Grid size={{ xs: 12, md: 8 }}><TextField label="Toplantı adı" value={f.title} onChange={set('title')} required autoFocus /></Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select label="Durum" value={f.status} onChange={set('status')}>
              {(Object.keys(statusLabel) as MeetingStatus[]).map((s) => <MenuItem key={s} value={s}>{statusLabel[s]}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={12}><TextField label="Açıklama" value={f.description} onChange={set('description')} multiline minRows={2} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Başlangıç" type="datetime-local" value={f.startsAt} onChange={set('startsAt')} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Bitiş" type="datetime-local" value={f.endsAt} onChange={set('endsAt')} slotProps={{ inputLabel: { shrink: true } }} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Salon / yer" value={f.venue} onChange={set('venue')} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Adres" value={f.address} onChange={set('address')} /></Grid>
          <Grid size={{ xs: 6, sm: 3 }}><TextField label="Salon enlem" value={f.latitude} onChange={set('latitude')} placeholder="37.7765" /></Grid>
          <Grid size={{ xs: 6, sm: 3 }}><TextField label="Salon boylam" value={f.longitude} onChange={set('longitude')} placeholder="29.0864" /></Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <TextField label="Konum toleransı (m)" type="number" value={f.geofenceMeters} onChange={set('geofenceMeters')} helperText="Bundan uzak okutmalar işaretlenir" />
          </Grid>
          <Grid size={{ xs: 6, sm: 3 }}>
            <Button fullWidth variant="outlined" startIcon={<MyLocationIcon />} onClick={useMyLocation} sx={{ height: 40 }}>Şu anki konum</Button>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" onClick={save} disabled={busy || !f.title || !f.startsAt}>Kaydet</Button>
      </DialogActions>
    </Dialog>
  )
}
