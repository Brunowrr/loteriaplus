import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyUiTheme,
  loadUiTheme,
  saveUiTheme,
  toggleUiTheme,
  UI_THEME_KEY,
} from './theme'

describe('ui theme', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, String(v))
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
    })
  })

  it('persiste e carrega preferência', () => {
    saveUiTheme('light')
    expect(localStorage.getItem(UI_THEME_KEY)).toBe('light')
    expect(loadUiTheme()).toBe('light')
    saveUiTheme('dark')
    expect(loadUiTheme()).toBe('dark')
  })

  it('aplica data-theme no documento', () => {
    const dataset: Record<string, string> = {}
    const style = { colorScheme: '' }
    const meta = { setAttribute: vi.fn() }
    vi.stubGlobal('document', {
      documentElement: { dataset, style },
      querySelector: () => meta,
    })
    applyUiTheme('light')
    expect(dataset.theme).toBe('light')
    expect(style.colorScheme).toBe('light')
    expect(meta.setAttribute).toHaveBeenCalledWith('content', '#f0f4f8')
    applyUiTheme('dark')
    expect(dataset.theme).toBe('dark')
    vi.unstubAllGlobals()
  })

  it('alterna entre claro e escuro', () => {
    expect(toggleUiTheme('dark')).toBe('light')
    expect(toggleUiTheme('light')).toBe('dark')
  })
})
