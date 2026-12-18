import { describe, expect, it } from 'vitest'
import { defaultFilters } from '../data/lotteries'
import type { ContestResult } from '../types/lottery'
import { calcFrequencies } from './api'
import { buildDelayMap, buildDrawRadar, calcSuperSeteColumnStats } from './drawStats'
import { generateGames } from './generator'
import { buildLotteryRecommend } from './recommend'
import { calcSumRangeFromHistory } from './sumHistory'

function contest(
  concurso: number,
  dezenas: number[],
  extra: Partial<ContestResult> = {},
): ContestResult {
  return {
    concurso,
    data: '01/01/2026',
    dezenas,
    acumulado: false,
    valorEstimadoProximoConcurso: 0,
    valorArrecadado: 0,
    listaRateioPremio: [],
    ...extra,
  }
}

describe('Auditoria Bug 1: Dupla Sena inclui 2º sorteio sem distorcer soma', () => {
  const duplaHistory: ContestResult[] = [
    contest(103, [2, 4, 6, 8, 10, 12], { dezenas2: [31, 33, 35, 37, 39, 41] }),
    contest(102, [1, 3, 5, 7, 9, 11], { dezenas2: [30, 32, 34, 36, 38, 40] }),
    contest(101, [14, 16, 18, 20, 22, 24], { dezenas2: [25, 27, 29, 43, 45, 47] }),
  ]

  it('calcFrequencies contabiliza 1º e 2º sorteio como sorteios independentes', () => {
    const freqs = calcFrequencies(duplaHistory, 1, 50)
    const map = new Map(freqs.map((f) => [f.number, f]))
    // 31 só saiu no 2º sorteio do concurso 103 → count 1, percent 1/6 = 16.67%
    expect(map.get(31)?.count).toBe(1)
    expect(map.get(31)?.percent).toBeCloseTo((1 / 6) * 100, 3)
    expect(map.get(2)?.count).toBe(1)
    expect(map.get(50)?.count).toBe(0)
  })

  it('buildDrawRadar soma paridade e décadas de ambos os sorteios', () => {
    const freqs = calcFrequencies(duplaHistory, 1, 50)
    const radar = buildDrawRadar('duplasena', duplaHistory, freqs)
    // 3 concursos × 2 sorteios × 6 dezenas = 36 dezenas no total
    expect(radar.evenOdd.even + radar.evenOdd.odd).toBe(36)
    expect(radar.evenOdd.even).toBe(18)
    expect(radar.evenOdd.odd).toBe(18)
    // 31 saiu no último concurso (2º sorteio) → atraso 0
    const d31 = radar.delays.find((d) => d.number === 31)
    expect(d31?.delay).toBe(0)
  })

  it('calcSumRangeFromHistory trata cada sorteio da Dupla Sena como 6 dezenas', () => {
    const range = calcSumRangeFromHistory('duplasena', duplaHistory, 6)
    expect(range).not.toBeNull()
    expect(range!.samples).toBe(6)
    expect(range!.drawSize).toBe(6)
    // Somas individuais: 42, 216, 36, 210, 114, 216 → média = 139
    expect(range!.avg).toBe(139)
  })

  it('buildLotteryRecommend não soma 12 dezenas na Dupla Sena', () => {
    const freqs = calcFrequencies(duplaHistory, 1, 50)
    const rec = buildLotteryRecommend('duplasena', duplaHistory, freqs, 6)
    // Antes do fix, avgSum dava 278 (soma de 12 dezenas). Agora deve ser 139 (média de 6).
    expect(rec.avgSum).toBeCloseTo(139, 1)
    expect(rec.avgSum).toBeLessThan(200)
  })
})

