import { Alert, Button } from '@mui/material'
import { useConfirm } from '../components/ConfirmDialog'

/** GitHub Pages demosunda üstte görünen bilgi şeridi. */
export default function DemoBanner() {
  const confirm = useConfirm()
  const reset = async () => {
    if (!(await confirm({ title: 'Demo verisi sıfırlansın mı?', message: 'Bu cihazdaki tüm demo kayıtları silinip örnek toplantı yeniden yüklenecek.', confirmText: 'Sıfırla', danger: true }))) return
    const { resetDemo } = await import('./mockApi')
    resetDemo()
    window.location.reload()
  }
  return (
    <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={reset}>Demoyu sıfırla</Button>}>
      <b>Demo sürümü:</b> veriler yalnız bu cihazda saklanır, mesajlar gerçekten gönderilmez. Kamera ile QR okutma ve konum gerçekten çalışır.
    </Alert>
  )
}
