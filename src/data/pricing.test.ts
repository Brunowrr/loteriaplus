import { describe, expect, it } from 'vitest'
import type { LotteryId } from '../types/lottery'
import { LOTTERIES } from './lotteries'
import { BASE_TICKET_PRICE, batchCost, ticketUnitPrice } from './pricing'
import { combinations } from '../services/math'

/** Valores simples oficiais documentados (Caixa 2025) — regressão. */
const SIMPLE_EXPECTED: Record<LotteryId, number> = {
  megasena: 6,
  lotofacil: 3.5,
  quina: 3,
  lotomania: 3,
  timemania: 3.5,
  diadesorte: 2.5,
  duplasena: 3,
  supersete: 3,
  maismilionaria: 6,
}

describe('pricing — nove modalidades', () => {
  it('BASE_TICKET_PRICE cobre as 9 modalidades com valores positivos', () => {
    const ids = Object.keys(LOTTERIES) as LotteryId[]
    expect(ids).toHaveLength(9)
    for (const id of ids) {
      expect(BASE_TICKET_PRICE[id]).toBe(SIMPLE_EXPECTED[id])
      expect(BASE_TICKET_PRICE[id]).toBeGreaterThan(0)
    }
  })

  it('aposta simples = preço base em todas', () => {
    for (const id of Object.keys(LOTTERIES) as LotteryId[]) {
      const cfg = LOTTERIES[id]
      expect(ticketUnitPrice(id, cfg.pick)).toBe(SIMPLE_EXPECTED[id])
    }
  })

  it('Mega 7 dezenas = C(7,6)×6 = 42', () => {
    expect(ticketUnitPrice('megasena', 7)).toBe(combinations(7, 6) * 6)
    expect(ticketUnitPrice('megasena', 7)).toBe(42)
  })

  it('Lotofácil 16 = C(16,15)×3,5 = 56', () => {
    expect(ticketUnitPrice('lotofacil', 16)).toBe(56)
  })

  it('Quina 6 = C(6,5)×3 = 18', () => {
    expect(ticketUnitPrice('quina', 6)).toBe(18)
  })

  it('Lotomania / Timemania / Super Sete não escalam com pick', () => {
    expect(ticketUnitPrice('lotomania', 50)).toBe(3)
    expect(ticketUnitPrice('timemania', 10)).toBe(3.5)
    expect(ticketUnitPrice('supersete', 7)).toBe(3)
  })

  it('+Milionária múltipla só por dezenas (trevos não entram no preço)', () => {
    expect(ticketUnitPrice('maismilionaria', 6)).toBe(6)
    expect(ticketUnitPrice('maismilionaria', 7)).toBe(combinations(7, 6) * 6)
  })

  it('clamp de pick inválido / NaN não gera custo negativo', () => {
    expect(ticketUnitPrice('megasena', Number.NaN)).toBe(6)
    expect(ticketUnitPrice('megasena', -10)).toBe(6)
    expect(ticketUnitPrice('megasena', 999)).toBe(
      combinations(LOTTERIES.megasena.pickMax!, LOTTERIES.megasena.pick) * 6,
    )
    expect(batchCost('megasena', 6, -3)).toBe(0)
    expect(batchCost('megasena', 6, Number.NaN)).toBe(0)
    expect(batchCost('megasena', 6, 2)).toBe(12)
  })

  it('Dupla 8 dezenas = C(8,6)×3', () => {
    expect(ticketUnitPrice('duplasena', 8)).toBe(combinations(8, 6) * 3)
  })
})
