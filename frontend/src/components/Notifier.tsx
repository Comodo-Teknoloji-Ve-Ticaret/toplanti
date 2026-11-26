import { Alert, Snackbar } from '@mui/material'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type Kind = 'success' | 'error' | 'info' | 'warning'
const Ctx = createContext<(msg: string, kind?: Kind) => void>(() => {})

export function NotifierProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ msg: string; kind: Kind; key: number } | null>(null)
  const notify = useCallback((msg: string, kind: Kind = 'success') => setState({ msg, kind, key: Date.now() }), [])
  return (
    <Ctx.Provider value={notify}>
      {children}
      <Snackbar key={state?.key} open={!!state} autoHideDuration={4500} onClose={() => setState(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        <Alert severity={state?.kind ?? 'info'} variant="filled" onClose={() => setState(null)} sx={{ width: '100%' }}>
          {state?.msg}
        </Alert>
      </Snackbar>
    </Ctx.Provider>
  )
}

export const useNotify = () => useContext(Ctx)

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : 'Beklenmeyen hata'
}
