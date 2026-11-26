import AddIcon from '@mui/icons-material/Add'
import QrIcon from '@mui/icons-material/QrCodeScanner'
import { Box, Button, Card, Chip, LinearProgress, Stack, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Meeting } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import MeetingDialog from '../components/MeetingDialog'
import { fmtDateTime, statusLabel } from '../lib/format'
import { useLoad } from '../lib/useLoad'

export default function MeetingsPage() {
  const { can } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const { data, loading } = useLoad(() => api.get<Meeting[]>('/meetings'), [], 20000)
  const staff = can('Staff')

  const cols: GridColDef<Meeting>[] = [
    { field: 'title', headerName: 'Toplantı', flex: 1.6, minWidth: 220 },
    { field: 'startsAt', headerName: 'Tarih', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'venue', headerName: 'Yer', flex: 1, minWidth: 160 },
    { field: 'status', headerName: 'Durum', width: 120, renderCell: (p) => <Chip size="small" label={statusLabel[p.row.status]} color={p.row.status === 'Active' ? 'success' : 'default'} variant="outlined" /> },
    {
      field: 'attended', headerName: 'Katılım', width: 200, sortable: false,
      renderCell: (p) => {
        const r = p.row.invited ? (p.row.attended * 100) / p.row.invited : 0
        return (
          <Box sx={{ width: '100%', pt: 1.2 }}>
            <Typography variant="body2">{p.row.attended} / {p.row.invited} · %{r.toFixed(0)}</Typography>
            <LinearProgress variant="determinate" value={r} color="success" sx={{ height: 6, borderRadius: 3 }} />
          </Box>
        )
      },
    },
    ...(can('Admin', 'Staff') ? [{
      field: 'scan', headerName: '', width: 130, sortable: false, filterable: false,
      renderCell: (p) => <Button size="small" startIcon={<QrIcon />} onClick={(e) => { e.stopPropagation(); nav(`/okut/${p.row.id}`) }}>Okut</Button>,
    } as GridColDef<Meeting>] : []),
  ]

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h5">Toplantılar</Typography>
        {can('Admin') && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>Yeni toplantı</Button>}
      </Stack>
      <Card>
        <DataGrid
          rows={data ?? []} columns={cols} loading={loading} autoHeight disableRowSelectionOnClick
          onRowClick={(p) => nav(staff ? `/okut/${p.row.id}` : `/toplantilar/${p.row.id}`)}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }} pageSizeOptions={[25, 50, 100]}
          sx={{ border: 0, '& .MuiDataGrid-row': { cursor: 'pointer' } }}
        />
      </Card>
      <MeetingDialog open={open} onClose={() => setOpen(false)} onSaved={(m) => { setOpen(false); nav(`/toplantilar/${m.id}`) }} />
    </Box>
  )
}
