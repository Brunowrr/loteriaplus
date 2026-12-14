import { beforeEach, describe, expect, it } from 'vitest'
import type { GeneratedGame } from '../types/lottery'
import {
  EXPORT_VERSION,
  STORAGE_KEYS,
  buildFullBackup,
  clearGames,
  exportFullBackupJson,
  exportGamesJson,
  importBackupJson,
  importGamesJson,
  loadAgenda,
  loadAllFavorites,
  loadBankroll,
  loadGames,
  loadPerformance,
  messageClearAllGames,
  messageRemoveGame,
  messageRemoveGroup,
  removeGame,
  removeGames,
  saveAgenda,
  saveAllFavorites,
  saveBankroll,
  saveGames,
  savePerformance,
} from './storage'

const mem = new Map<string, string>()
const ls = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => {
    mem.set(k, v)
  },
  removeItem: (k: string) => {
    mem.delete(k)
  },
  clear: () => mem.clear(),
  key: () => null,
  get length() {
    return mem.size
  },
}
Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true })

beforeEach(() => mem.clear())

const sample: GeneratedGame = {
  id: 'g1',
  lotteryId: 'megasena',
  numbers: [1, 2, 3, 4, 5, 6],
  createdAt: '2024-01-01T00:00:00.000Z',
}

const sample2: GeneratedGame = {
  id: 'g2',
  lotteryId: 'lotofacil',
  numbers: Array.from({ length: 15 }, (_, i) => i + 1),
  createdAt: '2024-02-01T00:00:00.000Z',
  checked: true,
  prized: true,
  matchedContest: 100,
}

describe('confirmações de exclusão (mensagens)', () => {
  it('identifica jogo individual', () => {
    const msg = messageRemoveGame(sample, 'Jogo 1')
    expect(msg).toMatch(/Jogo 1/)
    expect(msg).toMatch(/megasena/)
    expect(msg).toMatch(/1-2-3-4-5-6/)
    expect(msg).toMatch(/não pode ser desfeita/)
  })

  it('identifica grupo sem afetar outros', () => {
    const msg = messageRemoveGroup({
      lotteryName: 'Mega-Sena',
      contestLabel: 'Concurso 2900',
      count: 3,
    })
    expect(msg).toMatch(/grupo inteiro/)
    expect(msg).toMatch(/Mega-Sena/)
    expect(msg).toMatch(/2900/)
    expect(msg).toMatch(/3 jogo/)
    expect(msg).toMatch(/Outros grupos permanecem/)
  })

  it('limpeza geral informa escopo', () => {
    const msg = messageClearAllGames(12)
    expect(msg).toMatch(/TODOS os 12/)
    expect(msg).toMatch(/Banca, agenda/)
  })
})

describe('exclusão storage', () => {
  it('remove jogo individual e preserva os demais', () => {
    saveGames([sample, sample2])
    const next = removeGame('g1')
    expect(next.map((g) => g.id)).toEqual(['g2'])
  })

  it('remove só o grupo pedido', () => {
    saveGames([sample, sample2])
    const next = removeGames(['g2'])
    expect(next.map((g) => g.id)).toEqual(['g1'])
  })

  it('clearGames esvazia só a key de jogos', () => {
    saveGames([sample])
    saveBankroll({ monthKey: '2026-01', monthlyBudget: 200, perContestCap: 40 })
    clearGames()
    expect(loadGames()).toEqual([])
    expect(loadBankroll().monthlyBudget).toBe(200)
    expect(mem.has(STORAGE_KEYS.bankroll)).toBe(true)
    expect(mem.has(STORAGE_KEYS.games)).toBe(false)
  })
})

describe('importGamesJson / v1', () => {
  it('rejeita JSON inválido', () => {
    expect(() => importGamesJson('{nope')).toThrow(/JSON inválido/)
  })

  it('rejeita lista sem jogos válidos', () => {
    expect(() => importGamesJson(JSON.stringify([{ id: 'x' }]))).toThrow(/Nenhum jogo válido/)
  })

  it('rejeita versão futura de backup', () => {
    expect(() =>
      importGamesJson(JSON.stringify({ version: 99, exportedAt: '', games: [sample] })),
    ).toThrow(/mais novo/)
  })

  it('aceita array cru e backup v1', () => {
    const fromArray = importGamesJson(JSON.stringify([sample]), 'replace')
    expect(fromArray.some((g) => g.id === 'g1')).toBe(true)

    const backup = exportGamesJson([sample])
    const parsed = JSON.parse(backup)
    expect(parsed.version).toBe(1)
    const fromBackup = importGamesJson(backup, 'replace')
    expect(fromBackup.some((g) => g.id === 'g1')).toBe(true)
  })

  it('não marca premiado sem checked', () => {
    const dirty = { ...sample, id: 'dirty', prized: true, checked: false }
    const next = importGamesJson(JSON.stringify([dirty]), 'replace')
    expect(next[0].prized).toBe(false)
  })
})

