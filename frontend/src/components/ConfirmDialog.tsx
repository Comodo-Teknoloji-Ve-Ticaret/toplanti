import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

interface Opts { title: string; message: string; confirmText?: string; danger?: boolean }
const Ctx = createContext<(o: Opts) => Promise<boolean>>(async () => false)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null)
  const resolver = useRef<(v: boolean) => void>(() => {})
  const confirm = useCallback((o: Opts) => new Promise<boolean>((res) => { resolver.current = res; setOpts(o) }), [])
  const close = (v: boolean) => { resolver.current(v); setOpts(null) }
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Dialog open={!!opts} onClose={() => close(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{opts?.title}</DialogTitle>
        <DialogContent><DialogContentText>{opts?.message}</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => close(false)}>Vazgeç</Button>
          <Button variant="contained" color={opts?.danger ? 'error' : 'primary'} onClick={() => close(true)}>{opts?.confirmText ?? 'Onayla'}</Button>
        </DialogActions>
      </Dialog>
    </Ctx.Provider>
  )
}

export const useConfirm = () => useContext(Ctx)
