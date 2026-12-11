import { LOTTERIES } from '../data/lotteries'
import type { LotteryId } from '../types/lottery'
import { shuffle } from './math'
import { popularityScore } from './popularity'

export function jaccardOverlap(a: number[], b: number[]): number {
  const A = new Set(a)
  const B = new Set(b)
  let inter = 0
  for (const n of A) if (B.has(n)) inter++
  const union = A.size + B.size - inter
  return union === 0 ? 0 : inter / union
}

export function avgOverlapWith(candidate: number[], batch: number[][]): number {
  if (!batch.length) return 0
  return batch.reduce((s, g) => s + jaccardOverlap(candidate, g), 0) / batch.length
}

/** Conta quantos subconjuntos de tamanho t o jogo cobre (amostra se enorme). */
function coverKey(nums: number[], t: number): string[] {
  const sorted = [...nums].sort((a, b) => a - b)
  if (t >= sorted.length) return [sorted.join('-')]
  const keys: string[] = []
  // Amostra sistemática: janelas + combinações esparsas (barato)
  for (let i = 0; i <= sorted.length - t; i++) {
    keys.push(sorted.slice(i, i + t).join('-'))
  }
  if (sorted.length >= t + 2) {
    for (let i = 0; i < sorted.length; i += Math.max(1, Math.floor(sorted.length / 4))) {
      const pick = sorted.filter((_, idx) => idx !== i).slice(0, t)
      if (pick.length === t) keys.push(pick.sort((a, b) => a - b).join('-'))
    }
  }
  return [...new Set(keys)]
}

export type WheelOptions = {
  pool: number[]
  pick: number
  gamesCount: number
  /** Mira cobertura da faixa mínima (ex.: 11 na Lotofácil) */
  coverHits?: number
  avoidPopular?: boolean
  fixed?: number[]
}

/**
 * Roda gulosa: monta N jogos do pool maximizando cobertura de blocos
 * e minimizando overlap entre cartelas.
 */
export function buildCoveringWheel(opts: WheelOptions): number[][] {
  const {
    pool: rawPool,
    pick,
    gamesCount,
    coverHits,
    avoidPopular = true,
    fixed = [],
  } = opts

  const fixedUnique = [...new Set(fixed)]
  const pool = [...new Set([...rawPool, ...fixedUnique])].sort((a, b) => a - b)
  if (pool.length < pick) return []

  const t = Math.min(coverHits ?? Math.max(2, Math.floor(pick * 0.55)), pick)
  const covered = new Set<string>()
  const batch: number[][] = []
  const need = Math.max(1, Math.min(20, gamesCount))
  const fixedPart = fixedUnique.filter((n) => pool.includes(n)).slice(0, pick)

  for (let g = 0; g < need; g++) {
    let best: number[] | null = null
    let bestScore = -Infinity
    const attempts = Math.min(800, 80 + pool.length * 8)

    for (let a = 0; a < attempts; a++) {
      const chosen = [...fixedPart]
      const rest = shuffle(pool.filter((n) => !chosen.includes(n)))
      chosen.push(...rest.slice(0, pick - chosen.length))
      if (chosen.length < pick) continue
      const game = [...new Set(chosen)].sort((a, b) => a - b)
      if (game.length !== pick) continue

      const keys = coverKey(game, t)
      let novel = 0
      for (const k of keys) if (!covered.has(k)) novel++

      const overlap = avgOverlapWith(game, batch)
      const pop = avoidPopular ? popularityScore(game) : 0
      const score = novel * 3 - overlap * 12 - pop * 0.8

      if (score > bestScore) {
        bestScore = score
        best = game
      }
    }

    if (!best) {
      const fallback = shuffle(pool).slice(0, pick).sort((a, b) => a - b)
      best = fallback
    }

    for (const k of coverKey(best, t)) covered.add(k)
    batch.push(best)
  }

  return batch
}

/** Sugere tamanho de pool para wheel a partir da cartela. */
export function suggestedWheelPoolSize(lotteryId: LotteryId, pick: number): number {
  const cfg = LOTTERIES[lotteryId]
  const span = cfg.max - cfg.min + 1
  if (lotteryId === 'lotofacil') return Math.min(25, Math.max(pick + 3, 18))
  if (lotteryId === 'megasena' || lotteryId === 'duplasena' || lotteryId === 'maismilionaria') {
    return Math.min(span, pick + 6)
  }
  if (lotteryId === 'quina' || lotteryId === 'timemania') return Math.min(span, pick + 10)
  if (lotteryId === 'diadesorte') return Math.min(span, pick + 5)
  return Math.min(span, Math.max(pick + 4, Math.round(pick * 1.4)))
}
