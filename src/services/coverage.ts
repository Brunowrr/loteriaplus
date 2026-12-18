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

/** Limite de blocos C(N,t) para contagem exata (memória/CPU). Acima disso o t é reduzido. */
const MAX_BLOCKS = 5_000_000

const BINOM_MAX = 80
const BINOM: number[][] = (() => {
  const table: number[][] = []
  for (let n = 0; n <= BINOM_MAX; n++) {
    table[n] = []
    for (let k = 0; k <= n; k++) {
      table[n][k] = k === 0 || k === n ? 1 : table[n - 1][k - 1] + table[n - 1][k]
    }
  }
  return table
})()

/** Coeficiente binomial C(n,k) para n ≤ 80. */
export function binom(n: number, k: number): number {
  if (n < 0 || k < 0 || k > n || n > BINOM_MAX) return 0
  return BINOM[n][k]
}

/** Rank colex (0..C(N,t)-1) de um subconjunto de índices ordenados. */
function rankOf(idx: number[]): number {
  let r = 0
  for (let j = 0; j < idx.length; j++) r += binom(idx[j], j + 1)
  return r
}

/** Ranks de todos os t-subconjuntos de um jogo (índices ordenados). */
function gameBlockRanks(gameIdx: number[], t: number): number[] {
  const out: number[] = []
  const k = gameIdx.length
  const cur: number[] = new Array(t)
  const rec = (start: number, depth: number) => {
    if (depth === t) {
      out.push(rankOf(cur))
      return
    }
    for (let i = start; i <= k - (t - depth); i++) {
      cur[depth] = gameIdx[i]
      rec(i + 1, depth + 1)
    }
  }
  rec(0, 0)
  return out
}

/** Tamanho efetivo do bloco garantido: respeita o alvo, o pick e o limite de blocos. */
export function resolveBlockSize(poolSize: number, pick: number, coverHits?: number): number {
  let t = Math.min(coverHits ?? Math.max(2, Math.floor(pick * 0.55)), pick)
  t = Math.max(1, t)
  while (t > 1 && binom(poolSize, t) > MAX_BLOCKS) t--
  return t
}

export type WheelOptions = {
  pool: number[]
  pick: number
  gamesCount: number
  /** Alvo de acertos garantidos (ex.: 4 na Mega-Sena quadra, 11 na Lotofácil). */
  coverHits?: number
  avoidPopular?: boolean
  fixed?: number[]
  /** Jogo só entra no lote se passar aqui (filtros duros do gerador). */
  accept?: (game: number[]) => boolean
}

export type WheelCoverage = {
  /** Acertos garantidos (tamanho do bloco) efetivamente usado */
  t: number
  /** Blocos de t dezenas na base: C(N,t) */
  blocks: number
  covered: number
  pct: number
  /** Se 100%: qualquer sorteio inteiro dentro da base garante ≥ t acertos num jogo do lote */
  fullGuarantee: boolean
  games: number
  /** Maior interseção entre dois jogos do lote */
  maxShared: number
  /** Interseção média entre pares de jogos */
  avgShared: number
  /** Pares de jogos quase idênticos (interseção ≥ pick−1) */
  nearDupPairs: number
  /** % de blocos cobertos após cada jogo (curva de cobertura) */
  curve: number[]
}

/**
 * Cobertura exata: quantos t-subconjuntos da base aparecem em pelo menos um jogo.
 * Se 100%, um sorteio composto só por dezenas da base sempre tem um jogo com ≥ t acertos.
 */
export function wheelCoverageReport(
  pool: number[],
  pick: number,
  coverHits: number | undefined,
  games: number[][],
): WheelCoverage {
  const sortedPool = [...new Set(pool)].sort((a, b) => a - b)
  const N = sortedPool.length
  const t = resolveBlockSize(N, pick, coverHits)
  const blocks = binom(N, t)
  const idxOf = new Map(sortedPool.map((n, i) => [n, i]))
  const covered = new Uint8Array(Math.max(1, blocks))
  let coveredCount = 0
  const curve: number[] = []

  for (const g of games) {
    const idx = [...g].map((n) => idxOf.get(n) ?? -1).filter((i) => i >= 0).sort((a, b) => a - b)
    if (idx.length >= t) {
      for (const r of gameBlockRanks(idx, t)) {
        if (!covered[r]) {
          covered[r] = 1
          coveredCount++
        }
      }
    }
    curve.push(blocks ? (coveredCount / blocks) * 100 : 0)
  }

  let maxShared = 0
  let sharedSum = 0
  let pairs = 0
  let nearDupPairs = 0
  for (let i = 0; i < games.length; i++) {
    const a = new Set(games[i])
    for (let j = i + 1; j < games.length; j++) {
      let inter = 0
      for (const n of games[j]) if (a.has(n)) inter++
      maxShared = Math.max(maxShared, inter)
      sharedSum += inter
      pairs++
      if (inter >= pick - 1) nearDupPairs++
    }
  }

  const pct = blocks ? (coveredCount / blocks) * 100 : 0
  return {
    t,
    blocks,
    covered: coveredCount,
    pct,
    fullGuarantee: blocks > 0 && coveredCount === blocks,
    games: games.length,
    maxShared,
    avgShared: pairs ? sharedSum / pairs : 0,
    nearDupPairs,
    curve,
  }
}

