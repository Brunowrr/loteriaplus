import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  QUARANTINE_KEYS,
  STORAGE_KEYS,
  clearLastStorageIssue,
  exportQuarantinedRaw,
  getLastStorageIssue,
  inspectAgendaStorage,
  inspectAllPersistentStorage,
  inspectBankrollStorage,
  inspectFavoritesStorage,
  inspectPerformanceStorage,
  loadAgenda,
  loadAllFavorites,
  loadBankroll,
  loadPerformance,
  saveAgenda,
  saveAllFavorites,
  saveBankroll,
  savePerformance,
} from './storage'
import type { AgendaItem, FavoriteStrategy, PerformanceEntry } from './storage'

const mem = new Map<string, string>()
const ls = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    mem.set(k, String(v))
  },
  removeItem: (k: string) => {
    mem.delete(k)
  },
  clear: () => mem.clear(),
}
Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true })

const perf: PerformanceEntry = {
  id: 'p1',
  at: '2026-03-01T00:00:00.000Z',
  lotteryId: 'megasena',
  contest: 1,
  gamesCount: 2,
  bestHits: 4,
  prizedCount: 0,
  strategyTags: [],
}

const agenda: AgendaItem = {
  lotteryId: 'quina',
  budget: 20,
  focus: 'balanced',
  enabled: true,
  remindHour: 10,
  updatedAt: '2026-03-01T00:00:00.000Z',
}

const fav: FavoriteStrategy = {
  lotteryId: 'lotofacil',
  label: 'teste',
  filters: {
    strategies: [],
    evenOdd: 'any',
    hotBias: 0,
    selected: [],
    quantity: 15,
    gamesCount: 1,
  },
  savedAt: '2026-03-01T00:00:00.000Z',
}

beforeEach(() => {
  mem.clear()
  clearLastStorageIssue()
})

describe('FASE 8 complemento — perf', () => {
  it('JSON corrompido: preserva chave e quarentena', () => {
    localStorage.setItem(STORAGE_KEYS.perf, '{perf-quebrado')
    const r = inspectPerformanceStorage()
    expect(r.ok).toBe(false)
    expect(r.issue?.kind).toBe('corrupt_json')
    expect(localStorage.getItem(STORAGE_KEYS.perf)).toBe('{perf-quebrado')
    expect(localStorage.getItem(QUARANTINE_KEYS.perf)).toBeTruthy()
    expect(exportQuarantinedRaw(STORAGE_KEYS.perf)).toContain('{perf-quebrado')
    expect(loadPerformance()).toEqual([])
  })

  it('estrutura não-array: não sobrescreve com []', () => {
    localStorage.setItem(STORAGE_KEYS.perf, JSON.stringify({ entries: [perf] }))
    const r = inspectPerformanceStorage()
    expect(r.ok).toBe(false)
    expect(r.issue?.kind).toBe('not_array')
    expect(localStorage.getItem(STORAGE_KEYS.perf)).toContain('entries')
  })

  it('registros parciais inválidos sem reescrever storage', () => {
    localStorage.setItem(STORAGE_KEYS.perf, JSON.stringify([perf, { id: 1 }]))
    const r = inspectPerformanceStorage()
    expect(r.items).toHaveLength(1)
    expect(r.invalidCount).toBe(1)
    expect(localStorage.getItem(STORAGE_KEYS.perf)).toContain('"p1"')
  })
})

describe('FASE 8 complemento — agenda', () => {
  it('JSON corrompido preserva e quarentena', () => {
    localStorage.setItem(STORAGE_KEYS.agenda, 'not-json')
    const r = inspectAgendaStorage()
    expect(r.ok).toBe(false)
    expect(localStorage.getItem(STORAGE_KEYS.agenda)).toBe('not-json')
    expect(localStorage.getItem(QUARANTINE_KEYS.agenda)).toBeTruthy()
    expect(loadAgenda()).toEqual([])
  })

  it('item inválido não apaga os válidos no disco', () => {
    localStorage.setItem(STORAGE_KEYS.agenda, JSON.stringify([agenda, { foo: 1 }]))
    const r = inspectAgendaStorage()
    expect(r.items).toHaveLength(1)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.agenda)!)).toHaveLength(2)
  })
})

describe('FASE 8 complemento — bankroll', () => {
  it('JSON corrompido: defaults só em memória, chave intacta', () => {
    localStorage.setItem(STORAGE_KEYS.bankroll, '{bank')
    const r = inspectBankrollStorage()
    expect(r.ok).toBe(false)
    expect(r.settings.monthlyBudget).toBe(150)
    expect(localStorage.getItem(STORAGE_KEYS.bankroll)).toBe('{bank')
    expect(localStorage.getItem(QUARANTINE_KEYS.bankroll)).toBeTruthy()
    expect(loadBankroll().monthlyBudget).toBe(150)
  })

  it('objeto incompatível (array) vai para quarentena', () => {
    localStorage.setItem(STORAGE_KEYS.bankroll, JSON.stringify([1, 2]))
    const r = inspectBankrollStorage()
    expect(r.issue?.kind).toBe('incompatible')
    expect(localStorage.getItem(STORAGE_KEYS.bankroll)).toContain('[')
  })

  it('NaN não é gravado; saveBankroll recusa', () => {
    expect(() =>
      saveBankroll({ monthKey: '2026-03', monthlyBudget: Number.NaN, perContestCap: 10 }),
    ).toThrow(/Nada foi alterado/)
  })
})

describe('FASE 8 complemento — favorites', () => {
  it('JSON corrompido: preserva e quarentena', () => {
    localStorage.setItem(STORAGE_KEYS.favorites, '{fav')
    const r = inspectFavoritesStorage()
    expect(r.ok).toBe(false)
    expect(localStorage.getItem(STORAGE_KEYS.favorites)).toBe('{fav')
    expect(localStorage.getItem(QUARANTINE_KEYS.favorites)).toBeTruthy()
    expect(loadAllFavorites()).toEqual([])
  })

  it('quota em favoritos não engole erro', () => {
    saveAllFavorites([fav])
    const before = localStorage.getItem(STORAGE_KEYS.favorites)
    const spy = vi.spyOn(ls, 'setItem').mockImplementation((k: string) => {
      if (k === STORAGE_KEYS.favorites) {
        throw new DOMException('quota', 'QuotaExceededError')
      }
    })
    expect(() => saveAllFavorites([fav, { ...fav, lotteryId: 'megasena' }])).toThrow(
      /NÃO foi concluída/,
    )
    expect(localStorage.getItem(STORAGE_KEYS.favorites)).toBe(before)
    spy.mockRestore()
  })
})

describe('FASE 8 complemento — inspeção agregada + gravação', () => {
  it('inspectAll reporta corrupção de perf', () => {
    localStorage.setItem(STORAGE_KEYS.perf, '{x')
    const all = inspectAllPersistentStorage()
    expect(all.issue?.key).toBe(STORAGE_KEYS.perf)
    expect(all.issues.some((i) => i.key === STORAGE_KEYS.perf)).toBe(true)
  })

  it('gravação válida de seções funciona', () => {
    savePerformance([perf])
    saveAgenda([agenda])
    saveBankroll({ monthKey: '2026-03', monthlyBudget: 80, perContestCap: 20 })
    saveAllFavorites([fav])
    expect(loadPerformance()).toHaveLength(1)
    expect(loadAgenda()[0]!.lotteryId).toBe('quina')
    expect(loadBankroll().monthlyBudget).toBe(80)
    expect(loadAllFavorites()).toHaveLength(1)
    expect(getLastStorageIssue()).toBeNull()
  })
})
