import { describe, expect, it } from 'vitest'
import type { GeneratedGame } from '../types/lottery'
import {
  bankrollHistoryRows,
  buildDashboardSnapshot,
  contestReportRows,
  filterGames,
  gamesReportRows,
  modalityReportRows,
  prizedReportRows,
} from './dashboard'
import { csvEscape, rowsToCsv } from './reports'
import type { BankrollSettings, PerformanceEntry } from './storage'

const bank: BankrollSettings = {
  monthKey: '2026-03',
  monthlyBudget: 100,
  perContestCap: 30,
}

function game(partial: Partial<GeneratedGame> & Pick<GeneratedGame, 'id' | 'lotteryId'>): GeneratedGame {
  return {
    numbers: [1, 2, 3, 4, 5, 6],
    createdAt: '2026-03-10T12:00:00.000Z',
    ...partial,
  }
}

describe('dashboard indicators', () => {
  it('vazio sem inventar números', () => {
    const snap = buildDashboardSnapshot({
      games: [],
      bankroll: bank,
      performance: [],
      filters: { period: 'all', lotteryId: 'all' },
    })
    expect(snap.empty).toBe(true)
    expect(snap.totals.games).toBe(0)
    expect(snap.totals.balanceAvailable).toBe(false)
    expect(snap.labels.balance).toBe('—')
    expect(snap.byModality).toHaveLength(0)
  })

  it('separa pendentes, conferidos e premiados identificados', () => {
    const games = [
      game({ id: 'a', lotteryId: 'megasena' }),
      game({ id: 'b', lotteryId: 'megasena', checked: true, prized: false, hits: 3 }),
      game({
        id: 'c',
        lotteryId: 'lotofacil',
        checked: true,
        prized: true,
        prizeAmount: 50,
        numbers: Array.from({ length: 15 }, (_, i) => i + 1),
      }),
      game({
        id: 'd',
        lotteryId: 'lotofacil',
        checked: true,
        prized: true,
        prizeAmount: 0,
        numbers: Array.from({ length: 15 }, (_, i) => i + 1),
      }),
    ]
    const snap = buildDashboardSnapshot({
      games,
      bankroll: bank,
      performance: [],
    })
    expect(snap.totals.games).toBe(4)
    expect(snap.totals.pending).toBe(1)
    expect(snap.totals.checked).toBe(3)
    expect(snap.totals.prizedIdentified).toBe(2)
    expect(snap.totals.prizedWithAmount).toBe(1)
    expect(snap.totals.prizeAmountRegistered).toBe(50)
  })

  it('gasto só conta comprados; saldo só com dados', () => {
    const games = [
      game({ id: '1', lotteryId: 'quina', purchased: true, numbers: [1, 2, 3, 4, 5] }),
      game({ id: '2', lotteryId: 'quina', numbers: [1, 2, 3, 4, 5] }),
      game({
        id: '3',
        lotteryId: 'quina',
        checked: true,
        prized: true,
        prizeAmount: 10,
        purchased: true,
        numbers: [1, 2, 3, 4, 5],
      }),
    ]
    const snap = buildDashboardSnapshot({ games, bankroll: bank, performance: [] })
    expect(snap.totals.purchased).toBe(2)
    expect(snap.totals.spentRegistered).toBeGreaterThan(0)
    expect(snap.totals.balanceAvailable).toBe(true)
    expect(snap.totals.balance).toBe(snap.totals.prizeAmountRegistered - snap.totals.spentRegistered)
  })

  it('filtra por modalidade e período', () => {
    const games = [
      game({ id: 'm', lotteryId: 'megasena', createdAt: '2026-03-01T00:00:00.000Z' }),
      game({ id: 'q', lotteryId: 'quina', createdAt: '2026-03-01T00:00:00.000Z', numbers: [1, 2, 3, 4, 5] }),
      game({ id: 'old', lotteryId: 'megasena', createdAt: '2020-01-01T00:00:00.000Z' }),
    ]
    const onlyMega = filterGames(games, { period: 'all', lotteryId: 'megasena' })
    expect(onlyMega.map((g) => g.id).sort()).toEqual(['m', 'old'])

    const recent = filterGames(
      games,
      { period: '30d', lotteryId: 'all' },
      Date.parse('2026-03-15T00:00:00.000Z'),
    )
    expect(recent.map((g) => g.id).sort()).toEqual(['m', 'q'])
  })

  it('contagem por modalidade coerente', () => {
    const games = [
      game({ id: '1', lotteryId: 'duplasena' }),
      game({ id: '2', lotteryId: 'duplasena' }),
      game({ id: '3', lotteryId: 'timemania', numbers: Array.from({ length: 10 }, (_, i) => i + 1) }),
    ]
    const snap = buildDashboardSnapshot({ games, bankroll: bank, performance: [] })
    const dupla = snap.byModality.find((m) => m.lotteryId === 'duplasena')
    expect(dupla?.total).toBe(2)
    expect(snap.byModality.find((m) => m.lotteryId === 'timemania')?.total).toBe(1)
  })

  it('performance agregada', () => {
    const perf: PerformanceEntry[] = [
      {
        id: 'p1',
        at: '2026-03-01T00:00:00.000Z',
        lotteryId: 'megasena',
        contest: 1,
        gamesCount: 2,
        bestHits: 4,
        prizedCount: 1,
        strategyTags: [],
      },
      {
        id: 'p2',
        at: '2026-03-02T00:00:00.000Z',
        lotteryId: 'megasena',
        contest: 2,
        gamesCount: 1,
        bestHits: 3,
        prizedCount: 0,
        missedBy: 1,
        strategyTags: [],
      },
    ]
    const snap = buildDashboardSnapshot({
      games: [game({ id: 'x', lotteryId: 'megasena' })],
      bankroll: bank,
      performance: perf,
    })
    expect(snap.performance.checks).toBe(2)
    expect(snap.performance.prizedBatches).toBe(1)
    expect(snap.performance.nearMisses).toBe(1)
  })
})

