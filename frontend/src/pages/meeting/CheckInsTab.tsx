import UndoIcon from '@mui/icons-material/Undo'
import { Box, Card, Chip, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useState } from 'react'
import { api, qs } from '../../api/client'
import type { CheckIn, Meeting, Paged } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useConfirm } from '../../components/ConfirmDialog'
import { errorMessage, useNotify } from '../../components/Notifier'
import { fmtDateTime, resultColor, resultLabel } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'

export default function CheckInsTab({ meeting, onChanged }: { meeting: Meeting; onChanged: () => void }) {
  const { can } = useAuth()
  const notify = useNotify()
  const confirm = useConfirm()
  const [result, setResult] = useState('')
  const [pg, setPg] = useState({ page: 0, pageSize: 50 })
  const { data, loading, reload } = useLoad(
    () => api.get<Paged<CheckIn>>(`/meetings/${meeting.id}/checkins${qs({ result, page: pg.page + 1, pageSize: pg.pageSize })}`),
    [meeting.id, result, pg.page, pg.pageSize], 8000,
  )

  const undo = async (c: CheckIn) => {
    if (!(await confirm({ title: 'Giriş geri alınsın mı?', message: `${c.participantName} "gelmedi" durumuna döner ve kartı tekrar okutulabilir.`, confirmText: 'Geri al', danger: true }))) return
    try { await api.del(`/meetings/${meeting.id}/checkins/${c.id}`); notify('Giriş geri alındı.'); reload(); onChanged() }
    catch (e) { notify(errorMessage(e), 'error') }
  }

  const cols: GridColDef<CheckIn>[] = [
    { field: 'createdAt', headerName: 'Zaman', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'result', headerName: 'Sonuç', width: 140, renderCell: (p) => <Chip size="small" color={resultColor[p.row.result]} label={resultLabel[p.row.result]} /> },
    { field: 'participantName', headerName: 'Katılımcı', flex: 1, minWidth: 160, valueGetter: (_, r) => r.participantName ?? (r.rawCode ? `Kod: ${r.rawCode}` : '—') },
    { field: 'organization', headerName: 'Kurum', flex: 0.8, minWidth: 120 },
    { field: 'method', headerName: 'Yöntem', width: 90, valueFormatter: (v) => (v === 'Qr' ? 'QR' : 'Elle') },
    { field: 'staffName', headerName: 'Görevli', width: 140 },
    { field: 'gate', headerName: 'Kapı', width: 90 },
    {
      field: 'location', headerName: 'Konum', width: 200, sortable: false,
      renderCell: (p) => p.row.latitude == null ? <Typography variant="body2" color="text.secondary">Konum yok</Typography> : (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ height: '100%' }}>
          <a href={`https://www.openstreetmap.org/?mlat=${p.row.latitude}&mlon=${p.row.longitude}#map=19/${p.row.latitude}/${p.row.longitude}`} target="_blank" rel="noreferrer noopener">
            {p.row.distanceMeters != null ? `${Math.round(p.row.distanceMeters)} m` : 'Haritada'}
          </a>
          {p.row.accuracyMeters != null && <Typography variant="caption" color="text.secondary">±{Math.round(p.row.accuracyMeters)} m</Typography>}
          {p.row.outsideGeofence && <Chip size="small" color="secondary" label="Konum dışı" />}
        </Stack>
      ),
    },
    ...(can('Admin') ? [{
      field: 'undo', headerName: '', width: 60, sortable: false,
      renderCell: (p) => p.row.result === 'Accepted' && <Tooltip title="Girişi geri al"><IconButton size="small" onClick={() => undo(p.row)}><UndoIcon fontSize="small" /></IconButton></Tooltip>,
    } as GridColDef<CheckIn>] : []),
  ]

  return (
    <Box>
      <Stack direction="row" spacing={2} mb={2} alignItems="center">
        <TextField select label="Sonuç" value={result} onChange={(e) => { setResult(e.target.value); setPg({ ...pg, page: 0 }) }} sx={{ maxWidth: 220 }}>
          <MenuItem value="">Tümü</MenuItem>
          {(Object.keys(resultLabel) as (keyof typeof resultLabel)[]).map((k) => <MenuItem key={k} value={k}>{resultLabel[k]}</MenuItem>)}
        </TextField>
        <Typography variant="body2" color="text.secondary">Her okutmanın saati, görevlisi, kapısı ve telefon konumu kayıt altındadır.</Typography>
      </Stack>
      <Card>
        <DataGrid rows={data?.items ?? []} rowCount={data?.total ?? 0} columns={cols} loading={loading} paginationMode="server" paginationModel={pg}
          onPaginationModelChange={setPg} pageSizeOptions={[50, 100, 250]} autoHeight disableRowSelectionOnClick sx={{ border: 0 }} />
      </Card>
    </Box>
  )
}
