import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { errorMessage, useNotify } from '../components/Notifier'

export default function ProfilePage() {
  const { user, logout } = useAuth()
  const notify = useNotify()
  const nav = useNavigate()
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (next !== again) return setError('Yeni şifreler eşleşmiyor.')
    try {
      await api.post('/auth/change-password', { currentPassword: cur, newPassword: next })
      notify('Şifre değiştirildi. Lütfen yeni şifrenizle tekrar giriş yapın.')
      await logout()
      nav('/giris')
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <Box sx={{ maxWidth: 480 }}>
      <Typography variant="h5" mb={2}>Şifre değiştir</Typography>
      {user?.mustChangePassword && <Alert severity="warning" sx={{ mb: 2 }}>Güvenliğiniz için ilk girişte şifrenizi değiştirmeniz gerekiyor.</Alert>}
      <Paper component="form" onSubmit={submit} sx={{ p: 3 }} variant="outlined">
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Mevcut şifre" type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />
          <TextField label="Yeni şifre" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required
            helperText="En az 10 karakter; harf ve rakam içermeli." />
          <TextField label="Yeni şifre (tekrar)" type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
          <Button type="submit" variant="contained">Kaydet</Button>
        </Stack>
      </Paper>
    </Box>
  )
}
