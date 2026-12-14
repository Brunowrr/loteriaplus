import { describe, expect, it } from 'vitest'
import { LOTTERIES, defaultFilters } from '../data/lotteries'
import { BASE_TICKET_PRICE, formatBRL, ticketUnitPrice } from '../data/pricing'
import { DRAW_SCHEDULE } from '../data/drawSchedule'
import { isOfficialPrize, minPrizeHits } from './prizeRules'
import { STORAGE_KEYS } from './storage'
import {
  SUPERSETE_COLUMNS,
  SUPERSETE_MAX_PER_COLUMN,
  isSuperSeteReady,
  superSeteCombinations,
  superSeteTicketPrice,
  volanteCostSummary,
} from './volanteRules'
import type { LotteryId } from '../types/lottery'

const ALL_IDS = Object.keys(LOTTERIES) as LotteryId[]

describe('FASE 9 — smoke v2.0 nove modalidades', () => {
  it('são exatamente nove modalidades configuradas', () => {
    expect(ALL_IDS).toHaveLength(9)
    expect(ALL_IDS.sort()).toEqual(
      [
        'diadesorte',
        'duplasena',
        'lotofacil',
        'lotomania',
        'maismilionaria',
        'megasena',
        'quina',
        'supersete',
        'timemania',
      ].sort(),
    )
  })

  it.each(ALL_IDS)('%s: config, preço base, grade e faixas', (id) => {
    const cfg = LOTTERIES[id]
    expect(cfg.id).toBe(id)
    expect(cfg.name.length).toBeGreaterThan(2)
    expect(cfg.min).toBeLessThanOrEqual(cfg.max)
    expect(cfg.pick).toBeGreaterThanOrEqual(cfg.pickMin ?? cfg.pick)
    expect(cfg.pick).toBeLessThanOrEqual(cfg.pickMax ?? cfg.pick)
    expect(BASE_TICKET_PRICE[id]).toBeGreaterThan(0)
    expect(Number.isFinite(ticketUnitPrice(id, cfg.pick))).toBe(true)
    expect(ticketUnitPrice(id, cfg.pick)).toBeGreaterThan(0)
    expect(formatBRL(ticketUnitPrice(id, cfg.pick))).toMatch(/R\$/)
    expect(DRAW_SCHEDULE[id]).toBeTruthy()
    // Lotomania premia também 0 acertos — minPrizeHits oficial é 0
    if (id === 'lotomania') expect(minPrizeHits(id)).toBe(0)
    else expect(minPrizeHits(id)).toBeGreaterThan(0)
    expect(cfg.prizeTiers.length).toBeGreaterThan(0)
  })

  it.each(ALL_IDS.filter((id) => id !== 'supersete'))(
    '%s: volante mínimo fica ready com dezenas suficientes',
    (id) => {
      const cfg = LOTTERIES[id]
      const filters = defaultFilters(id)
      const nums = Array.from({ length: cfg.pick }, (_, i) => cfg.min + i)
      filters.selected = nums
      filters.quantity = cfg.pick
      const summary = volanteCostSummary(id, filters)
      expect(summary.ready).toBe(true)
      expect(summary.unitCost).toBe(ticketUnitPrice(id, cfg.pick))
      expect(summary.label).toMatch(/R\$/)
    },
  )

  it('Super Sete: 7 colunas, máx 3, custo = base × combinações', () => {
    expect(SUPERSETE_COLUMNS).toBe(7)
    expect(SUPERSETE_MAX_PER_COLUMN).toBe(3)
    const picks = Array.from({ length: 7 }, () => [0])
    expect(isSuperSeteReady(picks)).toBe(true)
    expect(superSeteCombinations(picks)).toBe(1)
    expect(superSeteTicketPrice(picks)).toBe(BASE_TICKET_PRICE.supersete)
    const multi = [[0, 1], [0], [0], [0], [0], [0], [0]]
    expect(superSeteCombinations(multi)).toBe(2)
    expect(superSeteTicketPrice(multi)).toBe(BASE_TICKET_PRICE.supersete * 2)
    const filters = defaultFilters('supersete')
    filters.columnPicks = picks
    expect(volanteCostSummary('supersete', filters).ready).toBe(true)
  })

  it('Dupla Sena e +Milionária: premiação oficial coerente', () => {
    // Dupla: faixas a partir da Quadra (4) — 3 não premia
    expect(isOfficialPrize('duplasena', 4)).toBe(true)
    expect(isOfficialPrize('duplasena', 3)).toBe(false)
    expect(isOfficialPrize('maismilionaria', 2, 2)).toBe(true)
    expect(isOfficialPrize('maismilionaria', 2, 0)).toBe(false)
    expect(isOfficialPrize('lotomania', 0)).toBe(true)
    expect(isOfficialPrize('lotomania', 14)).toBe(false)
  })

  it('chaves LocalStorage oficiais preservadas (v2.0)', () => {
    expect(STORAGE_KEYS.games).toBe('loteriaplus-games-v1')
    expect(STORAGE_KEYS.perf).toBe('loteriaplus-perf-v1')
    expect(STORAGE_KEYS.agenda).toBe('loteriaplus-agenda-v1')
    expect(STORAGE_KEYS.bankroll).toBe('loteriaplus-bankroll-v1')
    expect(STORAGE_KEYS.favorites).toBe('loteriaplus-fav-strategy-v1')
    expect(STORAGE_KEYS.auth).toBe('loteriaplus-auth-v1')
    expect(STORAGE_KEYS.onboard).toBe('loteriaplus-onboard-v3')
  })
})
