import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Participant } from '../api/types'
import { useConfirm } from './ConfirmDialog'
import { errorMessage, useNotify } from './Notifier'

export default function QrDialog({ participant, meetingId, onClose, onChanged }: { participant: Participant | null; meetingId: string; onClose: () => void; onChanged: (p: Participant) => void }) {
  const [src, setSrc] = useState('')
  const confirm = useConfirm()
  const notify = useNotify()
  useEffect(() => {
    if (participant?.badgeCode) QRCode.toDataURL(participant.badgeCode, { width: 320, margin: 1, errorCorrectionLevel: 'M' }).then(setSrc)
  }, [participant?.badgeCode])

  const regenerate = async () => {
    if (!participant) return
    if (!(await confirm({ title: 'Yeni kod üretilsin mi?', message: 'Eski yaka kartı ve e-postadaki QR artık geçersiz olur. Kişiye yeni kart basmanız gerekir.', confirmText: 'Yeni kod üret', danger: true }))) return
    try {
      onChanged(await api.post<Participant>(`/meetings/${meetingId}/participants/${participant.id}/regenerate-code`))
      notify('Yeni kod üretildi.')
    } catch (e) { notify(errorMessage(e), 'error') }
  }

  return (
    <Dialog open={!!participant} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{participant?.fullName}</DialogTitle>
      <DialogContent sx={{ textAlign: 'center' }}>
        {src && <Box component="img" src={src} alt="QR" sx={{ width: 260, height: 260 }} />}
        <Typography fontFamily="monospace" color="text.secondary">{participant?.badgeCode}</Typography>
        <Alert severity="info" sx={{ mt: 2, textAlign: 'left' }}>Kart kaybolduysa veya başkasına geçtiyse yeni kod üretin; eski kod okutulduğunda "geçersiz kart" uyarısı verir.</Alert>
      </DialogContent>
      <DialogActions><Button color="error" onClick={regenerate}>Yeni kod üret</Button><Button onClick={onClose}>Kapat</Button></DialogActions>
    </Dialog>
  )
}
