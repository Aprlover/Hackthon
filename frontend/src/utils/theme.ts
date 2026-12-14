import { useCallback, useEffect, useState } from 'react'

export type AppTheme = 'dark' | 'light'

const THEME_KEY = 'axiom_theme_v2'
const THEME_EVENT = 'axiom-theme-change'

function readStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light'
  const attr = document.documentElement.dataset.theme
  if (attr === 'light' || attr === 'dark') return attr
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

export function applyThemeToDom(next: AppTheme): void {
  if (typeof document === 'undefined') return
  const isLight = next === 'light'
  const bg = isLight ? '#ffffff' : '#09090b'
  const fg = isLight ? '#111318' : '#fafafa'
  const root = document.documentElement

  root.dataset.theme = next
  root.classList.toggle('theme-light', isLight)
  root.classList.toggle('theme-dark', !isLight)

  // "only light" explicitly opts out of mobile browser Auto-Dark forced color inversion!
  root.style.colorScheme = isLight ? 'only light' : 'dark'
  root.style.backgroundColor = bg
  root.style.color = fg

  if (document.body) {
    document.body.style.backgroundColor = bg
    document.body.style.backgroundImage = 'none'
    document.body.style.color = fg
  }

  const rootEl = document.getElementById('root')
  if (rootEl) {
    rootEl.style.backgroundColor = bg
    rootEl.style.color = fg
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]')
  if (metaTheme) metaTheme.setAttribute('content', bg)

  const metaScheme = document.querySelector('meta[name="color-scheme"]')
  if (metaScheme) metaScheme.setAttribute('content', isLight ? 'only light' : 'dark')
}

export function useAppTheme(): { theme: AppTheme; toggleTheme: () => void; setTheme: (t: AppTheme) => void } {
  const [theme, setThemeState] = useState<AppTheme>(readStoredTheme)

  useEffect(() => {
    applyThemeToDom(readStoredTheme())
    const sync = () => {
      const latest = readStoredTheme()
      applyThemeToDom(latest)
      setThemeState(latest)
    }
    window.addEventListener(THEME_EVENT, sync)
    return () => window.removeEventListener(THEME_EVENT, sync)
  }, [])

  const setTheme = useCallback((next: AppTheme) => {
    applyThemeToDom(next)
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
