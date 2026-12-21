import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { CssBaseline, ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material'
import { LocalizationProvider } from '@mui/x-date-pickers'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'light' | 'dark'>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (event: MediaQueryListEvent) => setMode(event.matches ? 'dark' : 'light')
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = mode
  }, [mode])

  const theme = useMemo(() => createTheme({
    palette: {
      mode,
      primary: { main: '#2E6848', dark: '#214E36', contrastText: '#FFFFFF' },
      secondary: { main: '#C3943B', contrastText: '#1C2A22' },
      background: mode === 'light'
        ? { default: '#F4F6F2', paper: '#FFFFFF' }
        : { default: '#101722', paper: '#172333' },
      text: mode === 'light'
        ? { primary: '#1C2A22', secondary: '#6D786F' }
        : { primary: '#F5F3EE', secondary: '#BCC4CC' },
      error: { main: '#A83E30' },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
      h1: { fontWeight: 700 },
      h2: { fontWeight: 700 },
      button: { textTransform: 'none', fontWeight: 700 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            minHeight: 42,
            borderRadius: 10,
            paddingInline: 18,
            boxShadow: 'none',
            fontWeight: 700,
            textTransform: 'none',
            transition: 'background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
          },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small', variant: 'outlined' },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            minHeight: 42,
            borderRadius: 10,
            backgroundColor: mode === 'light' ? '#FFFFFF' : '#1c2735',
            color: mode === 'light' ? '#171a24' : '#F5F7FA',
          },
          notchedOutline: { borderColor: mode === 'light' ? '#DDE6DE' : '#35463a' },
        },
      },
      MuiDialog: {
        defaultProps: { slotProps: { backdrop: { style: { backgroundColor: 'rgba(15, 31, 21, 0.48)' } } } },
        styleOverrides: { paper: { borderRadius: 18, maxWidth: 640 } },
      },
      MuiDialogTitle: { styleOverrides: { root: { padding: '24px 26px 10px', fontWeight: 700 } } },
      MuiDialogContent: { styleOverrides: { root: { padding: '10px 26px 20px' } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '12px 26px 24px', gap: 8 } } },
      MuiCard: {
        styleOverrides: { root: { borderRadius: 16 } },
      },
      MuiCheckbox: { styleOverrides: { root: { color: '#829286', '&.Mui-checked': { color: '#2E6848' } } } },
      MuiRadio: { styleOverrides: { root: { color: '#829286', '&.Mui-checked': { color: '#2E6848' } } } },
      MuiTooltip: {
        defaultProps: { arrow: true },
      },
    },
  }), [mode])

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline />
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        {children}
      </LocalizationProvider>
    </MuiThemeProvider>
  )
}
