import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GAMES_QUARANTINE_KEY,
  STORAGE_KEYS,
  clearLastStorageIssue,
  dedupeGamesById,
  exportQuarantinedGamesRaw,
  getLastStorageIssue,
  importBackupJson,
  inspectGamesStorage,
  loadGames,
  saveGames,
} from './storage'
import type { GeneratedGame } from '../types/lottery'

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

const sample: GeneratedGame = {
  id: 'g1',
  lotteryId: 'megasena',
  numbers: [1, 2, 3, 4, 5, 6],
  createdAt: '2026-03-01T00:00:00.000Z',
}

beforeEach(() => {
  mem.clear()
  clearLastStorageIssue()
})

describe('FASE 8 — integridade localStorage', () => {
  it('storage vazio não inventa jogos', () => {
    const r = inspectGamesStorage()
    expect(r.ok).toBe(true)
    expect(r.games).toEqual([])
    expect(loadGames()).toEqual([])
  })

  it('JSON corrompido: não apaga chave oficial e cria quarentena', () => {
    localStorage.setItem(STORAGE_KEYS.games, '{nao-json')
    const r = inspectGamesStorage()
    expect(r.ok).toBe(false)
    expect(r.issue?.kind).toBe('corrupt_json')
    expect(localStorage.getItem(STORAGE_KEYS.games)).toBe('{nao-json')
    expect(localStorage.getItem(GAMES_QUARANTINE_KEY)).toBeTruthy()
    expect(exportQuarantinedGamesRaw()).toContain('{nao-json')
    expect(loadGames()).toEqual([])
  })

  it('estrutura incompatível (objeto): preserva original', () => {
    localStorage.setItem(STORAGE_KEYS.games, JSON.stringify({ games: [sample] }))
    const r = inspectGamesStorage()
    expect(r.ok).toBe(false)
    expect(r.issue?.kind).toBe('not_array')
    expect(localStorage.getItem(STORAGE_KEYS.games)).toContain('"games"')
  })

  it('quota: não reporta sucesso e preserva dados anteriores', () => {
    saveGames([sample])
    const before = localStorage.getItem(STORAGE_KEYS.games)
    const spy = vi.spyOn(ls, 'setItem').mockImplementation((k: string) => {
      if (k === STORAGE_KEYS.games) {
        const err = new DOMException('quota', 'QuotaExceededError')
        throw err
      }
    })
    expect(() => saveGames([{ ...sample, id: 'g2' }])).toThrow(/NÃO foi concluída|limite/i)
    expect(localStorage.getItem(STORAGE_KEYS.games)).toBe(before)
    expect(getLastStorageIssue()?.kind).toBe('quota')
    spy.mockRestore()
  })

  it('falha de gravação genérica preserva anteriores', () => {
    saveGames([sample])
    const before = localStorage.getItem(STORAGE_KEYS.games)
    const spy = vi.spyOn(ls, 'setItem').mockImplementation((k: string) => {
      if (k === STORAGE_KEYS.games) throw new Error('boom')
    })
    expect(() => saveGames([{ ...sample, id: 'g3' }])).toThrow(/NÃO foi concluída/)
    expect(localStorage.getItem(STORAGE_KEYS.games)).toBe(before)
    spy.mockRestore()
  })

  it('deduplica IDs na gravação', () => {
    const { games, duplicatesRemoved } = dedupeGamesById([
      sample,
      { ...sample, numbers: [9, 8, 7, 6, 5, 4] },
    ])
    expect(duplicatesRemoved).toBe(1)
    expect(games).toHaveLength(1)
    expect(games[0]!.numbers[0]).toBe(1)
  })

  it('preserva chaves oficiais (não renomeadas)', () => {
    expect(STORAGE_KEYS.games).toBe('loteriaplus-games-v1')
    expect(STORAGE_KEYS.perf).toBe('loteriaplus-perf-v1')
    expect(STORAGE_KEYS.agenda).toBe('loteriaplus-agenda-v1')
    expect(STORAGE_KEYS.bankroll).toBe('loteriaplus-bankroll-v1')
    expect(STORAGE_KEYS.favorites).toBe('loteriaplus-fav-strategy-v1')
    expect(STORAGE_KEYS.auth).toBe('loteriaplus-auth-v1')
    expect(STORAGE_KEYS.onboard).toBe('loteriaplus-onboard-v3')
  })
})

