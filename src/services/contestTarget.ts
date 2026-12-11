import { LOTTERIES } from '../data/lotteries'
import { minPrizeHits } from './checker'
import type { ContestResult, FrequencyStat, GeneratedGame, LotteryId, PrizeFocus } from '../types/lottery'

/** Próximo concurso a jogar a partir do último resultado oficial. */
export function nextContestNumber(latest: ContestResult): number {
  const apiNext = latest.numeroConcursoProximo
  if (apiNext != null && Number.isFinite(apiNext) && apiNext > latest.concurso) {
    return apiNext
  }
  return latest.concurso + 1
}

/**
 * Números que mais apareceram nos jogos (quase-prêmio) — base para refinar.
 * Prioriza dezenas que bateram no sorteio quando houver hitNumbers.
 */
export function nearMissPool(
  games: { numbers: number[]; hitNumbers?: number[] }[],
  limit = 18,
): number[] {
  const score = new Map<number, number>()
  for (const g of games) {
    const hits = new Set(g.hitNumbers ?? [])
    for (const n of g.numbers) {
      score.set(n, (score.get(n) ?? 0) + (hits.has(n) ? 3 : 1))
    }
  }
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([n]) => n)
}

export type RefineMode = 'near' | 'climb' | 'volume'

export type RefinePlan = {
  mode: RefineMode
  title: string
  hint: string
  selected: number[]
  fixed: number[]
  excluded: number[]
  gamesCount: number
  quantity: number
  prizeFocus: PrizeFocus
  hotBias: number
  coverage: boolean
  useWheel: boolean
  avoidPopular: boolean
  bestHits: number
  /** Faixa-alvo (próximo degrau) */
  climbTarget?: number
}

function hitFrequency(games: GeneratedGame[]): Map<number, number> {
  const score = new Map<number, number>()
  for (const g of games) {
    const weight = 1 + (g.hits ?? 0) * 0.35
    for (const n of g.hitNumbers ?? []) {
      score.set(n, (score.get(n) ?? 0) + weight * 4)
    }
    for (const n of g.numbers) {
      score.set(n, (score.get(n) ?? 0) + weight)
    }
  }
  return score
}

/**
 * Plano de refino pós-conferência.
 * - near: quase-prêmio (faltou pouco)
 * - climb: já premiou (ex.: 12 na Lotofácil) → sobe faixa fixando o núcleo que bateu
 * - volume: reforço genérico com cobertura
 */
export function buildRefinePlan(
  games: GeneratedGame[],
  frequencies?: FrequencyStat[],
): RefinePlan | null {
  if (!games.length) return null
  const lotteryId = games[0].lotteryId as LotteryId
  const cfg = LOTTERIES[lotteryId]
  const bestHits = Math.max(0, ...games.map((g) => g.hits ?? 0))
  const prized = games.some((g) => g.prized)
  const minHits = minPrizeHits(lotteryId)
  const topTier = Math.max(...cfg.prizeTiers.map((t) => t.hits))
  const pick = cfg.pick
  const poolCap = Math.min(
    lotteryId === 'lotofacil' ? 20 : 22,
    Math.max(pick + 3, cfg.max - cfg.min + 1),
  )

  const scores = hitFrequency(games)
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])

  // Hot do histórico para completar pool (números que faltaram no bilhete)
  const hotExtra =
    frequencies
      ?.slice()
      .sort((a, b) => b.count - a.count || a.number - b.number)
      .map((f) => f.number) ?? []

  const isClimb =
    prized &&
    bestHits >= minHits &&
    bestHits < topTier &&
    (lotteryId === 'lotofacil' || bestHits >= minHits + 1)

  if (isClimb) {
    // Núcleo: dezenas que mais bateram — fixa parte do que já funcionou
    const hitOnly = [...scores.entries()]
      .filter(([n]) => games.some((g) => g.hitNumbers?.includes(n)))
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([n]) => n)

    // Lotofácil 12: fixa ~9–10; 13: fixa ~11; 14: fixa ~12
    const fixCount =
      lotteryId === 'lotofacil'
        ? Math.min(hitOnly.length, Math.max(8, bestHits - 3))
        : Math.min(hitOnly.length, Math.max(2, Math.floor(pick * 0.55)))

    const fixed = hitOnly.slice(0, fixCount)
    const fixedSet = new Set(fixed)

    const selected: number[] = [...fixed]
    for (const n of hitOnly) {
      if (selected.length >= poolCap) break
      if (!fixedSet.has(n)) selected.push(n)
    }
    for (const [n] of ranked) {
      if (selected.length >= poolCap) break
      if (!selected.includes(n)) selected.push(n)
    }
    for (const n of hotExtra) {
      if (selected.length >= poolCap) break
      if (n >= cfg.min && n <= cfg.max && !selected.includes(n)) selected.push(n)
    }

    const climbTarget = Math.min(topTier, bestHits + 1)
    const gamesCount =
      lotteryId === 'lotofacil'
        ? Math.min(12, Math.max(8, games.length + 4))
        : Math.min(10, Math.max(5, games.length + 3))

    return {
      mode: 'climb',
      title: `Subir faixa (${bestHits} → ${climbTarget}+)`,
      hint:
        lotteryId === 'lotofacil'
          ? `Você já premiou com ${bestHits}. Fixamos ${fixed.length} dezenas que bateram e geramos várias cartelas cobrindo o pool — caminho barato para tentar ${climbTarget}/14/15.`
          : `Núcleo de ${fixed.length} dezenas que bateram + volume com cobertura.`,
      selected,
      fixed,
      excluded: [],
      gamesCount,
      quantity: pick,
      prizeFocus: bestHits >= topTier - 2 ? 'jackpot' : 'balanced',
      hotBias: 0.55,
      coverage: true,
      useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
      avoidPopular: true,
      bestHits,
      climbTarget,
    }
  }

  // Quase-prêmio (ex.: 9–10 Lotofácil)
  if (!prized && bestHits > 0 && (minHits === 0 || bestHits >= minHits - 3)) {
    const selected = nearMissPool(games, poolCap)
    for (const n of hotExtra) {
      if (selected.length >= poolCap) break
      if (n >= cfg.min && n <= cfg.max && !selected.includes(n)) selected.push(n)
    }
    return {
      mode: 'near',
      title: `Refinar quase-prêmio (${bestHits} pts)`,
      hint: `Pool das dezenas que mais bateram · faltaram ~${Math.max(0, minHits - bestHits)} p/ faixa mínima.`,
      selected,
      fixed: [],
      excluded: [],
      gamesCount: Math.min(10, Math.max(5, games.length + 3)),
      quantity: pick,
      prizeFocus: 'min',
      hotBias: 0.5,
      coverage: true,
      useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
      avoidPopular: true,
      bestHits,
    }
  }

  // Volume genérico
  const selected = nearMissPool(games, poolCap)
  return {
    mode: 'volume',
    title: 'Refinar com cobertura',
    hint: 'Mais jogos na mesma cartela + pool do lote anterior.',
    selected,
    fixed: [],
    excluded: [],
    gamesCount: Math.min(10, Math.max(5, games.length + 3)),
    quantity: pick,
    prizeFocus: 'min',
    hotBias: 0.45,
    coverage: true,
    useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
    avoidPopular: true,
    bestHits,
  }
}
