import PrintIcon from '@mui/icons-material/PrintOutlined'
import { Box, Button, Card, CardContent, FormControlLabel, Grid, MenuItem, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { api } from '../../api/client'
import type { Category, Meeting } from '../../api/types'
import { appPath } from '../../lib/paths'
import { useLoad } from '../../lib/useLoad'

export const badgeSizes = {
  a6: { label: 'Büyük (A6 · 105×148 mm) — A4\'te 4 adet', w: 105, h: 148, cols: 2 },
  std: { label: 'Standart (90×120 mm) — kart cebi / askılı', w: 90, h: 120, cols: 2 },
  card: { label: 'Kartvizit (85×55 mm) — A4\'te 10 adet', w: 85, h: 55, cols: 2 },
} as const

export default function BadgesTab({ meeting }: { meeting: Meeting }) {
  const [size, setSize] = useState<keyof typeof badgeSizes>('a6')
  const [filter, setFilter] = useState('all')
  const { data: cats } = useLoad(() => api.get<Category[]>('/categories'), [])

  const open = () => window.open(appPath(`/yaka-karti/${meeting.id}?boyut=${size}&filtre=${encodeURIComponent(filter)}`), '_blank')

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card>
          <CardContent>
            <Typography variant="h6" mb={2}>Yaka kartı baskısı</Typography>
            <Typography variant="subtitle2" mb={1}>Kart boyutu</Typography>
            <RadioGroup value={size} onChange={(e) => setSize(e.target.value as keyof typeof badgeSizes)}>
              {Object.entries(badgeSizes).map(([k, v]) => <FormControlLabel key={k} value={k} control={<Radio />} label={v.label} />)}
            </RadioGroup>
            <TextField select label="Hangi kartlar" value={filter} onChange={(e) => setFilter(e.target.value)} sx={{ mt: 2 }}>
              <MenuItem value="all">Tüm katılımcılar</MenuItem>
              <MenuItem value="unprinted">Kartı henüz basılmamışlar</MenuItem>
              {cats?.map((c) => <MenuItem key={c.id} value={`cat:${c.id}`}>Kategori: {c.name}</MenuItem>)}
            </TextField>
            <Button variant="contained" size="large" startIcon={<PrintIcon />} sx={{ mt: 3 }} onClick={open} fullWidth>Önizle ve yazdır</Button>
            <Typography variant="body2" color="text.secondary" mt={2}>
              Kartlar yeni sekmede açılır. Yazdırma penceresinde "Kenar boşluğu: Yok" ve "Arka plan grafikleri: Açık" seçin. Baskıdan sonra kartlar "basıldı" olarak işaretlenebilir.
            </Typography>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card sx={{ height: '100%' }}>
          <CardContent>
            <Typography variant="h6" mb={2}>Kart örneği</Typography>
            <Stack alignItems="center">
              <Box sx={{ width: 240, height: 338, borderRadius: 3, border: 1, borderColor: 'divider', overflow: 'hidden', bgcolor: '#fff', color: '#111', display: 'flex', flexDirection: 'column', boxShadow: 3 }}>
                <Box sx={{ bgcolor: '#1F3A93', color: '#fff', p: 1.5, textAlign: 'center' }}><Typography variant="caption" fontWeight={700}>{meeting.title}</Typography></Box>
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 2, textAlign: 'center' }}>
                  <Typography fontWeight={800} fontSize={22} lineHeight={1.1}>Ayşe Yılmaz</Typography>
                  <Typography variant="body2">Genel Müdür</Typography>
                  <Typography variant="body2" fontWeight={600}>Örnek A.Ş.</Typography>
                  <Box sx={{ width: 110, height: 110, mt: 2, background: 'repeating-conic-gradient(#111 0 25%, #fff 0 50%) 0 0/14px 14px', borderRadius: 1 }} />
                </Box>
                <Box sx={{ bgcolor: '#C62828', color: '#fff', textAlign: 'center', py: 0.8, fontWeight: 800, letterSpacing: 2 }}>VIP</Box>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}
