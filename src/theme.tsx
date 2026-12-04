import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { SectorId } from './config/sectors';

export type Mode = 'light' | 'dark';

/**
 * Colour roles for each theme. Dark steps are chosen separately, not inverted:
 * on dark, the lightest ramp step sits nearest the surface.
 */
export const COLORS = {
  light: {
    surface: '#f7f8fa',
    card: '#ffffff',
    ink: '#0f172a',
    ink2: '#475569',
    muted: '#64748b',
    grid: '#e5e7eb',
    axis: '#cbd5e1',
    accent: '#2563eb',
    accentScale: ['#eef2ff', '#93b4fd', '#3b82f6', '#2563eb', '#1e40af'],
  },
  dark: {
    surface: '#0b1120',
    card: '#111827',
    ink: '#f1f5f9',
    ink2: '#cbd5e1',
    muted: '#94a3b8',
    grid: '#1f2937',
    axis: '#334155',
    accent: '#60a5fa',
    accentScale: ['#172554', '#1e40af', '#2563eb', '#60a5fa', '#bfdbfe'],
  },
} as const;

export type Palette = (typeof COLORS)[Mode];

/** One colour per sector, shared by map symbols, chips, legends and charts. */
export const SECTOR_COLORS: Record<SectorId, { light: string; dark: string }> = {
  trade: { light: '#2563eb', dark: '#60a5fa' },
  industry: { light: '#f59e0b', dark: '#fbbf24' },
  mining: { light: '#8b5e34', dark: '#c8a27a' },
  finance: { light: '#7c3aed', dark: '#a78bfa' },
  agriculture: { light: '#16a34a', dark: '#4ade80' },
  tourism: { light: '#e11d48', dark: '#fb7185' },
  transport: { light: '#0891b2', dark: '#22d3ee' },
  health: { light: '#0f766e', dark: '#2dd4bf' },
  education: { light: '#4f46e5', dark: '#818cf8' },
  partners: { light: '#db2777', dark: '#f472b6' },
  projects: { light: '#475569', dark: '#94a3b8' },
};

const STORAGE_KEY = 'yeom-theme';

function storedMode(): Mode {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

interface ThemeState {
  mode: Mode;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeState | null>(null);

/** Light by default; the viewer's choice is remembered and stamped on <html data-theme>. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>(storedMode);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);

  const toggle = useCallback(() => {
    setMode((m) => {
      const next: Mode = m === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* storage unavailable: choice lasts for this visit */
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme outside ThemeProvider');
  return ctx;
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { mode, toggle } = useTheme();
  const next = mode === 'dark' ? 'light' : 'dark';
  return (
    <button type="button" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`${next[0].toUpperCase()}${next.slice(1)} theme`}
      className={className}>
      {mode === 'dark' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}
    </button>
  );
}
