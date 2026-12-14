import { describe, expect, it } from 'vitest'
import { TEAMS } from '../data/lotteries'
import { combinations } from './math'
import {
  calcOdds,
  calcPrizeOdds,
  cloverHitChance,
  hypergeometricHits,
  maisMilionariaTierChance,
  prizeChanceByHits,
} from './probability'
import { isMaisMilionariaPrize, isOfficialPrize } from './prizeRules'

describe('hypergeometric / baseline', () => {
  it('Mega-Sena sena = 1 / C(60,6)', () => {
    const total = combinations(60, 6)
    expect(total).toBe(50_063_860)
    expect(prizeChanceByHits('megasena', 6, 6)).toBeCloseTo(1 / total, 12)
    expect(calcOdds('megasena', 6, 1).totalCombinations).toBe(total)
  })

  it('Lotofácil 11 pts ~8,8%; alguma premiação ~10,6%', () => {
    const p11 = hypergeometricHits(25, 15, 15, 11)
    expect(p11).toBeGreaterThan(0.08)
    expect(p11).toBeLessThan(0.1)
    const any = calcPrizeOdds('lotofacil', 15, 1).anyPrizeOne
    expect(any).toBeGreaterThan(0.1)
    expect(any).toBeLessThan(0.12)
  })
})

describe('Dupla Sena — dois sorteios', () => {
  it('qualquer premiação = união de 2 sorteios independentes', () => {
    const odds = calcPrizeOdds('duplasena', 6, 1)
    const pExact =
      prizeChanceByHits('duplasena', 6, 6) +
      prizeChanceByHits('duplasena', 6, 5) +
      prizeChanceByHits('duplasena', 6, 4)
    const expected = 1 - (1 - pExact) ** 2
    expect(odds.anyPrizeOne).toBeCloseTo(expected, 10)
    expect(odds.note).toMatch(/2 sorteios/i)
    // Maior que um sorteio só
    expect(odds.anyPrizeOne).toBeGreaterThan(pExact)
    expect(odds.anyPrizeOne).toBeLessThan(2 * pExact)
  })

  it('sena em ao menos 1 sorteio = 1-(1-p)²', () => {
    const pOne = prizeChanceByHits('duplasena', 6, 6)
    const odds = calcPrizeOdds('duplasena', 6, 1)
    expect(odds.jackpotOne).toBeCloseTo(1 - (1 - pOne) ** 2, 12)
  })
})

describe('+Milionária — dezenas × trevos', () => {
  it('jackpot 6+2 = C(50,6)^-1 × C(6,2)^-1 * C(2,2)*C(4,0)', () => {
    const pHits = 1 / combinations(50, 6)
    const pClovers = cloverHitChance(2) // C(2,2)*C(4,0)/C(6,2) = 1/15
    expect(pClovers).toBeCloseTo(1 / 15, 12)
    const expected = maisMilionariaTierChance(6, 6, 2, 2)
    expect(expected).toBeCloseTo(pHits * pClovers, 12)
    const odds = calcPrizeOdds('maismilionaria', 6, 1)
    expect(odds.jackpotOne).toBeCloseTo(expected, 12)
    expect(odds.tiers).toHaveLength(10)
  })

  it('3+0 e 2+0 não premiam; 3+1 e 2+1 premiam', () => {
    expect(isMaisMilionariaPrize(3, 0)).toBe(false)
    expect(isMaisMilionariaPrize(2, 0)).toBe(false)
    expect(isMaisMilionariaPrize(3, 1)).toBe(true)
    expect(isMaisMilionariaPrize(2, 1)).toBe(true)
    expect(isMaisMilionariaPrize(4, 0)).toBe(true)
  })

  it('odds totais incluem trevos (maior que só dezenas 2+)', () => {
    const odds = calcPrizeOdds('maismilionaria', 6, 1)
    expect(odds.anyPrizeOne).toBeGreaterThan(0.05)
    expect(odds.anyPrizeOne).toBeLessThan(0.15)
    const tier21 = odds.tiers.find((t) => t.label.includes('2 + 1'))
    expect(tier21?.chanceOne).toBeGreaterThan(0)
    expect(odds.note).toMatch(/trevos/i)
  })
})

describe('Time / Mês / Super Sete', () => {
  it('Timemania tem 80 times oficiais e P(time)=1/80', () => {
    expect(TEAMS).toHaveLength(80)
    expect(new Set(TEAMS).size).toBe(80)
    const odds = calcPrizeOdds('timemania', 10, 1)
    expect(odds.note).toMatch(/1 em 80/)
    const space = calcOdds('timemania', 10, 1)
    expect(space.ticketSpace).toBe(space.totalCombinations * 80)
  })

  it('Timemania inclui Time do Coração na chance de alguma premiação', () => {
    const odds = calcPrizeOdds('timemania', 10, 1)
    const dezOnly =
      prizeChanceByHits('timemania', 10, 7) +
      prizeChanceByHits('timemania', 10, 6) +
      prizeChanceByHits('timemania', 10, 5) +
      prizeChanceByHits('timemania', 10, 4) +
      prizeChanceByHits('timemania', 10, 3)
    expect(odds.anyPrizeOne).toBeGreaterThan(dezOnly)
    expect(odds.note).toMatch(/Time/i)
  })

  it('Dia de Sorte inclui Mês da Sorte', () => {
    const odds = calcPrizeOdds('diadesorte', 7, 1)
    expect(odds.note).toMatch(/Mês/i)
    expect(odds.anyPrizeOne).toBeGreaterThan(prizeChanceByHits('diadesorte', 7, 4))
  })

  it('Super Sete nota de colunas + 3 acertos oficial', () => {
    const odds = calcPrizeOdds('supersete', 7, 1)
    expect(odds.note).toMatch(/coluna/i)
    expect(isOfficialPrize('supersete', 3)).toBe(true)
    expect(isOfficialPrize('supersete', 2)).toBe(false)
  })
})
