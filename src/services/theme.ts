export type UiTheme = 'dark' | 'light'

export const UI_THEME_KEY = 'loteriaplus-ui-theme-v1'

export function resolveSystemTheme(): UiTheme {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function loadUiTheme(): UiTheme {
  try {
    const raw = localStorage.getItem(UI_THEME_KEY)
    if (raw === 'light' || raw === 'dark') return raw
  } catch {
    /* ignore */
  }
  return resolveSystemTheme()
}

export function saveUiTheme(theme: UiTheme): void {
  try {
    localStorage.setItem(UI_THEME_KEY, theme)
  } catch {
    /* ignore */
  }
}

export function applyUiTheme(theme: UiTheme): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', theme === 'light' ? '#f0f4f8' : '#0b1220')
  }
}

export function toggleUiTheme(current: UiTheme): UiTheme {
  return current === 'dark' ? 'light' : 'dark'
}
