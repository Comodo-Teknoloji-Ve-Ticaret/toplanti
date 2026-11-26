import { createTheme } from '@mui/material/styles'
import { trTR } from '@mui/material/locale'
import { trTR as gridTr } from '@mui/x-data-grid/locales'

export const theme = createTheme(
  {
    cssVariables: { colorSchemeSelector: 'class' },
    colorSchemes: {
      light: {
        palette: {
          primary: { main: '#1F3A93' },
          secondary: { main: '#00897B' },
          background: { default: '#F4F6FB', paper: '#FFFFFF' },
          success: { main: '#2E7D32' },
        },
      },
      dark: {
        palette: {
          primary: { main: '#8FA8FF' },
          secondary: { main: '#4DB6AC' },
          background: { default: '#0F1320', paper: '#171C2E' },
        },
      },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'Roboto, "Segoe UI", system-ui, sans-serif',
      h4: { fontWeight: 700 },
      h5: { fontWeight: 700 },
      h6: { fontWeight: 600 },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiCard: { defaultProps: { variant: 'outlined' } },
      MuiPaper: { styleOverrides: { outlined: { borderColor: 'var(--mui-palette-divider)' } } },
      MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
      MuiButton: { defaultProps: { disableElevation: true } },
    },
  },
  trTR,
  gridTr,
)