describe('Auditoria Bug 2: atraso real em priorizar_atrasadas', () => {
  it('buildDelayMap calcula atraso real (0 = último concurso)', () => {
    const hist: ContestResult[] = [
      contest(20, [1, 2, 3, 4, 5, 6]),
      contest(19, [7, 8, 9, 10, 11, 12]),
      contest(18, [13, 14, 15, 16, 17, 18]),
    ]
    const delays = buildDelayMap('megasena', hist, 1, 60)
    expect(delays.get(1)).toBe(0)
    expect(delays.get(7)).toBe(1)
    expect(delays.get(13)).toBe(2)
    expect(delays.get(60)).toBe(3)
  })

  it('priorizar_atrasadas favorece dezenas com atraso real alto (mesmo com mesma frequência)', () => {
    // 1..6 saíram nos 5 concursos mais recentes (atraso 0, freq 5)
    // 55..60 saíram nos 5 concursos mais antigos (atraso 15, freq 5 — mesma frequência!)
    const hist: ContestResult[] = []
    for (let c = 1; c <= 20; c++) {
      if (c >= 16) hist.push(contest(c, [1, 2, 3, 4, 5, 6]))
      else if (c <= 5) hist.push(contest(c, [55, 56, 57, 58, 59, 60]))
      else hist.push(contest(c, [20, 21, 22, 23, 24, 25]))
    }
    const freqs = calcFrequencies(hist, 1, 60)
    const filters = {
      ...defaultFilters('megasena'),
      gamesCount: 15,
      hotBias: 0,
      coverage: false,
      avoidPopular: false,
      evenOdd: 'any' as const,
      sumMin: 21,
      sumMax: 345,
      maxConsecutive: 6,
      strategies: ['priorizar_atrasadas' as const],
    }

    let delayedHits = 0
    let recentHits = 0
    for (let run = 0; run < 4; run++) {
      const games = generateGames('megasena', filters, freqs, undefined, hist)
      for (const g of games) {
        for (const n of g.numbers) {
          if (n >= 55 && n <= 60) delayedHits++
          if (n >= 1 && n <= 6) recentHits++
        }
      }
    }
    expect(delayedHits).toBeGreaterThan(recentHits)
  })
})

describe('Auditoria Bug 3: Super Sete com estatística por coluna', () => {
  const ssHistory: ContestResult[] = Array.from({ length: 20 }, (_, i) =>
    // Cada coluna tem um dígito dominante distinto: col 0→1, col 1→2, ..., col 6→7
    contest(100 + i, [1, 2, 3, 4, 5, 6, 7]),
  )

  it('calcSuperSeteColumnStats separa frequência e atraso por coluna 0..6', () => {
    const stats = calcSuperSeteColumnStats(ssHistory)
    expect(stats).toHaveLength(7)
    expect(stats[0].counts.get(1)).toBe(20)
    expect(stats[0].counts.get(2)).toBe(0)
    expect(stats[0].delays.get(1)).toBe(0)
    expect(stats[0].delays.get(2)).toBe(20)
    expect(stats[6].counts.get(7)).toBe(20)
    expect(stats[6].counts.get(1)).toBe(0)
  })

  it('generateGames no Super Sete segue a frequência da própria coluna', () => {
    const freqs = calcFrequencies(ssHistory, 0, 9)
    const filters = {
      ...defaultFilters('supersete'),
      gamesCount: 20,
      hotBias: 1,
      coverage: false,
    }
    const games = generateGames('supersete', filters, freqs, undefined, ssHistory)
    // Na coluna 0, dígito 1 domina; na coluna 6, dígito 7 domina
    const col0Digit1 = games.filter((g) => g.numbers[0] === 1).length
    const col0Digit7 = games.filter((g) => g.numbers[0] === 7).length
    const col6Digit7 = games.filter((g) => g.numbers[6] === 7).length
    const col6Digit1 = games.filter((g) => g.numbers[6] === 1).length

    expect(col0Digit1).toBeGreaterThan(col0Digit7)
    expect(col6Digit7).toBeGreaterThan(col6Digit1)
  })
})
