import { Alert, Box, Button, Card, CardContent, Checkbox, Grid, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Meeting, Staff, User } from '../../api/types'
import { roleLabel } from '../../auth/AuthContext'
import { errorMessage, useNotify } from '../../components/Notifier'
import { appUrl } from '../../lib/paths'
import { useLoad } from '../../lib/useLoad'

export default function StaffTab({ meeting }: { meeting: Meeting }) {
  const notify = useNotify()
  const { data: users } = useLoad(() => api.get<User[]>('/users'), [])
  const { data: staff } = useLoad(() => api.get<Staff[]>(`/meetings/${meeting.id}/staff`), [meeting.id])
  const [sel, setSel] = useState<Record<string, { on: boolean; gate: string }>>({})
  const [qr, setQr] = useState('')
  const link = appUrl(`/okut/${meeting.id}`)

  useEffect(() => {
    if (!staff) return
    setSel(Object.fromEntries(staff.map((s) => [s.userId, { on: true, gate: s.gate ?? '' }])))
  }, [staff])
  useEffect(() => { QRCode.toDataURL(link, { width: 240, margin: 1 }).then(setQr) }, [link])

  const eligible = (users ?? []).filter((u) => u.isActive && u.role !== 'Viewer')
  const save = async () => {
    try {
      await api.put(`/meetings/${meeting.id}/staff`, Object.entries(sel).filter(([, v]) => v.on).map(([userId, v]) => ({ userId, gate: v.gate || null })))
      notify('Görevli atamaları kaydedildi.')
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 8 }}>
        <Card>
          <CardContent>
            <Typography variant="h6">Giriş görevlileri</Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>Görevliler yalnız atandıkları toplantıda okutma yapabilir; kişisel iletişim bilgilerini göremez.</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell padding="checkbox" /><TableCell>Kullanıcı</TableCell><TableCell>Rol</TableCell><TableCell>Giriş noktası</TableCell></TableRow></TableHead>
              <TableBody>
                {eligible.map((u) => {
                  const v = sel[u.id] ?? { on: false, gate: '' }
                  return (
                    <TableRow key={u.id}>
                      <TableCell padding="checkbox"><Checkbox checked={v.on} onChange={(e) => setSel({ ...sel, [u.id]: { ...v, on: e.target.checked } })} /></TableCell>
                      <TableCell><Typography variant="body2" fontWeight={600}>{u.fullName}</Typography><Typography variant="caption" color="text.secondary">{u.userName}</Typography></TableCell>
                      <TableCell>{roleLabel[u.role]}</TableCell>
                      <TableCell><TextField value={v.gate} placeholder="Kapı 1" onChange={(e) => setSel({ ...sel, [u.id]: { ...v, gate: e.target.value, on: true } })} sx={{ maxWidth: 160 }} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {eligible.length === 0 && <Alert severity="info" sx={{ mt: 2 }}>Önce Kullanıcılar sayfasından "Görevli" rolünde hesap oluşturun.</Alert>}
            <Stack direction="row" justifyContent="flex-end" mt={2}><Button variant="contained" onClick={save}>Kaydet</Button></Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, md: 4 }}>
        <Card>
          <CardContent sx={{ textAlign: 'center' }}>
            <Typography variant="h6">Telefonda aç</Typography>
            <Typography variant="body2" color="text.secondary" mb={2}>Görevliler bu kodu telefon kamerasıyla okutup okutma ekranına girer.</Typography>
            {qr && <Box component="img" src={qr} alt="Okutma ekranı bağlantısı" sx={{ width: 200, height: 200 }} />}
            <Typography variant="caption" sx={{ display: 'block', wordBreak: 'break-all' }}>{link}</Typography>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}
