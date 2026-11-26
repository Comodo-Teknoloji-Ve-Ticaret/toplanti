import AddIcon from '@mui/icons-material/Add'
import { Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Channel, Template } from '../api/types'
import { useConfirm } from '../components/ConfirmDialog'
import { errorMessage, useNotify } from '../components/Notifier'
import { channelLabel } from '../lib/format'
import { useLoad } from '../lib/useLoad'

const empty = { name: '', channel: 'Email' as Channel, subject: '', body: '', providerTemplateId: '', providerParams: '', includeQr: false, isActive: true }

export default function TemplatesPage() {
  const notify = useNotify()
  const confirm = useConfirm()
  const { data, loading, reload } = useLoad(() => api.get<Template[]>('/templates'), [])
  const [edit, setEdit] = useState<Template | null | undefined>(undefined)
  const [f, setF] = useState(empty)
  const [error, setError] = useState('')

  useEffect(() => {
    if (edit === undefined) return
    setError('')
    setF(edit ? { ...empty, ...edit, subject: edit.subject ?? '', providerTemplateId: edit.providerTemplateId ?? '', providerParams: edit.providerParams ?? '' } : empty)
  }, [edit])

  const save = async () => {
    try {
      if (edit) await api.put(`/templates/${edit.id}`, f); else await api.post('/templates', f)
      notify('Şablon kaydedildi.')
      setEdit(undefined)
      reload()
    } catch (e) { setError(errorMessage(e)) }
  }
  const remove = async () => {
    if (!edit || !(await confirm({ title: 'Şablon silinsin mi?', message: edit.name, danger: true, confirmText: 'Sil' }))) return
    try { await api.del(`/templates/${edit.id}`); setEdit(undefined); reload() } catch (e) { notify(errorMessage(e), 'error') }
  }

  const cols: GridColDef<Template>[] = [
    { field: 'name', headerName: 'Şablon', flex: 1 },
    { field: 'channel', headerName: 'Kanal', width: 120, renderCell: (p) => <Chip size="small" label={channelLabel[p.row.channel]} /> },
    { field: 'subject', headerName: 'Konu', flex: 1 },
    { field: 'providerTemplateId', headerName: 'Gupshup şablonu', width: 160 },
    { field: 'isActive', headerName: 'Durum', width: 100, renderCell: (p) => p.row.isActive ? <Chip size="small" color="success" variant="outlined" label="Aktif" /> : <Chip size="small" label="Pasif" /> },
  ]
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Box><Typography variant="h5">Mesaj şablonları</Typography><Typography color="text.secondary">Davetiye, hatırlatma ve teşekkür metinleri — tüm toplantılarda kullanılır</Typography></Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit(null)}>Yeni şablon</Button>
      </Stack>
      <Card><DataGrid rows={data ?? []} columns={cols} loading={loading} autoHeight onRowClick={(p) => setEdit(p.row)} disableRowSelectionOnClick sx={{ border: 0, '& .MuiDataGrid-row': { cursor: 'pointer' } }} /></Card>
      <Dialog open={edit !== undefined} onClose={() => setEdit(undefined)} maxWidth="md" fullWidth>
        <DialogTitle>{edit ? 'Şablonu düzenle' : 'Yeni şablon'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Stack direction="row" spacing={2}>
              <TextField label="Şablon adı" value={f.name} onChange={set('name')} required />
              <TextField select label="Kanal" value={f.channel} onChange={set('channel')} sx={{ maxWidth: 200 }}>
                {(Object.keys(channelLabel) as Channel[]).map((c) => <MenuItem key={c} value={c}>{channelLabel[c]}</MenuItem>)}
              </TextField>
            </Stack>
            {f.channel === 'Email' && <TextField label="Konu" value={f.subject} onChange={set('subject')} required />}
            <TextField label="Metin" value={f.body} onChange={set('body')} multiline minRows={6} required
              helperText="Değişkenler: {AdSoyad} {Unvan} {Kurum} {Toplanti} {Tarih} {Saat} {Yer} {Adres}" />
            {f.channel === 'WhatsApp' && (
              <Stack direction="row" spacing={2}>
                <TextField label="Gupshup şablon kimliği (Meta onaylı)" value={f.providerTemplateId} onChange={set('providerTemplateId')} />
                <TextField label="Parametre sırası" value={f.providerParams} onChange={set('providerParams')} placeholder="AdSoyad,Toplanti,Tarih" helperText="Şablondaki {{1}}, {{2}}… yerine sırayla" />
              </Stack>
            )}
            <Stack direction="row" spacing={2}>
              {f.channel === 'Email' && <FormControlLabel control={<Checkbox checked={f.includeQr} onChange={(e) => setF({ ...f, includeQr: e.target.checked })} />} label="QR kodu ekle" />}
              <FormControlLabel control={<Checkbox checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} />} label="Aktif" />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          {edit && <Button color="error" onClick={remove} sx={{ mr: 'auto' }}>Sil</Button>}
          <Button onClick={() => setEdit(undefined)}>Vazgeç</Button><Button variant="contained" onClick={save}>Kaydet</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
