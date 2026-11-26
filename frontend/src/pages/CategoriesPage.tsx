import AddIcon from '@mui/icons-material/Add'
import DeleteIcon from '@mui/icons-material/DeleteOutline'
import { Box, Button, Card, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { Category } from '../api/types'
import { useConfirm } from '../components/ConfirmDialog'
import { errorMessage, useNotify } from '../components/Notifier'
import { useLoad } from '../lib/useLoad'

export default function CategoriesPage() {
  const notify = useNotify()
  const confirm = useConfirm()
  const { data, reload } = useLoad(() => api.get<Category[]>('/categories'), [])
  const [rows, setRows] = useState<Category[]>([])
  const [name, setName] = useState('')
  const [color, setColor] = useState('#1565C0')
  useEffect(() => { if (data) setRows(data) }, [data])

  const add = async () => {
    try { await api.post('/categories', { name, color, sortOrder: rows.length + 1 }); setName(''); reload(); notify('Kategori eklendi.') }
    catch (e) { notify(errorMessage(e), 'error') }
  }
  const save = async (c: Category) => {
    try { await api.put(`/categories/${c.id}`, { name: c.name, color: c.color, sortOrder: c.sortOrder }); notify('Kaydedildi.') }
    catch (e) { notify(errorMessage(e), 'error'); reload() }
  }
  const remove = async (c: Category) => {
    if (!(await confirm({ title: `"${c.name}" silinsin mi?`, message: `${c.participantCount} katılımcı kategorisiz kalacak.`, danger: true, confirmText: 'Sil' }))) return
    try { await api.del(`/categories/${c.id}`); reload() } catch (e) { notify(errorMessage(e), 'error') }
  }
  const patch = (id: string, p: Partial<Category>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)))

  return (
    <Box sx={{ maxWidth: 760 }}>
      <Typography variant="h5">Kategoriler</Typography>
      <Typography color="text.secondary" mb={2}>Katılımcı tipleri (VIP, Konuşmacı, Basın…). Renk yaka kartındaki şeride ve okutma ekranına yansır.</Typography>
      <Card sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" spacing={2} alignItems="center">
          <TextField label="Yeni kategori" value={name} onChange={(e) => setName(e.target.value)} />
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 48, height: 40, border: 0, background: 'none' }} aria-label="Renk" />
          <Button variant="contained" startIcon={<AddIcon />} onClick={add} disabled={!name.trim()}>Ekle</Button>
        </Stack>
      </Card>
      <Card>
        <Table>
          <TableHead><TableRow><TableCell>Renk</TableCell><TableCell>Ad</TableCell><TableCell>Sıra</TableCell><TableCell align="right">Katılımcı</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell><input type="color" value={c.color} onChange={(e) => patch(c.id, { color: e.target.value })} onBlur={() => save(c)} style={{ width: 40, height: 32, border: 0, background: 'none' }} aria-label="Renk" /></TableCell>
                <TableCell><TextField value={c.name} onChange={(e) => patch(c.id, { name: e.target.value })} onBlur={() => save(c)} /></TableCell>
                <TableCell sx={{ width: 100 }}><TextField type="number" value={c.sortOrder} onChange={(e) => patch(c.id, { sortOrder: Number(e.target.value) })} onBlur={() => save(c)} /></TableCell>
                <TableCell align="right">{c.participantCount}</TableCell>
                <TableCell align="right"><IconButton color="error" onClick={() => remove(c)}><DeleteIcon /></IconButton></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </Box>
  )
}
