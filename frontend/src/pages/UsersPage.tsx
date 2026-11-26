import AddIcon from '@mui/icons-material/PersonAdd'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import { Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Role, User } from '../api/types'
import { roleLabel } from '../auth/AuthContext'
import { errorMessage, useNotify } from '../components/Notifier'
import { fmtDateTime } from '../lib/format'
import { useLoad } from '../lib/useLoad'

const roleHelp: Record<Role, string> = {
  Admin: 'Her şeyi yönetir: toplantı, katılımcı, mesaj, kullanıcı, ayarlar.',
  Staff: 'Yalnız atandığı toplantıda QR okutur ve isimle giriş yapar. İletişim bilgilerini göremez.',
  Viewer: 'Raporları ve katılımcı listesini görür; değişiklik yapamaz.',
}

export default function UsersPage() {
  const notify = useNotify()
  const { data, loading, reload } = useLoad(() => api.get<User[]>('/users'), [])
  const [edit, setEdit] = useState<User | null | undefined>(undefined)
  const [f, setF] = useState({ userName: '', fullName: '', email: '', phone: '', role: 'Staff' as Role, isActive: true, password: '' })
  const [error, setError] = useState('')

  useEffect(() => {
    if (edit === undefined) return
    setError('')
    setF({ userName: edit?.userName ?? '', fullName: edit?.fullName ?? '', email: edit?.email ?? '', phone: edit?.phone ?? '', role: edit?.role ?? 'Staff', isActive: edit?.isActive ?? true, password: '' })
  }, [edit])

  const save = async () => {
    try {
      if (edit) {
        await api.put(`/users/${edit.id}`, { fullName: f.fullName, email: f.email || null, phone: f.phone || null, role: f.role, isActive: f.isActive })
        if (f.password) await api.post(`/users/${edit.id}/reset-password`, { newPassword: f.password })
      } else {
        await api.post('/users', { userName: f.userName, fullName: f.fullName, email: f.email || null, phone: f.phone || null, role: f.role, password: f.password })
      }
      notify('Kullanıcı kaydedildi.')
      setEdit(undefined)
      reload()
    } catch (e) { setError(errorMessage(e)) }
  }
  const unlock = async () => {
    if (!edit) return
    try { await api.post(`/users/${edit.id}/unlock`); notify('Kilit kaldırıldı.'); reload(); setEdit(undefined) } catch (e) { setError(errorMessage(e)) }
  }

  const cols: GridColDef<User>[] = [
    { field: 'fullName', headerName: 'Ad Soyad', flex: 1 },
    { field: 'userName', headerName: 'Kullanıcı adı', flex: 0.8 },
    { field: 'role', headerName: 'Rol', width: 120, renderCell: (p) => <Chip size="small" color={p.row.role === 'Admin' ? 'primary' : p.row.role === 'Staff' ? 'secondary' : 'default'} label={roleLabel[p.row.role]} /> },
    { field: 'isActive', headerName: 'Durum', width: 150, renderCell: (p) => (
      <Stack direction="row" spacing={0.5} sx={{ height: '100%', alignItems: 'center' }}>
        {p.row.isActive ? <Chip size="small" variant="outlined" color="success" label="Aktif" /> : <Chip size="small" label="Pasif" />}
        {p.row.lockoutEnd && new Date(p.row.lockoutEnd) > new Date() && <Chip size="small" color="error" label="Kilitli" />}
      </Stack>
    ) },
    { field: 'lastLoginAt', headerName: 'Son giriş', width: 160, valueFormatter: (v) => fmtDateTime(v as string) },
  ]
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const locked = edit?.lockoutEnd && new Date(edit.lockoutEnd) > new Date()

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Box><Typography variant="h5">Kullanıcılar ve roller</Typography><Typography color="text.secondary">Yönetici, görevli (kapı) ve izleyici hesapları</Typography></Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit(null)}>Yeni kullanıcı</Button>
      </Stack>
      <Grid container spacing={2} mb={2}>
        {(Object.keys(roleHelp) as Role[]).map((r) => (
          <Grid key={r} size={{ xs: 12, md: 4 }}><Card sx={{ p: 2, height: '100%' }}><Typography fontWeight={700}>{roleLabel[r]}</Typography><Typography variant="body2" color="text.secondary">{roleHelp[r]}</Typography></Card></Grid>
        ))}
      </Grid>
      <Card><DataGrid rows={data ?? []} columns={cols} loading={loading} autoHeight onRowClick={(p) => setEdit(p.row)} disableRowSelectionOnClick sx={{ border: 0, '& .MuiDataGrid-row': { cursor: 'pointer' } }} /></Card>
      <Dialog open={edit !== undefined} onClose={() => setEdit(undefined)} maxWidth="sm" fullWidth>
        <DialogTitle>{edit ? 'Kullanıcıyı düzenle' : 'Yeni kullanıcı'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {locked && <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" startIcon={<LockOpenIcon />} onClick={unlock}>Kilidi aç</Button>}>Hatalı denemeler nedeniyle kilitli.</Alert>}
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Kullanıcı adı" value={f.userName} onChange={set('userName')} disabled={!!edit} required /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Ad Soyad" value={f.fullName} onChange={set('fullName')} required /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="E-posta" value={f.email} onChange={set('email')} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField label="Telefon" value={f.phone} onChange={set('phone')} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField select label="Rol" value={f.role} onChange={set('role')} helperText={roleHelp[f.role]}>
                {(Object.keys(roleLabel) as Role[]).map((r) => <MenuItem key={r} value={r}>{roleLabel[r]}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField label={edit ? 'Yeni şifre (değiştirmek için)' : 'Geçici şifre'} type="password" value={f.password} onChange={set('password')} required={!edit}
                helperText="En az 10 karakter, harf ve rakam. İlk girişte değiştirmesi istenir." autoComplete="new-password" />
            </Grid>
            {edit && <Grid size={12}><FormControlLabel control={<Checkbox checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />} label="Hesap aktif (pasif hesap giriş yapamaz, açık oturumları kapanır)" /></Grid>}
          </Grid>
        </DialogContent>
        <DialogActions><Button onClick={() => setEdit(undefined)}>Vazgeç</Button><Button variant="contained" onClick={save}>Kaydet</Button></DialogActions>
      </Dialog>
    </Box>
  )
}
