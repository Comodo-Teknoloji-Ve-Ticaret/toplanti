import AddIcon from '@mui/icons-material/PersonAddAlt'
import UploadIcon from '@mui/icons-material/UploadFileOutlined'
import DeleteIcon from '@mui/icons-material/DeleteOutline'
import EditIcon from '@mui/icons-material/EditOutlined'
import QrIcon from '@mui/icons-material/QrCode2'
import SendIcon from '@mui/icons-material/SendOutlined'
import BadgeIcon from '@mui/icons-material/BadgeOutlined'
import { Box, Button, Card, Chip, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { DataGrid, type GridColDef, type GridRowSelectionModel } from '@mui/x-data-grid'
import { useEffect, useState } from 'react'
import { api, qs } from '../../api/client'
import type { Category, Meeting, Paged, Participant } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import CampaignDialog from '../../components/CampaignDialog'
import { useConfirm } from '../../components/ConfirmDialog'
import ImportDialog from '../../components/ImportDialog'
import { errorMessage, useNotify } from '../../components/Notifier'
import ParticipantDialog from '../../components/ParticipantDialog'
import QrDialog from '../../components/QrDialog'
import { fmtDateTime, fmtPhone } from '../../lib/format'
import { appPath } from '../../lib/paths'
import { useLoad } from '../../lib/useLoad'

const emptySel: GridRowSelectionModel = { type: 'include', ids: new Set() }

export default function ParticipantsTab({ meeting, onChanged }: { meeting: Meeting; onChanged: () => void }) {
  const { can } = useAuth()
  const admin = can('Admin')
  const notify = useNotify()
  const confirm = useConfirm()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [status, setStatus] = useState('')
  const [pg, setPg] = useState({ page: 0, pageSize: 50 })
  const [sel, setSel] = useState<GridRowSelectionModel>(emptySel)
  const [edit, setEdit] = useState<Participant | null | undefined>(undefined)
  const [importOpen, setImportOpen] = useState(false)
  const [qr, setQr] = useState<Participant | null>(null)
  const [campaignIds, setCampaignIds] = useState<string[] | null>(null)

  useEffect(() => { const t = setTimeout(() => setDebounced(search), 300); return () => clearTimeout(t) }, [search])
  useEffect(() => setPg((p) => ({ ...p, page: 0 })), [debounced, categoryId, status])

  const { data: cats } = useLoad(() => api.get<Category[]>('/categories'), [])
  const { data, loading, reload } = useLoad(
    () => api.get<Paged<Participant>>(`/meetings/${meeting.id}/participants${qs({ search: debounced, categoryId, status, page: pg.page + 1, pageSize: pg.pageSize })}`),
    [meeting.id, debounced, categoryId, status, pg.page, pg.pageSize],
  )
  const selected = [...sel.ids].map(String)
  const refresh = () => { reload(); onChanged() }

  const remove = async () => {
    if (!(await confirm({ title: `${selected.length} katılımcı silinsin mi?`, message: 'Okutma geçmişi korunur ancak kişi listeden kaldırılır ve kartı geçersiz olur.', confirmText: 'Sil', danger: true }))) return
    try {
      await api.post(`/meetings/${meeting.id}/participants/delete`, { ids: selected })
      notify(`${selected.length} katılımcı silindi.`)
      setSel(emptySel)
      refresh()
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  const cols: GridColDef<Participant>[] = [
    {
      field: 'fullName', headerName: 'Ad Soyad', flex: 1.3, minWidth: 180,
      renderCell: (p) => (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ height: '100%' }}>
          <Box sx={{ width: 4, height: 28, borderRadius: 2, bgcolor: p.row.categoryColor ?? 'grey.400' }} />
          <Box sx={{ lineHeight: 1.2 }}><Typography variant="body2" fontWeight={600}>{p.row.fullName}</Typography><Typography variant="caption" color="text.secondary">{p.row.title}</Typography></Box>
        </Stack>
      ),
    },
    { field: 'organization', headerName: 'Kurum', flex: 1, minWidth: 140 },
    { field: 'categoryName', headerName: 'Kategori', width: 120, renderCell: (p) => p.row.categoryName && <Chip size="small" label={p.row.categoryName} sx={{ bgcolor: p.row.categoryColor, color: '#fff' }} /> },
    { field: 'email', headerName: 'E-posta', flex: 1, minWidth: 170 },
    { field: 'phone', headerName: 'Telefon', width: 150, valueFormatter: (v) => fmtPhone(v as string) },
    {
      field: 'checkedInAt', headerName: 'Durum', width: 150,
      renderCell: (p) => p.row.checkedInAt ? <Chip size="small" color="success" label={`Geldi · ${fmtDateTime(p.row.checkedInAt).slice(-5)}`} /> : <Chip size="small" variant="outlined" label="Gelmedi" />,
    },
    { field: 'badgePrintedAt', headerName: 'Kart', width: 90, renderCell: (p) => p.row.badgePrintedAt ? <Chip size="small" label="Basıldı" variant="outlined" color="primary" /> : '—' },
    ...(admin ? [{
      field: 'actions', headerName: '', width: 100, sortable: false, filterable: false,
      renderCell: (p) => (
        <Stack direction="row" alignItems="center" sx={{ height: '100%' }}>
          <Tooltip title="QR kod"><IconButton size="small" onClick={() => setQr(p.row)}><QrIcon fontSize="small" /></IconButton></Tooltip>
          <Tooltip title="Düzenle"><IconButton size="small" onClick={() => setEdit(p.row)}><EditIcon fontSize="small" /></IconButton></Tooltip>
        </Stack>
      ),
    } as GridColDef<Participant>] : []),
  ]

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} mb={2} justifyContent="space-between">
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ flex: 1, maxWidth: 760 }}>
          <TextField placeholder="Ad, kurum, e-posta veya telefon ara…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <TextField select label="Kategori" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="">Tümü</MenuItem>
            {cats?.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
          </TextField>
          <TextField select label="Durum" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="">Tümü</MenuItem><MenuItem value="geldi">Gelenler</MenuItem><MenuItem value="gelmedi">Gelmeyenler</MenuItem><MenuItem value="kartBasilmadi">Kartı basılmamış</MenuItem>
          </TextField>
        </Stack>
        {admin && (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button variant="outlined" startIcon={<UploadIcon />} onClick={() => setImportOpen(true)}>Excel'den aktar</Button>
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEdit(null)}>Katılımcı ekle</Button>
          </Stack>
        )}
      </Stack>
      {admin && selected.length > 0 && (
        <Card sx={{ mb: 1.5, px: 2, py: 1, bgcolor: 'action.selected' }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={600} sx={{ mr: 1 }}>{selected.length} kişi seçili</Typography>
            <Button size="small" startIcon={<SendIcon />} onClick={() => setCampaignIds(selected)}>Mesaj gönder</Button>
            <Button size="small" startIcon={<BadgeIcon />} onClick={() => window.open(appPath(`/yaka-karti/${meeting.id}?ids=${selected.join(',')}`), '_blank')}>Yaka kartı bas</Button>
            <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={remove}>Sil</Button>
          </Stack>
        </Card>
      )}
      <Card>
        <DataGrid
          rows={data?.items ?? []} rowCount={data?.total ?? 0} columns={cols} loading={loading} paginationMode="server"
          paginationModel={pg} onPaginationModelChange={setPg} pageSizeOptions={[25, 50, 100, 250]}
          checkboxSelection={admin} keepNonExistentRowsSelected rowSelectionModel={sel} onRowSelectionModelChange={setSel}
          disableColumnFilter autoHeight rowHeight={56} disableRowSelectionOnClick sx={{ border: 0 }}
        />
      </Card>
      <ParticipantDialog meetingId={meeting.id} participant={edit} categories={cats ?? []} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); refresh() }} />
      <ImportDialog open={importOpen} meetingId={meeting.id} onClose={() => setImportOpen(false)} onDone={() => { setImportOpen(false); refresh() }} />
      <QrDialog participant={qr} meetingId={meeting.id} onClose={() => setQr(null)} onChanged={(p) => { setQr(p); reload() }} />
      {campaignIds && <CampaignDialog open meeting={meeting} participantIds={campaignIds} onClose={() => setCampaignIds(null)} onCreated={() => { setCampaignIds(null); setSel(emptySel) }} />}
    </Box>
  )
}
