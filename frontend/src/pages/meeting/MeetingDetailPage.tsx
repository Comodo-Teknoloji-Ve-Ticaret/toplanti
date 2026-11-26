import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import EditIcon from '@mui/icons-material/EditOutlined'
import DeleteIcon from '@mui/icons-material/DeleteOutline'
import QrIcon from '@mui/icons-material/QrCodeScanner'
import { Alert, Box, Button, Chip, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import type { Meeting } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useConfirm } from '../../components/ConfirmDialog'
import MeetingDialog from '../../components/MeetingDialog'
import { errorMessage, useNotify } from '../../components/Notifier'
import { fmtDateLong, fmtTime, statusLabel } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'
import BadgesTab from './BadgesTab'
import CampaignsTab from './CampaignsTab'
import CheckInsTab from './CheckInsTab'
import ParticipantsTab from './ParticipantsTab'
import ReportTab from './ReportTab'
import StaffTab from './StaffTab'

const tabs = [
  { key: '', label: 'Canlı Rapor', admin: false },
  { key: 'katilimcilar', label: 'Katılımcılar', admin: false },
  { key: 'yaka-kartlari', label: 'Yaka Kartları', admin: true },
  { key: 'mesajlar', label: 'Mesajlar', admin: true },
  { key: 'okutmalar', label: 'Okutmalar', admin: false },
  { key: 'gorevliler', label: 'Görevliler', admin: true },
]

export default function MeetingDetailPage() {
  const { id = '', '*': rest = '' } = useParams()
  const { can } = useAuth()
  const nav = useNavigate()
  const confirm = useConfirm()
  const notify = useNotify()
  const [edit, setEdit] = useState(false)
  const { data: m, error, reload } = useLoad(() => api.get<Meeting>(`/meetings/${id}`), [id])
  const admin = can('Admin')
  const visible = tabs.filter((t) => admin || !t.admin)
  const tab = visible.some((t) => t.key === rest) ? rest : ''

  if (error) return <Alert severity="error">{error}</Alert>
  if (!m) return null

  const remove = async () => {
    if (!(await confirm({ title: 'Toplantı silinsin mi?', message: `"${m.title}" ve tüm katılımcı, okutma ve gönderim kayıtları kalıcı olarak silinecek.`, confirmText: 'Sil', danger: true }))) return
    try {
      await api.del(`/meetings/${m.id}`)
      notify('Toplantı silindi.')
      nav('/toplantilar')
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <Box>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} mb={2}>
        <Stack direction="row" spacing={1} alignItems="flex-start">
          <IconButton onClick={() => nav('/toplantilar')} sx={{ mt: -0.5 }} aria-label="Geri"><ArrowBackIcon /></IconButton>
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Typography variant="h5">{m.title}</Typography>
              <Chip size="small" label={statusLabel[m.status]} color={m.status === 'Active' ? 'success' : 'default'} />
            </Stack>
            <Typography color="text.secondary">{fmtDateLong(m.startsAt)} · {fmtTime(m.startsAt)}{m.endsAt ? `–${fmtTime(m.endsAt)}` : ''}{m.venue ? ` · ${m.venue}` : ''}</Typography>
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} alignItems="center">
          {can('Admin', 'Staff') && <Button variant="contained" startIcon={<QrIcon />} onClick={() => nav(`/okut/${m.id}`)}>Okutma ekranı</Button>}
          {admin && <Tooltip title="Düzenle"><IconButton onClick={() => setEdit(true)}><EditIcon /></IconButton></Tooltip>}
          {admin && <Tooltip title="Sil"><IconButton color="error" onClick={remove}><DeleteIcon /></IconButton></Tooltip>}
        </Stack>
      </Stack>
      <Tabs value={tab} onChange={(_, v) => nav(`/toplantilar/${id}${v ? `/${v}` : ''}`)} variant="scrollable" scrollButtons="auto" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        {visible.map((t) => <Tab key={t.key} value={t.key} label={t.label} />)}
      </Tabs>
      {tab === '' && <ReportTab meeting={m} />}
      {tab === 'katilimcilar' && <ParticipantsTab meeting={m} onChanged={reload} />}
      {tab === 'yaka-kartlari' && <BadgesTab meeting={m} />}
      {tab === 'mesajlar' && <CampaignsTab meeting={m} />}
      {tab === 'okutmalar' && <CheckInsTab meeting={m} onChanged={reload} />}
      {tab === 'gorevliler' && <StaffTab meeting={m} />}
      <MeetingDialog open={edit} meeting={m} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload() }} />
    </Box>
  )
}