describe('backup v2 completo', () => {
  it('exporta seções previstas sem auth', () => {
    saveGames([sample])
    savePerformance([
      {
        id: 'p1',
        at: '2024-01-01T00:00:00.000Z',
        lotteryId: 'megasena',
        contest: 1,
        gamesCount: 1,
        bestHits: 4,
        prizedCount: 0,
        strategyTags: ['pares'],
      },
    ])
    saveAgenda([
      {
        lotteryId: 'megasena',
        budget: 50,
        focus: 'balanced',
        enabled: true,
        remindHour: 9,
        updatedAt: '2024-01-01T00:00:00.000Z',
      },
    ])
    saveBankroll({ monthKey: '2026-01', monthlyBudget: 180, perContestCap: 30 })
    saveAllFavorites([
      {
        lotteryId: 'megasena',
        label: 'teste',
        filters: {
          strategies: [],
          evenOdd: 'any',
          hotBias: 0,
          selected: [],
          quantity: 6,
          gamesCount: 1,
        },
        savedAt: '2024-01-01T00:00:00.000Z',
      },
    ])
    localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify({ hash: 'secret' }))

    const raw = exportFullBackupJson()
    const payload = JSON.parse(raw)
    expect(payload.version).toBe(2)
    expect(payload.app).toBe('loteriaplus')
    expect(payload.games).toHaveLength(1)
    expect(payload.gamesCount).toBe(1)
    expect(payload.complete).toBe(true)
    expect(payload.performance).toHaveLength(1)
    expect(payload.agenda).toHaveLength(1)
    expect(payload.bankroll.monthlyBudget).toBe(180)
    expect(payload.favorites).toHaveLength(1)
    expect(payload.excluded).toEqual(['auth', 'onboard'])
    expect(raw).not.toMatch(/secret/)
    expect(payload.auth).toBeUndefined()
    expect(EXPORT_VERSION).toBe(2)
  })

  it('salva e exporta mais de 200 jogos sem perda silenciosa', () => {
    const many: GeneratedGame[] = Array.from({ length: 250 }, (_, i) => ({
      id: `big-${i}`,
      lotteryId: 'megasena' as const,
      numbers: [1, 2, 3, 4, 5, 6],
      createdAt: new Date(2024, 0, 1, 0, 0, i).toISOString(),
    }))
    saveGames(many)
    expect(loadGames()).toHaveLength(250)

    const { payload, meta } = buildFullBackup()
    expect(meta.complete).toBe(true)
    expect(meta.gamesExported).toBe(250)
    expect(payload.games).toHaveLength(250)
    expect(payload.complete).toBe(true)
    expect(payload.gamesCount).toBe(250)
  })

  it('exportação parcial NÃO se declara completa', () => {
    saveGames([sample, sample2])
    const { payload, meta } = buildFullBackup([sample])
    expect(meta.complete).toBe(false)
    expect(payload.complete).toBe(false)
    expect(payload.note).toMatch(/parcial|não é backup completo/i)
    expect(payload.games).toHaveLength(1)
  })

  it('importa backup grande (>200) sem cortar', () => {
    const many: GeneratedGame[] = Array.from({ length: 220 }, (_, i) => ({
      id: `imp-${i}`,
      lotteryId: 'quina' as const,
      numbers: [1, 2, 3, 4, 5],
      createdAt: new Date(2024, 0, 1, 0, 0, i).toISOString(),
    }))
    const raw = JSON.stringify({
      version: 2,
      app: 'loteriaplus',
      exportedAt: new Date().toISOString(),
      games: many,
      gamesCount: 220,
      complete: true,
      performance: [],
      agenda: [],
      bankroll: { monthKey: '', monthlyBudget: 10, perContestCap: 5 },
      favorites: [],
      excluded: ['auth', 'onboard'],
    })
    const result = importBackupJson(raw, 'replace')
    expect(result.games).toHaveLength(220)
    expect(loadGames()).toHaveLength(220)
  })

  it('mescla sem duplicar ids; conta atualizações', () => {
    saveGames([sample])
    const updated = { ...sample, numbers: [10, 11, 12, 13, 14, 15] }
    const result = importBackupJson(JSON.stringify([updated, sample2]), 'merge')
    expect(result.duplicatesMerged).toBe(1)
    expect(result.games).toHaveLength(2)
    expect(result.games.find((g) => g.id === 'g1')?.numbers).toEqual([10, 11, 12, 13, 14, 15])
  })

  it('substituir troca o conjunto inteiro', () => {
    saveGames([sample, sample2])
    const result = importBackupJson(JSON.stringify([sample]), 'replace')
    expect(result.mode).toBe('replace')
    expect(result.games.map((g) => g.id)).toEqual(['g1'])
  })

  it('cancelar restauração = não chamar import (dados intactos)', () => {
    // Simula o fluxo UI: Cancelar só descarta o pending, sem importBackupJson
    saveGames([sample])
    const before = JSON.stringify(loadGames())
    const pending: string | null = exportFullBackupJson()
    const cancelled = true
    if (!cancelled && pending) {
      importBackupJson(pending, 'replace')
    }
    expect(JSON.stringify(loadGames())).toBe(before)
  })

  it('importa v2 replace e mescla', () => {
    saveGames([sample])
    const full = exportFullBackupJson()
    mem.clear()
    saveGames([sample2])
    const merged = importBackupJson(full, 'merge')
    expect(merged.games.some((g) => g.id === 'g1')).toBe(true)
    expect(merged.games.some((g) => g.id === 'g2')).toBe(true)

    const replaced = importBackupJson(full, 'replace')
    expect(replaced.games.map((g) => g.id)).toEqual(['g1'])
    expect(replaced.restoredSections).toContain('games')
  })

  it('importa v1 antigo após v2 sem exigir migração manual', () => {
    const v1 = exportGamesJson([sample2])
    saveGames([sample])
    const result = importBackupJson(v1, 'merge')
    expect(result.version).toBe(1)
    expect(result.games.some((g) => g.id === 'g1')).toBe(true)
    expect(result.games.some((g) => g.id === 'g2')).toBe(true)
  })

  it('campos ausentes no v2 geram warning e mantêm locais', () => {
    saveBankroll({ monthKey: 'x', monthlyBudget: 99, perContestCap: 9 })
    const partial = JSON.stringify({
      version: 2,
      app: 'loteriaplus',
      exportedAt: new Date().toISOString(),
      games: [sample],
      excluded: ['auth', 'onboard'],
    })
    const result = importBackupJson(partial, 'replace')
    expect(result.warnings.some((w) => /performance ausente/i.test(w))).toBe(true)
    expect(loadBankroll().monthlyBudget).toBe(99)
  })

  it('dados corrompidos / inválidos rejeitados', () => {
    expect(() =>
      importBackupJson(
        JSON.stringify({ version: 2, app: 'loteriaplus', games: [{ id: 'bad' }] }),
      ),
    ).toThrow(/Nenhum jogo válido/)
  })

  it('preserva chaves antigas (auth/onboard) na importação', () => {
    localStorage.setItem(STORAGE_KEYS.auth, 'keep-auth')
    localStorage.setItem(STORAGE_KEYS.onboard, 'keep-onboard')
    const full = JSON.stringify({
      version: 2,
      app: 'loteriaplus',
      exportedAt: '',
      games: [sample],
      performance: [],
      agenda: [],
      bankroll: { monthKey: '', monthlyBudget: 10, perContestCap: 5 },
      favorites: [],
      excluded: ['auth', 'onboard'],
      auth: { passwordHash: 'hack' },
    })
    importBackupJson(full, 'replace')
    expect(localStorage.getItem(STORAGE_KEYS.auth)).toBe('keep-auth')
    expect(localStorage.getItem(STORAGE_KEYS.onboard)).toBe('keep-onboard')
  })

  it('falha durante gravação restaura snapshot', () => {
    saveGames([sample])
    saveBankroll({ monthKey: 'ok', monthlyBudget: 150, perContestCap: 35 })
    const original = ls.setItem.bind(ls)
    ls.setItem = (key: string, value: string) => {
      if (key === STORAGE_KEYS.games && String(value).includes('"g-fail"')) {
        throw new Error('quota')
      }
      original(key, value)
    }

    expect(() =>
      importBackupJson(
        JSON.stringify({
          version: 1,
          exportedAt: '',
          games: [{ ...sample, id: 'g-fail' }],
        }),
        'replace',
      ),
    ).toThrow(/restaurados/)

    ls.setItem = original
    expect(loadGames().map((g) => g.id)).toEqual(['g1'])
    expect(loadBankroll().monthlyBudget).toBe(150)
  })

  it('integridade: performance e agenda após v2', () => {
    const payload = {
      version: 2 as const,
      app: 'loteriaplus' as const,
      exportedAt: new Date().toISOString(),
      games: [sample],
      performance: [
        {
          id: 'p9',
          at: '2024-01-01T00:00:00.000Z',
          lotteryId: 'megasena' as const,
          contest: 9,
          gamesCount: 1,
          bestHits: 2,
          prizedCount: 0,
          strategyTags: [],
        },
      ],
      agenda: [
        {
          lotteryId: 'quina' as const,
          budget: 20,
          focus: 'min_prize' as const,
          enabled: false,
          remindHour: 10,
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
      ],
      bankroll: { monthKey: '2026-03', monthlyBudget: 77, perContestCap: 11 },
      favorites: [],
      excluded: ['auth', 'onboard'] as ['auth', 'onboard'],
    }
    importBackupJson(JSON.stringify(payload), 'replace')
    expect(loadPerformance().some((p) => p.id === 'p9')).toBe(true)
    expect(loadAgenda().some((a) => a.lotteryId === 'quina')).toBe(true)
    expect(loadBankroll().monthlyBudget).toBe(77)
    expect(loadAllFavorites()).toEqual([])
  })
})
