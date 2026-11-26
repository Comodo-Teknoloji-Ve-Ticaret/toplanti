import EmailIcon from '@mui/icons-material/EmailOutlined'
import QrCodeIcon from '@mui/icons-material/QrCode2'
import SmsIcon from '@mui/icons-material/SmsOutlined'
import WhatsAppIcon from '@mui/icons-material/WhatsApp'
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem, Paper, Stack,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api/client'
import type { Audience, AudiencePreview, Category, Channel, Meeting, Template } from '../api/types'
import { audienceLabel, fmtDateLong, fmtTime } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import { useConfirm } from './ConfirmDialog'
import { errorMessage, useNotify } from './Notifier'

const vars = ['AdSoyad', 'Unvan', 'Kurum', 'Toplanti', 'Tarih', 'Saat', 'Yer', 'Adres']

interface Props { open: boolean; meeting: Meeting; participantIds?: string[]; onClose: () => void; onCreated: () => void }

export default function CampaignDialog({ open, meeting, participantIds, onClose, onCreated }: Props) {
  const notify = useNotify()
  const confirm = useConfirm()
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const [channel, setChannel] = useState<Channel>('Email')
  const [audience, setAudience] = useState<Audience>('All')
  const [categoryId, setCategoryId] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [providerTemplateId, setProviderTemplateId] = useState('')
  const [providerParams, setProviderParams] = useState('')
  const [includeQr, setIncludeQr] = useState(true)
  const [preview, setPreview] = useState<AudiencePreview | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { data: templates } = useLoad(() => api.get<Template[]>('/templates'), [])
  const { data: cats } = useLoad(() => api.get<Category[]>('/categories'), [])
  const ids = participantIds?.length ? participantIds : null

  useEffect(() => {
    if (!open) return
    setPreview(null)
    api.post<AudiencePreview>(`/meetings/${meeting.id}/campaigns/preview`, { channel, audience, categoryId: categoryId || null, participantIds: ids })
      .then(setPreview).catch(() => setPreview(null))
  }, [open, channel, audience, categoryId, meeting.id, ids])

  const applyTemplate = (id: string) => {
    setTemplateId(id)
    const t = templates?.find((x) => x.id === id)
    if (!t) return
    setSubject(t.subject ?? '')
    setBody(t.body)
    setProviderTemplateId(t.providerTemplateId ?? '')
    setProviderParams(t.providerParams ?? '')
    setIncludeQr(t.includeQr)
  }

  const insertVar = (v: string) => {
    const el = bodyRef.current
    const token = `{${v}}`
    if (!el) return setBody(body + token)
    const s = el.selectionStart ?? body.length
    const e = el.selectionEnd ?? body.length
    setBody(body.slice(0, s) + token + body.slice(e))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + token.length, s + token.length) })
  }

  const sample = (text: string) => text
    .replaceAll('{AdSoyad}', 'Ayşe Yılmaz').replaceAll('{Unvan}', 'Genel Müdür').replaceAll('{Kurum}', 'Örnek A.Ş.')
    .replaceAll('{Toplanti}', meeting.title).replaceAll('{Tarih}', fmtDateLong(meeting.startsAt)).replaceAll('{Saat}', fmtTime(meeting.startsAt))
    .replaceAll('{Yer}', meeting.venue ?? '').replaceAll('{Adres}', meeting.address ?? '')

  const send = async () => {
    if (!preview) return
    const simulated = !preview.providerConfigured
    const ok = await confirm({
      title: `${preview.reachable} kişiye gönderilsin mi?`,
      message: `${channel === 'Email' ? 'E-posta' : channel === 'Sms' ? 'SMS' : 'WhatsApp'} ile ${preview.reachable} kişiye gönderim başlatılacak.${preview.missingAddress ? ` ${preview.missingAddress} kişinin adresi olmadığı için atlanacak.` : ''}${simulated ? ' Sağlayıcı ayarı yapılmadığından gönderim SİMÜLASYON olarak işlenecek (gerçek mesaj gitmez).' : ''}`,
      confirmText: 'Gönder',
    })
    if (!ok) return
    setBusy(true)
    setError('')
    try {
      await api.post(`/meetings/${meeting.id}/campaigns`, {
        channel, audience, categoryId: categoryId || null, participantIds: ids, templateId: templateId || null, subject: subject || null, body,
        providerTemplateId: providerTemplateId || null, providerParams: providerParams || null, includeQr,
      })
      notify('Gönderim başlatıldı. İlerlemeyi Mesajlar sekmesinden izleyebilirsiniz.')
      onCreated()
    } catch (e) { setError(errorMessage(e)) } finally { setBusy(false) }
  }

  const smsLen = body.length
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Toplu mesaj gönder</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={3} sx={{ pt: 1 }}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <ToggleButtonGroup exclusive value={channel} onChange={(_, v) => v && (setChannel(v), setTemplateId(''))} fullWidth size="small" color="primary">
                <ToggleButton value="Email"><EmailIcon sx={{ mr: 1 }} />E-posta</ToggleButton>
                <ToggleButton value="WhatsApp"><WhatsAppIcon sx={{ mr: 1 }} />WhatsApp</ToggleButton>
                <ToggleButton value="Sms"><SmsIcon sx={{ mr: 1 }} />SMS</ToggleButton>
              </ToggleButtonGroup>
              {ids ? <Alert severity="info">Seçili {ids.length} katılımcıya gönderilecek.</Alert> : (
                <Stack direction="row" spacing={2}>
                  <TextField select label="Kime" value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                    {(Object.keys(audienceLabel) as Audience[]).map((a) => <MenuItem key={a} value={a}>{audienceLabel[a]}</MenuItem>)}
                  </TextField>
                  {audience === 'Category' && (
                    <TextField select label="Kategori" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                      {cats?.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                    </TextField>
                  )}
                </Stack>
              )}
              <TextField select label="Şablon" value={templateId} onChange={(e) => applyTemplate(e.target.value)}>
                <MenuItem value="">— Şablonsuz yaz —</MenuItem>
                {templates?.filter((t) => t.channel === channel && t.isActive).map((t) => <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>)}
              </TextField>
              {channel === 'Email' && <TextField label="Konu" value={subject} onChange={(e) => setSubject(e.target.value)} required />}
              <TextField label="Mesaj" value={body} onChange={(e) => setBody(e.target.value)} multiline minRows={6} required inputRef={bodyRef}
                helperText={channel === 'Sms' ? `${smsLen} karakter · ~${Math.max(1, Math.ceil(smsLen / 155))} SMS` : undefined} />
              <Box>
                <Typography variant="caption" color="text.secondary">Kişiye özel alan ekle:</Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap mt={0.5}>
                  {vars.map((v) => <Chip key={v} size="small" label={`{${v}}`} onClick={() => insertVar(v)} variant="outlined" />)}
                </Stack>
              </Box>
              {channel === 'Email' && <FormControlLabel control={<Checkbox checked={includeQr} onChange={(e) => setIncludeQr(e.target.checked)} />} label="Kişinin giriş QR kodunu e-postaya ekle (davetiye)" />}
              {channel === 'WhatsApp' && (
                <>
                  <Alert severity="warning">
                    WhatsApp'ta işletmenin başlattığı toplu mesajlar için Meta onaylı <b>şablon</b> gerekir. Gupshup panelinde onaylanan şablonun kimliğini girin;
                    boş bırakırsanız düz metin gider ve yalnız son 24 saatte size yazmış kişilere ulaşır.
                  </Alert>
                  <Stack direction="row" spacing={2}>
                    <TextField label="Gupshup şablon kimliği" value={providerTemplateId} onChange={(e) => setProviderTemplateId(e.target.value)} />
                    <TextField label="Şablon parametreleri (sırayla)" value={providerParams} onChange={(e) => setProviderParams(e.target.value)} placeholder="AdSoyad,Toplanti,Tarih" />
                  </Stack>
                </>
              )}
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Typography variant="subtitle2" mb={1}>Önizleme</Typography>
            <Paper variant="outlined" sx={{ p: 2, bgcolor: channel === 'WhatsApp' ? '#E7F8DC' : channel === 'Sms' ? 'action.hover' : 'background.paper', color: channel === 'WhatsApp' ? '#111' : undefined, borderRadius: 3, minHeight: 200 }}>
              {channel === 'Email' && <Typography fontWeight={700} mb={1}>{sample(subject) || 'Konu'}</Typography>}
              <Typography sx={{ whiteSpace: 'pre-wrap' }} variant="body2">{sample(body) || 'Mesaj metni burada görünecek.'}</Typography>
              {channel === 'Email' && includeQr && (
                <Box sx={{ mt: 2, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2, textAlign: 'center' }}>
                  <QrCodeIcon sx={{ fontSize: 90, display: 'block', mx: 'auto' }} />
                  <Typography variant="caption">Kişiye özel giriş QR kodu</Typography>
                </Box>
              )}
            </Paper>
            {preview && (
              <Stack spacing={1} mt={2}>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip label={`Hedef: ${preview.total} kişi`} />
                  <Chip color="success" label={`Ulaşılabilir: ${preview.reachable}`} />
                  {preview.missingAddress > 0 && <Chip color="warning" label={`Adresi yok: ${preview.missingAddress}`} />}
                </Stack>
                {!preview.providerConfigured && <Alert severity="info">Bu kanalın sağlayıcı ayarı yok: gönderim <b>simülasyon</b> olarak işlenir. Entegrasyonlar sayfasından bağlayabilirsiniz.</Alert>}
              </Stack>
            )}
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Vazgeç</Button>
        <Button variant="contained" onClick={send} disabled={busy || !body.trim() || !preview?.reachable || (channel === 'Email' && !subject.trim())}>
          {preview ? `${preview.reachable} kişiye gönder` : 'Gönder'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
