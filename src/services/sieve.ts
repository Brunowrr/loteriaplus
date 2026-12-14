import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, FrequencyStat, LotteryId } from '../types/lottery'
import { shuffle } from './math'

/** Janela de concursos por modalidade (densidade do universo). */
export function sieveWindow(lotteryId: LotteryId): number {
  switch (lotteryId) {
    case 'lotofacil':
      return 12
    case 'diadesorte':
      return 15
    case 'megasena':
    case 'duplasena':
    case 'maismilionaria':
      return 25
    case 'quina':
    case 'timemania':
      return 20
    case 'lotomania':
      return 15
    case 'supersete':
      return 20
    default:
      return 20
  }
}

export type SieveCandidate = {
  number: number
  hitsInWindow: number
  /** 0–1 relativo ao máximo na pool */
  score: number
  tier: 'alta' | 'media' | 'baixa'
}

export type SieveReport = {
  lotteryId: LotteryId
  window: number
  pool: number[]
  pick: number
  candidates: SieveCandidate[]
  /** % das dezenas sorteadas na janela que caíram dentro da sua pool */
  poolHitRate: number
  /** Quantos concursos da janela tiveram ≥1 dezena na pool */
  contestsTouchingPool: number
  /** Score 0–100 de consistência descritiva (amostra + encaixe da pool), não previsão */
  consistency: number
  consistencyLabel: string
  /** @deprecated use consistency */
  veracity: number
  /** @deprecated use consistencyLabel */
  veracityLabel: string
  disclaimer: string
  summary: string
}

function weightedPick(pool: number[], weights: Map<number, number>): number {
  let total = 0
  const w = pool.map((n) => {
    const weight = Math.max(0.05, weights.get(n) ?? 1)
    total += weight
    return weight
  })
  let r = Math.random() * total
  for (let i = 0; i < pool.length; i++) {
    r -= w[i]
    if (r <= 0) return pool[i]
  }
  return pool[pool.length - 1]
}

/**
 * Estatística só sobre a pool do usuário nos últimos N concursos.
 * Não inventa dezenas fora da seleção.
 */
export function buildSieveReport(
  lotteryId: LotteryId,
  poolRaw: number[],
  history: ContestResult[],
  pick: number,
  windowOverride?: number,
): SieveReport | null {
  const cfg = LOTTERIES[lotteryId]
  const window = windowOverride ?? sieveWindow(lotteryId)
  const pool = [...new Set(poolRaw)]
    .filter((n) => n >= cfg.min && n <= cfg.max)
    .sort((a, b) => a - b)

  if (pool.length < pick) return null

  const sorted = [...history].sort((a, b) => b.concurso - a.concurso).slice(0, window)
  if (!sorted.length) return null

  const hits = new Map<number, number>()
  for (const n of pool) hits.set(n, 0)

  let drawnInPool = 0
  let drawnTotal = 0
  let contestsTouching = 0

  for (const c of sorted) {
    const drawn = [
      ...(c.dezenas ?? []),
      ...(lotteryId === 'duplasena' ? (c.dezenas2 ?? []) : []),
    ]
    let touch = false
    for (const n of drawn) {
      drawnTotal++
      if (hits.has(n)) {
        hits.set(n, (hits.get(n) ?? 0) + 1)
        drawnInPool++
        touch = true
      }
    }
    if (touch) contestsTouching++
  }

  const maxHits = Math.max(1, ...hits.values())
  const candidates: SieveCandidate[] = pool.map((number) => {
    const hitsInWindow = hits.get(number) ?? 0
    const score = hitsInWindow / maxHits
    const tier: SieveCandidate['tier'] =
      score >= 0.7 ? 'alta' : score >= 0.35 ? 'media' : 'baixa'
    return { number, hitsInWindow, score, tier }
  })
  candidates.sort((a, b) => b.hitsInWindow - a.hitsInWindow || a.number - b.number)

  const poolHitRate = drawnTotal > 0 ? drawnInPool / drawnTotal : 0
  // Consistência descritiva: amostra + quanto a pool “vê” o histórico recente
  const sampleFactor = Math.min(1, sorted.length / window)
  const sizeFactor = Math.min(1, pool.length / Math.max(pick * 1.5, pick + 3))
  const consistency = Math.round(
    (0.35 * sampleFactor + 0.4 * poolHitRate + 0.25 * sizeFactor) * 100,
  )
  const consistencyLabel =
    consistency >= 70
      ? 'Alta consistência descritiva'
      : consistency >= 45
        ? 'Média'
        : 'Baixa — pool ou janela fraca'

  return {
    lotteryId,
    window: sorted.length,
    pool,
    pick,
    candidates,
    poolHitRate,
    contestsTouchingPool: contestsTouching,
    consistency,
    consistencyLabel,
    veracity: consistency,
    veracityLabel: consistencyLabel,
    disclaimer:
      'Com base no histórico recente, estas são as dezenas da sua lista que mais apareceram. Isso ajuda a priorizar — não garante o próximo concurso.',
    summary: `${pool.length} bolas · ${sorted.length} concursos · ${Math.round(poolHitRate * 100)}% das dezenas sorteadas caíram na pool`,
  }
}

/** Frequências só da pool (para o gerador). */
export function sieveFrequencies(report: SieveReport): FrequencyStat[] {
  const total = Math.max(1, report.candidates.reduce((s, c) => s + c.hitsInWindow, 0))
  return report.candidates.map((c) => ({
    number: c.number,
    count: c.hitsInWindow,
    percent: (c.hitsInWindow / total) * 100,
  }))
}

/**
 * Gera jogos **somente** com dezenas da pool (respeita seleção do usuário).
 * Pesos = frequência na janela estatística.
 */
export function generateSieveGames(
  report: SieveReport,
  gamesCount: number,
  fixed: number[] = [],
): number[][] {
  const pick = report.pick
  const fixedOk = fixed.filter((n) => report.pool.includes(n)).slice(0, pick)
  const weights = new Map(report.candidates.map((c) => [c.number, 0.4 + c.score * 3.2 + c.hitsInWindow * 0.15]))
  const out: number[][] = []
  const seen = new Set<string>()
  const need = Math.max(1, Math.min(20, gamesCount))

  for (let g = 0; g < need * 8 && out.length < need; g++) {
    const chosen = [...fixedOk]
    let available = report.pool.filter((n) => !chosen.includes(n))
    while (chosen.length < pick && available.length) {
      const n = weightedPick(available, weights)
      chosen.push(n)
      available = available.filter((x) => x !== n)
    }
    if (chosen.length < pick) {
      chosen.push(...shuffle(available).slice(0, pick - chosen.length))
    }
    const sorted = [...new Set(chosen)].sort((a, b) => a - b)
    if (sorted.length !== pick) continue
    const key = sorted.join('-')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(sorted)
  }

  return out
}
