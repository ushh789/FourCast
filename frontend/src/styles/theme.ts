import { createTheme, ThemeProvider } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';

const fontFamily =
  'var(--font-inter), "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const BRAND = {
  main: '#5b5bf0',
  light: '#8b8bff',
  dark: '#4338ca',
};

export type ColorMode = 'light' | 'dark';

const TOKENS = {
  light: { ink: '#0f172a', muted: '#64748b', line: '#e6e8f2', bg: '#f6f7fb', paper: '#ffffff', hover: '#c7cae0' },
  dark: { ink: '#e8eaf6', muted: '#9aa3c0', line: '#262b45', bg: '#0b0d17', paper: '#131626', hover: '#3a4066' },
} as const;

export function createAppTheme(mode: ColorMode) {
  const t = TOKENS[mode];
  const INK = t.ink;
  const MUTED = t.muted;
  const LINE = t.line;
  const dark = mode === 'dark';
  const brand = dark ? { main: '#7c7cff', light: '#a5a5ff', dark: '#5b5bf0' } : BRAND;
  return createTheme({
  palette: {
    mode,
    primary: { ...brand, contrastText: '#fff' },
    secondary: { main: '#ec4899', light: '#f472b6', dark: '#be185d', contrastText: '#fff' },
    success: { main: '#10b981' },
    warning: { main: '#f59e0b' },
    error: { main: '#ef4444' },
    info: { main: '#0ea5e9' },
    text: { primary: INK, secondary: MUTED },
    divider: LINE,
    background: { default: t.bg, paper: t.paper },
  },
  typography: {
    fontFamily,
    h1: { fontSize: '2.5rem', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.03em' },
    h2: { fontSize: '2rem', fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.025em' },
    h3: { fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.02em' },
    h4: { fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.3, letterSpacing: '-0.02em' },
    h5: { fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.4, letterSpacing: '-0.01em' },
    h6: { fontSize: '1rem', fontWeight: 700, lineHeight: 1.5 },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 600, letterSpacing: '0.02em' },
    body1: { fontSize: '1rem', lineHeight: 1.65 },
    body2: { fontSize: '0.875rem', lineHeight: 1.6 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: t.bg },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 12,
          padding: '9px 18px',
          transition: 'transform .15s ease, box-shadow .2s ease, background-color .2s ease',
          '&:active': { transform: 'translateY(1px)' },
        },
        sizeLarge: { padding: '12px 24px', fontSize: '1rem', borderRadius: 14 },
        sizeSmall: { padding: '5px 12px', fontSize: '0.8125rem', borderRadius: 10 },
        containedPrimary: {
          backgroundImage: 'linear-gradient(135deg, #5b5bf0 0%, #8b5cf6 100%)',
          boxShadow: '0 8px 20px -8px rgba(91,91,240,.65)',
          '&:hover': {
            backgroundImage: 'linear-gradient(135deg, #4f4fe0 0%, #7c3aed 100%)',
            boxShadow: '0 12px 26px -10px rgba(91,91,240,.8)',
            transform: 'translateY(-1px)',
          },
          '&.Mui-disabled': {
            backgroundImage: 'none',
            boxShadow: 'none',
          },
        },
        containedError: {
          boxShadow: '0 8px 20px -8px rgba(239,68,68,.6)',
        },
        outlined: {
          borderColor: LINE,
          color: INK,
          backgroundColor: t.paper,
          '&:hover': { borderColor: brand.light, backgroundColor: 'rgba(91,91,240,.04)' },
        },
        outlinedError: {
          '&:hover': { borderColor: '#ef4444', backgroundColor: 'rgba(239,68,68,.05)' },
        },
        text: {
          '&:hover': { backgroundColor: 'rgba(91,91,240,.08)' },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { borderRadius: 12 },
      },
    },
    MuiTextField: {
      defaultProps: { variant: 'outlined', size: 'medium' },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: t.paper,
          transition: 'box-shadow .2s ease, background-color .2s ease',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: LINE },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: t.hover },
          '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(91,91,240,.14)' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: brand.main,
            borderWidth: 1.5,
          },
          '&.Mui-error.Mui-focused': { boxShadow: '0 0 0 4px rgba(239,68,68,.14)' },
        },
        input: { padding: '14px 16px' },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { fontWeight: 500 },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 20,
          border: `1px solid ${LINE}`,
          boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 8px 24px -12px rgba(15,23,42,.10)',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
        rounded: { borderRadius: 18 },
        outlined: { borderColor: LINE },
        elevation1: {
          border: `1px solid ${LINE}`,
          boxShadow: '0 1px 2px rgba(15,23,42,.04), 0 8px 24px -12px rgba(15,23,42,.10)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 600 },
        colorPrimary: { backgroundColor: 'rgba(91,91,240,.10)', color: dark ? '#c7c7ff' : BRAND.dark },
        outlinedPrimary: { borderColor: 'rgba(91,91,240,.25)' },
      },
    },
    MuiAppBar: {
      defaultProps: { elevation: 0 },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 24,
          boxShadow: '0 30px 80px -20px rgba(15,23,42,.35)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontWeight: 700, padding: '24px 24px 8px' } },
    },
    MuiDialogContent: { styleOverrides: { root: { padding: '8px 24px' } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '16px 24px 24px', gap: 4 } } },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          marginTop: 8,
          border: `1px solid ${LINE}`,
          boxShadow: '0 20px 50px -15px rgba(15,23,42,.25)',
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { borderRadius: 10, margin: '2px 6px', fontSize: '0.9rem' },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 14, alignItems: 'center' },
      },
    },
    MuiPaginationItem: {
      styleOverrides: {
        root: { borderRadius: 12, fontWeight: 600 },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { borderRadius: 10, backgroundColor: dark ? '#2a2f4d' : '#0f172a', color: '#fff', fontSize: '0.75rem', padding: '6px 10px' },
      },
    },
    MuiSkeleton: {
      defaultProps: { animation: 'wave' },
    },
  },
  });
}

const theme = createAppTheme('light');

export { theme, ThemeProvider, CssBaseline };
