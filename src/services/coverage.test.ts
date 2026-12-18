import { describe, expect, it } from 'vitest'
import { defaultFilters } from '../data/lotteries'
import {
  binom,
  buildCoveringWheel,
  resolveBlockSize,
  wheelCoverageReport,
} from './coverage'

function allSubsets(pool: number[], k: number): number[][] {
  const out: number[][] = []
  const cur: number[] = []
  const rec = (start: number) => {
    if (cur.length === k) {
      out.push([...cur])
      return
    }
    for (let i = start; i < pool.length; i++) {
      cur.push(pool[i])
      rec(i + 1)
      cur.pop()
    }
  }
  rec(0)
  return out
}

function randomDraw(pool: number[], k: number): number[] {
  const copy = [...pool]
  const out: number[] = []
  for (let i = 0; i < k; i++) {
    const j = Math.floor(Math.random() * copy.length)
    out.push(copy[j])
    copy.splice(j, 1)
  }
  return out
}

function bestHits(games: number[][], draw: number[]): number {
  const d = new Set(draw)
  return Math.max(...games.map((g) => g.filter((n) => d.has(n)).length))
}

describe('binom', () => {
  it('calcula combinações básicas', () => {
    expect(binom(6, 2)).toBe(15)
    expect(binom(25, 11)).toBe(4457400)
    expect(binom(3, 5)).toBe(0)
  })
})

describe('resolveBlockSize', () => {
  it('reduz t quando C(N,t) estoura o limite', () => {
    const t = resolveBlockSize(80, 40, 30)
    expect(binom(80, t)).toBeLessThanOrEqual(5_000_000)
    expect(t).toBeLessThan(30)
  })
})

describe('wheelCoverageReport (cobertura exata)', () => {
  it('um único jogo cobre C(k,t)/C(N,t) dos blocos', () => {
    const r = wheelCoverageReport([1, 2, 3, 4, 5, 6], 3, 2, [[1, 2, 3]])
    expect(r.blocks).toBe(15)
    expect(r.covered).toBe(3)
    expect(r.pct).toBeCloseTo(20, 5)
    expect(r.fullGuarantee).toBe(false)
  })

  it('todos os trios de uma base de 6 cobrem todos os pares (garantia completa)', () => {
    const pool = [1, 2, 3, 4, 5, 6]
    const games = allSubsets(pool, 3)
    const r = wheelCoverageReport(pool, 3, 2, games)
    expect(r.pct).toBe(100)
    expect(r.fullGuarantee).toBe(true)
  })

  it('curva de cobertura cresce a cada jogo', () => {
    const r = wheelCoverageReport([1, 2, 3, 4, 5, 6], 3, 2, allSubsets([1, 2, 3, 4, 5, 6], 3))
    for (let i = 1; i < r.curve.length; i++) {
      expect(r.curve[i]).toBeGreaterThanOrEqual(r.curve[i - 1])
    }
  })
})

describe('buildCoveringWheel', () => {
  it('gera jogos únicos, do tamanho certo e dentro da base', () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    const games = buildCoveringWheel({ pool, pick: 6, gamesCount: 10, coverHits: 4 })
    expect(games.length).toBe(10)
    const keys = new Set(games.map((g) => g.join('-')))
    expect(keys.size).toBe(games.length)
    for (const g of games) {
      expect(g.length).toBe(6)
      expect(g.every((n) => pool.includes(n))).toBe(true)
    }
  })

  it('mantém dezenas fixas em todos os jogos', () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    const games = buildCoveringWheel({ pool, pick: 6, gamesCount: 6, coverHits: 3, fixed: [10] })
    expect(games.length).toBeGreaterThan(0)
    for (const g of games) expect(g).toContain(10)
  })

  it('respeita o filtro accept (filtros duros)', () => {
    const pool = Array.from({ length: 15 }, (_, i) => i + 1)
    const accept = (g: number[]) => g.reduce((a, b) => a + b, 0) <= 45
    const games = buildCoveringWheel({
      pool,
      pick: 6,
      gamesCount: 8,
      coverHits: 4,
      avoidPopular: false,
      accept,
    })
    expect(games.length).toBeGreaterThan(0)
    for (const g of games) expect(accept(g)).toBe(true)
  })

  it('cobertura gulosa supera (ou iguala) lote aleatório de mesmo tamanho', () => {
    const pool = Array.from({ length: 15 }, (_, i) => i + 1)
    const greedy = wheelCoverageReport(
      pool,
      6,
      4,
      buildCoveringWheel({ pool, pick: 6, gamesCount: 8, coverHits: 4, avoidPopular: false }),
    )
    let randomSum = 0
    const trials = 5
    for (let t = 0; t < trials; t++) {
      const random: number[][] = []
      for (let g = 0; g < 8; g++) random.push(randomDraw(pool, 6).sort((a, b) => a - b))
      randomSum += wheelCoverageReport(pool, 6, 4, random).covered
    }
    expect(greedy.covered).toBeGreaterThanOrEqual(randomSum / trials)
  })

  it('se cobertura for completa, qualquer sorteio dentro da base acerta ≥ t', () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    const games = buildCoveringWheel({ pool, pick: 5, gamesCount: 20, coverHits: 3, avoidPopular: false })
    const report = wheelCoverageReport(pool, 5, 3, games)
    if (report.fullGuarantee) {
      for (let i = 0; i < 300; i++) {
        expect(bestHits(games, randomDraw(pool, 5))).toBeGreaterThanOrEqual(3)
      }
    }
    expect(report.pct).toBeGreaterThan(0)
  })

  it('mais jogos nunca reduzem a cobertura', () => {
    const pool = Array.from({ length: 18 }, (_, i) => i + 1)
    const small = wheelCoverageReport(
      pool,
      6,
      4,
      buildCoveringWheel({ pool, pick: 6, gamesCount: 5, coverHits: 4 }),
    )
    const big = wheelCoverageReport(
      pool,
      6,
      4,
      buildCoveringWheel({ pool, pick: 6, gamesCount: 15, coverHits: 4 }),
    )
    expect(big.pct).toBeGreaterThanOrEqual(small.pct)
  })
})

describe('diversidade de extras no lote (gerador)', () => {
  it('Timemania: jogos do mesmo lote variam o time do coração', async () => {
    const { generateGames } = await import('./generator')
    const filters = { ...defaultFilters('timemania'), gamesCount: 5, coverage: true }
    const games = generateGames('timemania', filters, [], undefined, [])
    const teams = new Set(games.map((g) => g.extra?.team))
    expect(games.length).toBe(5)
    expect(teams.size).toBe(5)
  })
})
