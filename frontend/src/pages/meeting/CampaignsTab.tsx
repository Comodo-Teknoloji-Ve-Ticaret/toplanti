import AddIcon from '@mui/icons-material/Add'
import EmailIcon from '@mui/icons-material/EmailOutlined'
import SmsIcon from '@mui/icons-material/SmsOutlined'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import { Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, LinearProgress, Stack, Typography } from '@mui/material'
import { DataGrid, type GridColDef } from '@mui/x-data-grid'
import { useState } from 'react'
import { api } from '../../api/client'
import type { Campaign, Meeting, Paged, Recipient } from '../../api/types'
import CampaignDialog from '../../components/CampaignDialog'
import { errorMessage, useNotify } from '../../components/Notifier'
import { audienceLabel, campaignStatusLabel, fmtDateTime } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'

const icon = { Email: <EmailIcon fontSize="small" />, WhatsApp: <WhatsAppIcon fontSize="small" sx={{ color: '#25D366' }} />, Sms: <SmsIcon fontSize="small" /> }
const recipientLabel = { Pending: 'Bekliyor', Sent: 'Gönderildi', Failed: 'Hata', Skipped: 'Atlandı' } as const
const recipientColor = { Pending: 'default', Sent: 'success', Failed: 'error', Skipped: 'warning' } as const

export default function CampaignsTab({ meeting }: { meeting: Meeting }) {
  const notify = useNotify()
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<Campaign | null>(null)
  const { data, reload } = useLoad(() => api.get<Campaign[]>(`/meetings/${meeting.id}/campaigns`), [meeting.id], 3000)

  const action = async (c: Campaign, kind: 'cancel' | 'retry') => {
    try { await api.post(`/meetings/${meeting.id}/campaigns/${c.id}/${kind}`); notify(kind === 'cancel' ? 'Gönderim iptal edildi.' : 'Hatalı olanlar yeniden sıraya alındı.'); reload() }
    catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography color="text.secondary">E-posta, WhatsApp (Gupshup) ve SMS ile toplu bilgilendirme</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>Yeni gönderim</Button>
      </Stack>
      <Stack spacing={1.5}>
        {data?.length === 0 && <Card sx={{ p: 3 }}><Typography color="text.secondary">Henüz gönderim yapılmadı.</Typography></Card>}
        {data?.map((c) => {
          const done = c.sentCount + c.failedCount + c.skippedCount
          const pct = c.total ? (done * 100) / c.total : 0
          return (
            <Card key={c.id} sx={{ p: 2 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" spacing={1} alignItems="center" mb={0.5} flexWrap="wrap" useFlexGap>
                    {icon[c.channel]}
                    <Typography fontWeight={700} noWrap>{c.subject ?? c.body.slice(0, 60)}</Typography>
                    <Chip size="small" label={campaignStatusLabel[c.status]} color={c.status === 'Completed' ? 'success' : c.status === 'Failed' ? 'error' : c.status === 'Sending' ? 'info' : 'default'} />
                    {c.simulated && <Chip size="small" variant="outlined" color="warning" label="Simülasyon" />}
                  </Stack>
                  <Typography variant="body2" color="text.secondary">{fmtDateTime(c.createdAt)} · {c.createdBy} · {c.categoryName ? `Kategori: ${c.categoryName}` : audienceLabel[c.audience]}</Typography>
                  <LinearProgress variant="determinate" value={pct} sx={{ mt: 1, height: 6, borderRadius: 3 }} color={c.failedCount ? 'warning' : 'success'} />
                </Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip size="small" color="success" variant="outlined" label={`${c.sentCount} gönderildi`} />
                  {c.failedCount > 0 && <Chip size="small" color="error" variant="outlined" label={`${c.failedCount} hata`} />}
                  {c.skippedCount > 0 && <Chip size="small" color="warning" variant="outlined" label={`${c.skippedCount} atlandı`} />}
                  <Button size="small" onClick={() => setDetail(c)}>Detay</Button>
                  {(c.status === 'Queued' || c.status === 'Sending') && <Button size="small" color="error" onClick={() => action(c, 'cancel')}>İptal</Button>}
                  {c.failedCount > 0 && c.status !== 'Sending' && <Button size="small" onClick={() => action(c, 'retry')}>Tekrar dene</Button>}
                </Stack>
              </Stack>
            </Card>
          )
        })}
      </Stack>
      <CampaignDialog open={open} meeting={meeting} onClose={() => setOpen(false)} onCreated={() => { setOpen(false); reload() }} />
      <RecipientsDialog meetingId={meeting.id} campaign={detail} onClose={() => setDetail(null)} />
    </Box>
  )
}

function RecipientsDialog({ meetingId, campaign, onClose }: { meetingId: string; campaign: Campaign | null; onClose: () => void }) {
  const [pg, setPg] = useState({ page: 0, pageSize: 50 })
  const { data, loading } = useLoad(
    () => campaign ? api.get<Paged<Recipient>>(`/meetings/${meetingId}/campaigns/${campaign.id}/recipients?page=${pg.page + 1}&pageSize=${pg.pageSize}`) : Promise.resolve(null),
    [campaign?.id, pg.page, pg.pageSize],
  )
  const cols: GridColDef<Recipient>[] = [
    { field: 'fullName', headerName: 'Kişi', flex: 1 },
    { field: 'address', headerName: 'Adres', flex: 1 },
    { field: 'status', headerName: 'Durum', width: 120, renderCell: (p) => <Chip size="small" color={recipientColor[p.row.status]} label={recipientLabel[p.row.status]} /> },
    { field: 'sentAt', headerName: 'Zaman', width: 150, valueFormatter: (v) => fmtDateTime(v as string) },
    { field: 'error', headerName: 'Hata', flex: 1.2 },
  ]
  return (
    <Dialog open={!!campaign} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Gönderim detayı</DialogTitle>
      <DialogContent>
        {campaign && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{campaign.body}</Typography>}
        <DataGrid rows={data?.items ?? []} rowCount={data?.total ?? 0} columns={cols} loading={loading} paginationMode="server" paginationModel={pg}
          onPaginationModelChange={setPg} pageSizeOptions={[50, 100]} autoHeight density="compact" disableRowSelectionOnClick />
      </DialogContent>
    </Dialog>
  )
}
