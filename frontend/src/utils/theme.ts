import { useCallback, useEffect, useState } from 'react'

export type AppTheme = 'dark' | 'light'

const THEME_KEY = 'axiom_theme'
const THEME_EVENT = 'axiom-theme-change'

function readStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark'
  const attr = document.documentElement.dataset.theme
  if (attr === 'light' || attr === 'dark') return attr
  try {
    return window.localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function useAppTheme(): { theme: AppTheme; toggleTheme: () => void; setTheme: (t: AppTheme) => void } {
  const [theme, setThemeState] = useState<AppTheme>(readStoredTheme)

  useEffect(() => {
    const sync = () => setThemeState(readStoredTheme())
    window.addEventListener(THEME_EVENT, sync)
    return () => window.removeEventListener(THEME_EVENT, sync)
  }, [])

  const setTheme = useCallback((next: AppTheme) => {
    document.documentElement.dataset.theme = next
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', next === 'light' ? '#ffffff' : '#09090B')
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // ignore storage failure
    }
    setThemeState(next)
    window.dispatchEvent(new Event(THEME_EVENT))
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setTheme])

  return { theme, toggleTheme, setTheme }
}
