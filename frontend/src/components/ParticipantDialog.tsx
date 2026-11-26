import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, MenuItem, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Category, Participant } from '../api/types'
import { errorMessage, useNotify } from './Notifier'

interface Props { meetingId: string; participant: Participant | null | undefined; categories: Category[]; onClose: () => void; onSaved: () => void }

export default function ParticipantDialog({ meetingId, participant, categories, onClose, onSaved }: Props) {
  const notify = useNotify()
  const open = participant !== undefined
  const [f, setF] = useState({ fullName: '', title: '', organization: '', email: '', phone: '', categoryId: '', notes: '' })
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open) return
    setError('')
    setF({
      fullName: participant?.fullName ?? '', title: participant?.title ?? '', organization: participant?.organization ?? '', email: participant?.email ?? '',
      phone: participant?.phone ?? '', categoryId: participant?.categoryId ?? '', notes: participant?.notes ?? '',
    })
  }, [open, participant])
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const save = async () => {
    try {
      const body = { ...f, categoryId: f.categoryId || null }
      if (participant) await api.put(`/meetings/${meetingId}/participants/${participant.id}`, body)
      else await api.post(`/meetings/${meetingId}/participants`, body)
      notify(participant ? 'Katılımcı güncellendi.' : 'Katılımcı eklendi.')
      onSaved()
    } catch (e) { setError(errorMessage(e)) }
  }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{participant ? 'Katılımcıyı düzenle' : 'Yeni katılımcı'}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2} sx={{ pt: 1 }}>
          <Grid size={12}><TextField label="Ad Soyad" value={f.fullName} onChange={set('fullName')} required autoFocus /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Unvan" value={f.title} onChange={set('title')} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Kurum" value={f.organization} onChange={set('organization')} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="E-posta" type="email" value={f.email} onChange={set('email')} /></Grid>
          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Telefon" value={f.phone} onChange={set('phone')} placeholder="0532 123 45 67" /></Grid>
          <Grid size={12}>
            <TextField select label="Kategori" value={f.categoryId} onChange={set('categoryId')}>
              <MenuItem value="">—</MenuItem>
              {categories.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid size={12}><TextField label="Not" value={f.notes} onChange={set('notes')} multiline minRows={2} /></Grid>
        </Grid>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Vazgeç</Button><Button variant="contained" onClick={save} disabled={!f.fullName.trim()}>Kaydet</Button></DialogActions>
    </Dialog>
  )
}
