import UploadIcon from '@mui/icons-material/UploadFileOutlined'
import DownloadIcon from '@mui/icons-material/FileDownloadOutlined'
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Stack, Step,
  StepLabel, Stepper, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { api, download } from '../api/client'
import type { ImportResult } from '../api/types'
import { fmtPhone } from '../lib/format'
import { errorMessage, useNotify } from './Notifier'

export default function ImportDialog({ open, meetingId, onClose, onDone }: { open: boolean; meetingId: string; onClose: () => void; onDone: () => void }) {
  const notify = useNotify()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [update, setUpdate] = useState(false)
  const [preview, setPreview] = useState<ImportResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { if (open) { setFile(null); setPreview(null); setError('') } }, [open])

  const run = async (dryRun: boolean, f = file, upd = update) => {
    if (!f) return
    setBusy(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('file', f)
      const r = await api.post<ImportResult>(`/meetings/${meetingId}/import?dryRun=${dryRun}&updateExisting=${upd}`, fd)
      if (dryRun) setPreview(r)
      else { notify(`${r.added} kişi eklendi, ${r.updated} güncellendi, ${r.skipped} atlandı.`); onDone() }
    } catch (e) { setError(errorMessage(e)); setPreview(null) } finally { setBusy(false) }
  }

  const pick = (f: File | undefined) => { if (!f) return; setFile(f); run(true, f) }

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Excel'den katılımcı aktar</DialogTitle>
      <DialogContent>
        <Stepper activeStep={preview ? 1 : 0} sx={{ mb: 3, mt: 1 }}>
          <Step><StepLabel>Dosya seç</StepLabel></Step><Step><StepLabel>Önizle</StepLabel></Step><Step><StepLabel>Aktar</StepLabel></Step>
        </Stepper>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Box
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]) }}
          sx={{ border: 2, borderStyle: 'dashed', borderColor: 'divider', borderRadius: 3, p: 4, textAlign: 'center', cursor: 'pointer', '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }}
        >
          <UploadIcon sx={{ fontSize: 40, color: 'primary.main' }} />
          <Typography fontWeight={600}>{file ? file.name : '.xlsx dosyasını buraya sürükleyin veya tıklayın'}</Typography>
          <Typography variant="body2" color="text.secondary">Sütunlar: Ad Soyad (veya Ad + Soyad), Unvan, Kurum, E-posta, Telefon, Kategori, Not</Typography>
          <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => pick(e.target.files?.[0])} />
        </Box>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mt={1}>
          <Button size="small" startIcon={<DownloadIcon />} onClick={() => download('/import/template', 'Katilimci_Sablonu.xlsx')}>Örnek şablonu indir</Button>
          <FormControlLabel control={<Checkbox checked={update} onChange={(e) => { setUpdate(e.target.checked); if (file) run(true, file, e.target.checked) }} />}
            label="Kayıtlı kişileri güncelle (aynı e-posta/telefon)" />
        </Stack>
        {busy && <LinearProgress sx={{ mt: 2 }} />}
        {preview && (
          <Box mt={2}>
            <Stack direction="row" spacing={1} mb={1.5} flexWrap="wrap" useFlexGap>
              <Chip label={`${preview.totalRows} satır`} />
              <Chip color="success" label={`${preview.added} eklenecek`} />
              <Chip color="info" label={`${preview.updated} güncellenecek`} />
              <Chip color={preview.skipped ? 'warning' : 'default'} label={`${preview.skipped} atlanacak`} />
            </Stack>
            {preview.errors.length > 0 && (
              <Alert severity="warning" sx={{ mb: 1.5, maxHeight: 140, overflow: 'auto' }}>
                {preview.errors.slice(0, 50).map((e, i) => <div key={i}>Satır {e.row}: {e.message}</div>)}
              </Alert>
            )}
            <Box sx={{ maxHeight: 300, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 2 }}>
              <Table size="small" stickyHeader>
                <TableHead><TableRow><TableCell>#</TableCell><TableCell>Ad Soyad</TableCell><TableCell>Kurum</TableCell><TableCell>E-posta</TableCell><TableCell>Telefon</TableCell><TableCell>Kategori</TableCell><TableCell>İşlem</TableCell></TableRow></TableHead>
                <TableBody>
                  {preview.preview.map((r) => (
                    <TableRow key={r.row}>
                      <TableCell>{r.row}</TableCell><TableCell>{r.fullName}</TableCell><TableCell>{r.organization}</TableCell><TableCell>{r.email}</TableCell>
                      <TableCell>{fmtPhone(r.phone)}</TableCell><TableCell>{r.category}</TableCell>
                      <TableCell><Chip size="small" variant="outlined" color={r.action.startsWith('Ekle') ? 'success' : r.action.startsWith('Gün') ? 'info' : 'default'} label={r.action} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
            {preview.totalRows > preview.preview.length && <Typography variant="caption" color="text.secondary">İlk {preview.preview.length} satır gösteriliyor.</Typography>}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" disabled={!preview || busy || preview.added + preview.updated === 0} onClick={() => run(false)}>
          {preview ? `${preview.added + preview.updated} kişiyi aktar` : 'Aktar'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