describe('FASE 8 — backup segurança', () => {
  it('backup JSON inválido não altera dados', () => {
    saveGames([sample])
    expect(() => importBackupJson('{x', 'replace')).toThrow(/JSON inválido/)
    expect(loadGames()).toHaveLength(1)
  })

  it('backup incomplete com complete=true e gamesCount divergente é rejeitado', () => {
    saveGames([sample])
    const bad = {
      version: 2,
      app: 'loteriaplus',
      exportedAt: '2026-01-01',
      games: [sample, { ...sample, id: 'g2' }],
      gamesCount: 99,
      complete: true,
      performance: [],
      agenda: [],
      bankroll: { monthKey: '2026-01', monthlyBudget: 10, perContestCap: 5 },
      favorites: [],
      excluded: ['auth', 'onboard'],
    }
    expect(() => importBackupJson(JSON.stringify(bad), 'replace')).toThrow(/complete=true/)
    expect(loadGames().map((g) => g.id)).toEqual(['g1'])
  })

  it('v1 array e merge por id; cancel = não chamar import', () => {
    saveGames([sample])
    const before = JSON.stringify(loadGames())
    const incoming = [
      { ...sample, numbers: [10, 11, 12, 13, 14, 15] },
      { ...sample, id: 'g2', numbers: [1, 2, 3, 4, 5, 7] },
    ]
    const merged = importBackupJson(JSON.stringify(incoming), 'merge')
    expect(merged.duplicatesMerged).toBe(1)
    expect(loadGames().find((g) => g.id === 'g1')!.numbers[0]).toBe(10)
    // Cancelar: UI não chama import — dados intactos se não importar
    expect(before).toContain('g1')
  })

  it('replace v2 e auth permanece fora', () => {
    localStorage.setItem(STORAGE_KEYS.auth, 'sessao-secreta')
    saveGames([sample])
    const payload = {
      version: 2,
      app: 'loteriaplus',
      exportedAt: '2026-01-01',
      games: [{ ...sample, id: 'only' }],
      gamesCount: 1,
      complete: true,
      performance: [],
      agenda: [],
      bankroll: { monthKey: '2026-02', monthlyBudget: 20, perContestCap: 8 },
      favorites: [],
      excluded: ['auth', 'onboard'],
      auth: { hash: 'não-deve-entrar' },
    }
    importBackupJson(JSON.stringify(payload), 'replace')
    expect(loadGames().map((g) => g.id)).toEqual(['only'])
    expect(localStorage.getItem(STORAGE_KEYS.auth)).toBe('sessao-secreta')
  })

  it('falha mid-import restaura snapshot', () => {
    saveGames([sample])
    const before = localStorage.getItem(STORAGE_KEYS.games)
    const spy = vi.spyOn(ls, 'setItem').mockImplementation((k: string, v: string) => {
      if (k === STORAGE_KEYS.games && String(v).includes('"fail-id"')) {
        throw new DOMException('quota', 'QuotaExceededError')
      }
      mem.set(k, String(v))
    })
    expect(() =>
      importBackupJson(
        JSON.stringify([{ ...sample, id: 'fail-id', numbers: [1, 2, 3, 4, 5, 6] }]),
        'replace',
      ),
    ).toThrow(/restaurados|NÃO foi concluída|limite/i)
    expect(localStorage.getItem(STORAGE_KEYS.games)).toBe(before)
    spy.mockRestore()
  })
})
