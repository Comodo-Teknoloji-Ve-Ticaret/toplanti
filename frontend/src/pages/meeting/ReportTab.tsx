import DownloadIcon from '@mui/icons-material/FileDownloadOutlined'
import GroupsIcon from '@mui/icons-material/GroupsOutlined'
import HowToRegIcon from '@mui/icons-material/HowToRegOutlined'
import PersonOffIcon from '@mui/icons-material/PersonOffOutlined'
import WarningIcon from '@mui/icons-material/ReportProblemOutlined'
import {
  Avatar, Box, Button, CircularProgress, Card, CardContent, CardHeader, Chip, Grid, List, ListItem, ListItemAvatar, ListItemText, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, Typography,
} from '@mui/material'
import { BarChart } from '@mui/x-charts/BarChart'
import { lazy, Suspense } from 'react'
import { download } from '../../api/client'
import { api } from '../../api/client'
import type { Meeting, Report } from '../../api/types'
import { errorMessage, useNotify } from '../../components/Notifier'
import StatCard from '../../components/StatCard'
import { fmtNum, fmtTime, fmtTimeSec } from '../../lib/format'
import { useLoad } from '../../lib/useLoad'

const ScanMap = lazy(() => import('../../components/ScanMap'))

export default function ReportTab({ meeting }: { meeting: Meeting }) {
  const notify = useNotify()
  const { data: r } = useLoad(() => api.get<Report>(`/meetings/${meeting.id}/report`), [meeting.id], 5000)
  if (!r) return <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box>

  const exportXlsx = async () => {
    try { await download(`/meetings/${meeting.id}/report/export`, `Katilim_Raporu.xlsx`) }
    catch (e) { notify(errorMessage(e), 'error') }
  }
  const issues = r.duplicates + r.unknown + r.wrongMeeting

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'success.main', animation: 'pulse 1.6s infinite', '@keyframes pulse': { '50%': { opacity: 0.3 } } }} />
          <Typography variant="body2" color="text.secondary">Canlı · son güncelleme {fmtTimeSec(r.generatedAt)}</Typography>
        </Stack>
        <Button variant="outlined" startIcon={<DownloadIcon />} onClick={exportXlsx}>Excel raporu</Button>
      </Stack>
      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Davetli" value={fmtNum(r.invited)} icon={<GroupsIcon />} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Katılan" value={fmtNum(r.attended)} icon={<HowToRegIcon />} color="success.main" progress={r.rate}
            hint={<><b>{r.invited} davetliden {r.attended}'i</b> geldi · %{r.rate}</>} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}><StatCard label="Gelmeyen" value={fmtNum(r.notAttended)} icon={<PersonOffIcon />} color="error.main" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <StatCard label="Sorunlu okutma" value={fmtNum(issues)} icon={<WarningIcon />} color="warning.main"
            hint={`${r.duplicates} tekrar · ${r.unknown + r.wrongMeeting} geçersiz · ${r.outsideGeofence} konum dışı · ${r.manualCheckIns} elle`} />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Giriş yoğunluğu" subheader="15 dakikalık dilimler" titleTypographyProps={{ variant: 'h6' }} />
            <CardContent sx={{ pt: 0 }}>
              {r.byTime.length === 0 ? <Typography color="text.secondary">Henüz giriş yok.</Typography> : (
                <BarChart height={260} xAxis={[{ scaleType: 'band', data: r.byTime.map((b) => fmtTime(b.start)) }]}
                  series={[{ data: r.byTime.map((b) => b.count), label: 'Giriş', color: '#1F3A93' }]} margin={{ left: 0, right: 10 }} hideLegend />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Kategoriye göre katılım" titleTypographyProps={{ variant: 'h6' }} />
            <CardContent sx={{ pt: 0 }}>
              <Stack spacing={1.5}>
                {r.byCategory.map((c) => {
                  const pct = c.invited ? (c.attended * 100) / c.invited : 0
                  return (
                    <Box key={c.name}>
                      <Stack direction="row" justifyContent="space-between"><Stack direction="row" spacing={1} alignItems="center"><Box sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: c.color }} /><Typography variant="body2" fontWeight={600}>{c.name}</Typography></Stack>
                        <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>{c.attended}/{c.invited} · %{pct.toFixed(0)}</Typography></Stack>
                      <Box sx={{ mt: 0.5, height: 8, borderRadius: 4, bgcolor: 'action.hover', overflow: 'hidden' }}><Box sx={{ width: `${pct}%`, height: '100%', bgcolor: c.color }} /></Box>
                    </Box>
                  )
                })}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card>
            <CardHeader title="Okutma konumları" subheader={r.venueLatitude ? `Salon çevresi ${r.geofenceMeters} m` : 'Salon konumu girilmemiş — toplantıyı düzenleyip ekleyin'} titleTypographyProps={{ variant: 'h6' }} />
            <Box sx={{ height: 340 }}><Suspense fallback={null}><ScanMap report={r} /></Suspense></Box>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Card sx={{ height: '100%' }}>
            <CardHeader title="Son gelenler" titleTypographyProps={{ variant: 'h6' }} />
            <List dense sx={{ pt: 0, maxHeight: 340, overflow: 'auto' }}>
              {r.recent.length === 0 && <ListItem><ListItemText secondary="Henüz giriş yok." /></ListItem>}
              {r.recent.map((x, i) => (
                <ListItem key={i} secondaryAction={<Typography variant="caption" color="text.secondary">{fmtTime(x.time)}</Typography>}>
                  <ListItemAvatar><Avatar sx={{ bgcolor: x.categoryColor ?? 'grey.500', width: 34, height: 34, fontSize: 14 }}>{x.fullName.slice(0, 1)}</Avatar></ListItemAvatar>
                  <ListItemText primary={x.fullName} secondary={`${x.organization ?? ''}${x.organization ? ' · ' : ''}${x.staffName}`} />
                </ListItem>
              ))}
            </List>
          </Card>
        </Grid>
        <Grid size={12}>
          <Card>
            <CardHeader title="Görevli / kapı performansı" titleTypographyProps={{ variant: 'h6' }} />
            <Table size="small">
              <TableHead><TableRow><TableCell>Görevli</TableCell><TableCell>Kapı</TableCell><TableCell align="right">Kabul</TableCell><TableCell align="right">Tekrar</TableCell><TableCell align="right">Geçersiz</TableCell></TableRow></TableHead>
              <TableBody>
                {r.byStaff.map((s, i) => (
                  <TableRow key={i}>
                    <TableCell>{s.fullName}</TableCell><TableCell>{s.gate ?? '—'}</TableCell>
                    <TableCell align="right"><Chip size="small" color="success" label={s.accepted} /></TableCell>
                    <TableCell align="right">{s.duplicate}</TableCell><TableCell align="right">{s.rejected}</TableCell>
                  </TableRow>
                ))}
                {r.byStaff.length === 0 && <TableRow><TableCell colSpan={5}><Typography color="text.secondary" variant="body2">Henüz okutma yok.</Typography></TableCell></TableRow>}
              </TableBody>
            </Table>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
