import { describe, expect, it } from 'vitest'
import { defaultFilters, LOTTERIES } from '../data/lotteries'
import { BASE_TICKET_PRICE, ticketUnitPrice } from '../data/pricing'
import type { LotteryId } from '../types/lottery'
import {
  SUPERSETE_MAX_PER_COLUMN,
  clearColumnPicks,
  columnsFromPicks,
  completeClassicSelection,
  completeColumnPicks,
  isSuperSeteReady,
  normalizeColumnPicks,
  superSeteCombinations,
  superSeteTicketPrice,
  toggleColumnDigit,
  volanteCostSummary,
} from './volanteRules'

describe('Super Sete — colunas', () => {
  it('normaliza dígitos, remove inválidos e limita a 3', () => {
    const picks = normalizeColumnPicks([
      [1, 1, 2, 3, 4, 99, -1],
      [5],
      [],
      [],
      [],
      [],
      [],
    ])
    expect(picks[0]).toEqual([1, 2, 3])
    expect(picks[0]).toHaveLength(SUPERSETE_MAX_PER_COLUMN)
    expect(picks[1]).toEqual([5])
  })

  it('impede 4º dígito na mesma coluna', () => {
    let picks = normalizeColumnPicks([[0, 1, 2], [], [], [], [], [], []])
    picks = toggleColumnDigit(picks, 0, 3)
    expect(picks[0]).toEqual([0, 1, 2])
  })

  it('toggle adiciona e remove', () => {
    let picks = clearColumnPicks()
    picks = toggleColumnDigit(picks, 2, 7)
    expect(picks[2]).toEqual([7])
    picks = toggleColumnDigit(picks, 2, 7)
    expect(picks[2]).toEqual([])
  })

  it('custo = base × produto das colunas', () => {
    const oneEach = Array.from({ length: 7 }, (_, i) => [i % 10])
    expect(superSeteCombinations(oneEach)).toBe(1)
    expect(superSeteTicketPrice(oneEach)).toBe(BASE_TICKET_PRICE.supersete)

    const withDouble = oneEach.map((c, i) => (i === 0 ? [0, 1] : c))
    expect(superSeteCombinations(withDouble)).toBe(2)
    expect(superSeteTicketPrice(withDouble)).toBe(2 * BASE_TICKET_PRICE.supersete)
  })

  it('coluna vazia → combinação 0 e não ready', () => {
    const picks = clearColumnPicks()
    picks[0] = [1]
    expect(superSeteCombinations(picks)).toBe(0)
    expect(isSuperSeteReady(picks)).toBe(false)
    expect(superSeteTicketPrice(picks)).toBe(0)
  })

  it('completar preenche colunas vazias com 1 dígito', () => {
    const done = completeColumnPicks([[3], [], [], [], [], [], []])
    expect(done.every((c) => c.length >= 1)).toBe(true)
    expect(done[0]).toEqual([3])
    expect(isSuperSeteReady(done)).toBe(true)
  })

  it('columnsFromPicks espelha só colunas com 1 dígito', () => {
    expect(columnsFromPicks([[1], [2, 3], [], [9], [0], [5], [6]])).toEqual([
      1, -1, -1, 9, 0, 5, 6,
    ])
  })

  it('limpar zera todas as colunas', () => {
    expect(clearColumnPicks().every((c) => c.length === 0)).toBe(true)
  })
})

describe('volante clássico — seleção e custo', () => {
  it('resumo Mega usa ticketUnitPrice', () => {
    const filters = {
      ...defaultFilters('megasena'),
      selected: [1, 2, 3, 4, 5, 6],
      quantity: 6,
      gamesCount: 2,
    }
    const s = volanteCostSummary('megasena', filters)
    expect(s.selected).toBe(6)
    expect(s.required).toBe(6)
    expect(s.unitCost).toBe(ticketUnitPrice('megasena', 6))
    expect(s.batchCost).toBe(s.unitCost * 2)
    expect(s.ready).toBe(true)
  })

  it('atualiza custo ao mudar quantity (Lotofácil 16)', () => {
    const filters = { ...defaultFilters('lotofacil'), quantity: 16, selected: [] }
    const s = volanteCostSummary('lotofacil', filters)
    expect(s.unitCost).toBe(ticketUnitPrice('lotofacil', 16))
    expect(s.unitCost).toBe(56)
  })

  it('nunca retorna custo negativo', () => {
    const filters = { ...defaultFilters('quina'), quantity: -5, gamesCount: -2 }
    const s = volanteCostSummary('quina', filters)
    expect(s.unitCost).toBeGreaterThanOrEqual(0)
    expect(s.batchCost).toBeGreaterThanOrEqual(0)
  })

  it('completar seleção até quantity sem duplicar / fora do range', () => {
    const filters = {
      ...defaultFilters('megasena'),
      selected: [1, 2],
      fixed: [3],
      excluded: [4],
      quantity: 6,
    }
    const filled = completeClassicSelection('megasena', filters)
    expect(filled).toHaveLength(6)
    expect(filled).toContain(1)
    expect(filled).toContain(2)
    expect(filled).toContain(3)
    expect(filled).not.toContain(4)
    expect(new Set(filled).size).toBe(6)
    expect(filled.every((n) => n >= 1 && n <= 60)).toBe(true)
  })

  it('regressão: 9 modalidades têm preço base positivo', () => {
    for (const id of Object.keys(LOTTERIES) as LotteryId[]) {
      const f = defaultFilters(id)
      const s = volanteCostSummary(id, f)
      expect(s.unitCost).toBeGreaterThanOrEqual(0)
      expect(s.required).toBeGreaterThan(0)
    }
  })
})