const NEAR_DUP_PENALTY = 3

/**
 * Fechamento guloso: escolhe jogos que cobrem o máximo de blocos ainda descobertos,
 * com busca local (troca de dezenas) e penalização de quase-duplicatas e popularidade.
 * Dezenas fixas entram em todos os jogos; o lote pode sair menor que `gamesCount`
 * se o filtro `accept` não deixar jogos suficientes.
 */
export function buildCoveringWheel(opts: WheelOptions): number[][] {
  const {
    pool: rawPool,
    pick,
    gamesCount,
    coverHits,
    avoidPopular = true,
    fixed = [],
    accept,
  } = opts

  const fixedUnique = [...new Set(fixed)]
  const pool = [...new Set([...rawPool, ...fixedUnique])].sort((a, b) => a - b)
  if (pool.length < pick || pick < 1) return []

  const fixedPart = fixedUnique.filter((n) => pool.includes(n)).slice(0, pick).sort((a, b) => a - b)
  const freeNeeded = pick - fixedPart.length
  const need = Math.max(1, Math.min(20, gamesCount))

  if (freeNeeded === 0) {
    return accept && !accept(fixedPart) ? [] : [fixedPart]
  }

  const N = pool.length
  const t = resolveBlockSize(N, pick, coverHits)
  const blocks = binom(N, t)
  const covered = new Uint8Array(Math.max(1, blocks))
  const idxOf = new Map(pool.map((n, i) => [n, i]))
  const fixedIdx = fixedPart.map((n) => idxOf.get(n)!)
  const freeIdx = pool.map((_, i) => i).filter((i) => !fixedIdx.includes(i))

  const batch: number[][] = [] // índices ordenados
  const toNums = (idx: number[]) => idx.map((i) => pool[i])

  const scoreOf = (idx: number[]): number => {
    const ranks = gameBlockRanks(idx, t)
    let novel = 0
    for (const r of ranks) if (!covered[r]) novel++
    const nums = toNums(idx)
    const ratio = ranks.length ? novel / ranks.length : 0
    let score = ratio * 10
    if (avoidPopular) score -= popularityScore(nums) * 0.8
    for (const prev of batch) {
      let inter = 0
      for (const i of idx) if (prev.includes(i)) inter++
      if (inter >= pick - 1) score -= NEAR_DUP_PENALTY
    }
    return score
  }

  const randomGame = (): number[] => {
    const picked = shuffle(freeIdx).slice(0, freeNeeded)
    return [...fixedIdx, ...picked].sort((a, b) => a - b)
  }
  const passes = (idx: number[]) => !accept || accept(toNums(idx))

  for (let g = 0; g < need; g++) {
    let best: number[] | null = null
    let bestScore = -Infinity
    const samples = Math.min(120, 40 + N * 3)
    let accepted = 0
    for (let a = 0; a < samples * 5 && accepted < samples; a++) {
      const cand = randomGame()
      if (!passes(cand)) continue
      accepted++
      const s = scoreOf(cand)
      if (s > bestScore) {
        bestScore = s
        best = cand
      }
    }
    if (!best) break
    let current: number[] = best

    // Busca local: troca uma dezena livre por uma não usada no jogo
    for (let pass = 0; pass < 2; pass++) {
      let improved = false
      const members: number[] = current.filter((i) => !fixedIdx.includes(i))
      const outside: number[] = freeIdx.filter((i) => !current.includes(i))
      for (const out of members) {
        for (const inn of outside) {
          const cand: number[] = current
            .filter((i) => i !== out)
            .concat(inn)
            .sort((x, y) => x - y)
          if (!passes(cand)) continue
          const s = scoreOf(cand)
          if (s > bestScore + 1e-9) {
            bestScore = s
            current = cand
            improved = true
            break
          }
        }
        if (improved) break
      }
      if (!improved) break
    }

    for (const r of gameBlockRanks(current, t)) covered[r] = 1
    batch.push(current)
  }

  return batch.map(toNums)
}

/** Sugere tamanho de pool para wheel a partir da cartela. */
export function suggestedWheelPoolSize(lotteryId: LotteryId, pick: number): number {
  const cfg = LOTTERIES[lotteryId]
  const span = cfg.max - cfg.min + 1
  if (lotteryId === 'lotofacil') return Math.min(25, Math.max(pick + 3, 18))
  if (lotteryId === 'megasena' || lotteryId === 'duplasena' || lotteryId === 'maismilionaria') {
    return Math.min(span, Math.max(pick + 6, Math.round(span * 0.35)))
  }
  if (lotteryId === 'quina' || lotteryId === 'timemania') {
    return Math.min(span, Math.max(pick + 10, Math.round(span * 0.35)))
  }
  if (lotteryId === 'diadesorte') return Math.min(span, pick + 5)
  return Math.min(span, Math.max(pick + 4, Math.round(pick * 1.4)))
}
