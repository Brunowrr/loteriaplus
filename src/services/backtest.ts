import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, FrequencyStat, GameFilters, GeneratedGame, LotteryId } from '../types/lottery'
import { calcFrequencies } from './api'
import { generateGames } from './generator'

export type BacktestHit = {
  concurso: number
  data: string
  bestHits: number
  prized: boolean
  prizeLabel?: string
}

export type BacktestResult = {
  lotteryId: LotteryId
  contests: number
  prizedContests: number
  rate: number
  avgBestHits: number
  minHitsNeeded: number
  minLabel: string
  hits: BacktestHit[]
  summary: string
  mode: 'in-sample' | 'walk-forward'
}

function hitsAgainst(draw: number[], game: number[]): number {
  const set = new Set(draw)
  return game.filter((n) => set.has(n)).length
}

function prizeForHits(lotteryId: LotteryId, hits: number): string | undefined {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    const tier = cfg.prizeTiers.find((t) => t.hits === hits)
    return tier?.label
  }
  const tier = [...cfg.prizeTiers].sort((a, b) => b.hits - a.hits).find((t) => hits >= t.hits)
  return tier?.label
}

function isPrized(lotteryId: LotteryId, hits: number): boolean {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    return cfg.prizeTiers.some((t) => t.hits === hits)
  }
  const minHits = Math.min(...cfg.prizeTiers.map((t) => t.hits))
  return hits >= minHits
}

function scoreBatch(
  lotteryId: LotteryId,
  games: { numbers: number[] }[],
  contest: ContestResult,
): BacktestHit {
  const draw = contest.dezenas ?? []
  let bestHits = 0
  for (const g of games) {
    const h =
      lotteryId === 'supersete'
        ? g.numbers.reduce((acc, n, i) => acc + (draw[i] === n ? 1 : 0), 0)
        : lotteryId === 'duplasena'
          ? Math.max(
              hitsAgainst(contest.dezenas, g.numbers),
              contest.dezenas2 ? hitsAgainst(contest.dezenas2, g.numbers) : 0,
            )
          : hitsAgainst(draw, g.numbers)
    if (h > bestHits) bestHits = h
  }
  const prized = isPrized(lotteryId, bestHits)
  return {
    concurso: contest.concurso,
    data: contest.data,
    bestHits,
    prized,
    prizeLabel: prizeForHits(lotteryId, bestHits),
  }
}

/**
 * Simula o lote já gerado nos concursos (in-sample — pode ser otimista).
 */
export function backtestGames(
  lotteryId: LotteryId,
  games: GeneratedGame[],
  history: ContestResult[],
): BacktestResult | null {
  const active = games.filter((g) => g.lotteryId === lotteryId)
  if (!active.length || !history.length) return null

  const cfg = LOTTERIES[lotteryId]
  const minHitsNeeded =
    lotteryId === 'lotomania' ? 0 : Math.min(...cfg.prizeTiers.map((t) => t.hits))
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'

  const hits = history
    .filter((c) => c.dezenas?.length)
    .map((c) => scoreBatch(lotteryId, active, c))

  const prizedContests = hits.filter((h) => h.prized).length
  const contests = hits.length
  const rate = contests ? prizedContests / contests : 0
  const avgBestHits = contests ? hits.reduce((a, h) => a + h.bestHits, 0) / contests : 0

  return {
    lotteryId,
    contests,
    prizedContests,
    rate,
    avgBestHits,
    minHitsNeeded,
    minLabel,
    hits: hits.sort((a, b) => b.concurso - a.concurso),
    mode: 'in-sample',
    summary: `In-sample · ${prizedContests}/${contests} (${(rate * 100).toFixed(1)}%) · média ${avgBestHits.toFixed(1)} acertos — usa o mesmo histórico da montagem`,
  }
}

/**
 * Walk-forward: em cada concurso T, gera o lote só com concursos anteriores a T e testa em T.
 * Mais honesto que o backtest in-sample.
 */
export function walkForwardBacktest(
  lotteryId: LotteryId,
  filters: GameFilters,
  history: ContestResult[],
  options?: { minTrain?: number; maxTests?: number },
): BacktestResult | null {
  const cfg = LOTTERIES[lotteryId]
  const sorted = [...history].sort((a, b) => a.concurso - b.concurso)
  const minTrain = options?.minTrain ?? 12
  const maxTests = options?.maxTests ?? 20

  if (sorted.length < minTrain + 3) return null

  const testSlice = sorted.slice(minTrain).slice(-maxTests)
  const hits: BacktestHit[] = []
  const gamesCount = Math.max(1, Math.min(10, filters.gamesCount))

  for (const test of testSlice) {
    const train = sorted.filter((c) => c.concurso < test.concurso)
    if (train.length < minTrain) continue

    const freqs: FrequencyStat[] = calcFrequencies(train, cfg.min, cfg.max)
    const working: GameFilters = {
      ...filters,
      gamesCount,
      selected: [],
      // evita depender do pool manual no walk-forward
    }

    try {
      const generated = generateGames(lotteryId, working, freqs, undefined, train)
      hits.push(scoreBatch(lotteryId, generated, test))
    } catch {
      /* filtros impossíveis neste pedaço — pula */
    }
  }

  if (!hits.length) return null

  const prizedContests = hits.filter((h) => h.prized).length
  const contests = hits.length
  const rate = prizedContests / contests
  const avgBestHits = hits.reduce((a, h) => a + h.bestHits, 0) / contests
  const minHitsNeeded =
    lotteryId === 'lotomania' ? 0 : Math.min(...cfg.prizeTiers.map((t) => t.hits))
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'

  return {
    lotteryId,
    contests,
    prizedContests,
    rate,
    avgBestHits,
    minHitsNeeded,
    minLabel,
    hits: [...hits].sort((a, b) => b.concurso - a.concurso),
    mode: 'walk-forward',
    summary: `Walk-forward · ${prizedContests}/${contests} (${(rate * 100).toFixed(1)}%) · média ${avgBestHits.toFixed(1)} acertos — gerou com passado e testou no concurso seguinte`,
  }
}