describe('reports CSV', () => {
  it('escapa e inclui cabeçalhos; sem auth', () => {
    const rows = gamesReportRows([
      game({
        id: 'g1',
        lotteryId: 'megasena',
        checked: true,
        prized: true,
        prizeAmount: 12.5,
        purchased: true,
      }),
    ])
    const csv = rowsToCsv(rows, {
      title: 'Meus jogos',
      periodLabel: 'Tudo',
      modalityLabel: 'Todas',
    })
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toMatch(/Meus jogos/)
    expect(csv).toMatch(/modalidade/)
    expect(csv).toMatch(/Mega-Sena/)
    expect(csv).not.toMatch(/\bpassword\b|\bhash\b|\btoken\b|\bsalt\b/i)
    expect(csv).toMatch(/Credenciais de acesso não entram/)
    expect(csvEscape('a;b')).toBe('"a;b"')
  })

  it('CSV vazio não inventa linhas de jogos', () => {
    const csv = rowsToCsv([], { title: 'Vazio' })
    expect(csv).toMatch(/sem dados/)
  })

  it('relatório por modalidade exporta totais', () => {
    const snap = buildDashboardSnapshot({
      games: [
        game({ id: '1', lotteryId: 'quina', numbers: [1, 2, 3, 4, 5] }),
        game({ id: '2', lotteryId: 'quina', numbers: [1, 2, 3, 4, 6] }),
      ],
      bankroll: bank,
      performance: [],
    })
    const rows = modalityReportRows(snap)
    expect(rows).toHaveLength(1)
    expect(rows[0]!.jogos).toBe(2)
  })

  it('exportação não omite jogos filtrados silenciosamente no builder', () => {
    const games = Array.from({ length: 5 }, (_, i) =>
      game({ id: `id-${i}`, lotteryId: 'megasena' }),
    )
    const rows = gamesReportRows(games)
    expect(rows).toHaveLength(5)
    const csv = rowsToCsv(rows, { title: 't' })
    for (let i = 0; i < 5; i++) expect(csv).toContain(`id-${i}`)
  })

  it('relatórios por concurso, premiação e banca', () => {
    const games = [
      game({
        id: 'a',
        lotteryId: 'megasena',
        targetContest: 2800,
        checked: true,
        matchedContest: 2800,
        prized: true,
        prizeAmount: 20,
        purchased: true,
        purchasedAt: '2026-03-05T00:00:00.000Z',
      }),
      game({
        id: 'b',
        lotteryId: 'megasena',
        targetContest: 2800,
        purchased: true,
        purchasedAt: '2026-03-05T00:00:00.000Z',
      }),
    ]
    const byContest = contestReportRows(games)
    expect(byContest).toHaveLength(1)
    expect(byContest[0]!.jogos).toBe(2)
    expect(byContest[0]!.premiados_identificados).toBe(1)

    const prized = prizedReportRows(games)
    expect(prized).toHaveLength(1)
    expect(String(prized[0]!.nota)).toMatch(/não implica recebimento/i)

    const bank = bankrollHistoryRows(games)
    expect(bank.some((r) => r.mes === '2026-03')).toBe(true)
  })
})
