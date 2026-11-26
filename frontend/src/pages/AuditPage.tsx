import { Box, Card, Stack, TextField, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useEffect, useState } from 'react'
import { api, qs } from '../api/client'
import type { AuditEntry, Paged } from '../api/types'
import { fmtDateTime } from '../lib/format'
import { useLoad } from '../lib/useLoad'

export default function AuditPage() {
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [pg, setPg] = useState({ page: 0, pageSize: 50 })
  useEffect(() => { const t = setTimeout(() => { setDebounced(q); setPg((p) => ({ ...p, page: 0 })) }, 300); return () => clearTimeout(t) }, [q])
  const { data, loading } = useLoad(() => api.get<Paged<AuditEntry>>(`/audit${qs({ q: debounced, page: pg.page + 1, pageSize: pg.pageSize })}`), [debounced, pg.page, pg.pageSize])
  const cols: GridColDef<AuditEntry>[] = [
    { field: 'createdAt', headerName: 'Zaman', width: 160, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'userName', headerName: 'Kullanıcı', width: 130 },
    { field: 'action', headerName: 'İşlem', width: 200 },
    { field: 'details', headerName: 'Ayrıntı', flex: 1, minWidth: 220 },
    { field: 'ip', headerName: 'IP', width: 130 },
  ]
  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} mb={2}>
        <Box><Typography variant="h5">İşlem kayıtları</Typography><Typography color="text.secondary">Girişler, değişiklikler, gönderimler ve güvenlik olayları</Typography></Box>
        <TextField placeholder="Ara (işlem, kullanıcı, ayrıntı)" value={q} onChange={(e) => setQ(e.target.value)} sx={{ maxWidth: 320 }} />
      </Stack>
      <Card>
        <DataGrid rows={data?.items ?? []} rowCount={data?.total ?? 0} columns={cols} loading={loading} paginationMode="server" paginationModel={pg} onPaginationModelChange={setPg}
          pageSizeOptions={[50, 100, 250]} autoHeight density="compact" disableRowSelectionOnClick sx={{ border: 0 }} />
      </Card>
    </Box>
  )
}
