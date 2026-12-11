import { LOTTERIES } from '../data/lotteries'
import type { StrategyId } from '../types/lottery'
import { minPrizeHits } from './checker'
import {
  getRefineProfile,
  lockSuperSeteColumns,
} from './refineRules'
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
  tip?: string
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
  climbTarget?: number
  /** Estratégias extras da modalidade no subir faixa */
  climbStrategies?: StrategyId[]
  preferSimpleVolume?: boolean
  /** Extras por modalidade */
  columns?: number[]
  clovers?: number[]
  team?: string
  month?: string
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

function bestGame(games: GeneratedGame[]): GeneratedGame {
  return [...games].sort(
    (a, b) =>
      (b.hits ?? 0) - (a.hits ?? 0) ||
      (b.prized ? 1 : 0) - (a.prized ? 1 : 0),
  )[0]!
}

function tierLabel(lotteryId: LotteryId, hits: number): string {
  const cfg = LOTTERIES[lotteryId]
  const tier = [...cfg.prizeTiers]
    .filter((t) => t.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .find((t) => hits >= t.hits)
  return tier?.label ?? `${hits} acertos`
}

function fillPool(
  selected: number[],
  poolCap: number,
  sources: number[][],
  cfgMin: number,
  cfgMax: number,
) {
  for (const src of sources) {
    for (const n of src) {
      if (selected.length >= poolCap) return
      if (n >= cfgMin && n <= cfgMax && !selected.includes(n)) selected.push(n)
    }
  }
}

/**
 * Plano de refino pós-conferência — regras individuais por loteria.
 * - near: quase-prêmio (faltou pouco)
 * - climb: já premiou → sobe faixa fixando o núcleo que bateu
 * - volume: reforço genérico com cobertura
 */
export function buildRefinePlan(
  games: GeneratedGame[],
  frequencies?: FrequencyStat[],
): RefinePlan | null {
  if (!games.length) return null
  const lotteryId = games[0].lotteryId as LotteryId
  const cfg = LOTTERIES[lotteryId]
  const profile = getRefineProfile(lotteryId)
  const bestHits = Math.max(0, ...games.map((g) => g.hits ?? 0))
  const prized = games.some((g) => g.prized)
  const minHits = minPrizeHits(lotteryId)
  const topTier = Math.max(...cfg.prizeTiers.map((t) => t.hits))
  const topLabel = tierLabel(lotteryId, topTier)
  const minLabel = tierLabel(lotteryId, minHits)
  const pick = cfg.pick
  const poolCap = Math.min(profile.poolCap, Math.max(pick + 3, cfg.max - cfg.min + 1))

  const scores = hitFrequency(games)
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  const hotExtra =
    frequencies
      ?.slice()
      .sort((a, b) => b.count - a.count || a.number - b.number)
      .map((f) => f.number) ?? []

  const climbFloor =
    profile.climbFloor === 'minPrize' ? minHits : profile.climbFloor

  const canClimb =
    prized &&
    bestHits >= climbFloor &&
    bestHits < topTier &&
    // Lotomania: 0 premiado não sobe faixa
    !(lotteryId === 'lotomania' && bestHits === 0)

  const star = bestGame(games)

  if (canClimb) {
    const hitOnly = [...scores.entries()]
      .filter(([n]) => games.some((g) => g.hitNumbers?.includes(n)))
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([n]) => n)

    const wantFix = profile.fixCount(bestHits, pick)
    const fixed =
      lotteryId === 'supersete'
        ? []
        : hitOnly.slice(0, Math.min(hitOnly.length, wantFix))
    const fixedSet = new Set(fixed)

    const selected: number[] = [...fixed]
    fillPool(
      selected,
      poolCap,
      [hitOnly.filter((n) => !fixedSet.has(n)), ranked.map(([n]) => n), hotExtra],
      cfg.min,
      cfg.max,
    )

    const climbTarget = Math.min(topTier, bestHits + 1)
    const columns =
      lotteryId === 'supersete'
        ? lockSuperSeteColumns(star.numbers, star.hitNumbers)
        : undefined

    return {
      mode: 'climb',
      title: `Subir faixa (${bestHits} → ${climbTarget}+)`,
      hint: profile.climbHint(bestHits, climbTarget, fixed.length, topLabel),
      tip: profile.tip,
      selected,
      fixed,
      excluded: [],
      gamesCount: profile.gamesClimb(games.length),
      quantity: pick,
      prizeFocus: bestHits >= topTier - 2 ? 'jackpot' : 'balanced',
      hotBias: 0.55,
      coverage: true,
      useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
      avoidPopular: true,
      bestHits,
      climbTarget,
      climbStrategies: profile.climbStrategies,
      preferSimpleVolume: profile.preferSimpleVolume,
      columns,
      clovers: lotteryId === 'maismilionaria' ? star.extra?.clovers : undefined,
      team: lotteryId === 'timemania' ? star.extra?.team : undefined,
      month: lotteryId === 'diadesorte' ? star.extra?.month : undefined,
    }
  }

  // Quase-prêmio
  const nearThreshold =
    lotteryId === 'lotomania'
      ? bestHits > 0 && bestHits < 15 && bestHits >= 15 - profile.nearGap
      : !prized &&
        bestHits > 0 &&
        (minHits === 0 || bestHits >= minHits - profile.nearGap)

  if (nearThreshold) {
    const selected = nearMissPool(games, poolCap)
    fillPool(selected, poolCap, [hotExtra], cfg.min, cfg.max)
    const missing =
      lotteryId === 'lotomania'
        ? Math.max(0, 15 - bestHits)
        : Math.max(0, minHits - bestHits)

    return {
      mode: 'near',
      title: `Refinar quase-prêmio (${bestHits} pts)`,
      hint: profile.nearHint(bestHits, missing, minLabel),
      tip: profile.tip,
      selected,
      fixed: [],
      excluded: [],
      gamesCount: profile.gamesNear(games.length),
      quantity: pick,
      prizeFocus: 'min',
      hotBias: 0.5,
      coverage: true,
      useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
      avoidPopular: true,
      bestHits,
      climbStrategies: profile.climbStrategies,
      preferSimpleVolume: profile.preferSimpleVolume,
      columns:
        lotteryId === 'supersete'
          ? lockSuperSeteColumns(star.numbers, star.hitNumbers)
          : undefined,
      clovers: lotteryId === 'maismilionaria' ? star.extra?.clovers : undefined,
      team: lotteryId === 'timemania' ? star.extra?.team : undefined,
      month: lotteryId === 'diadesorte' ? star.extra?.month : undefined,
    }
  }

  // Volume genérico
  const selected = nearMissPool(games, poolCap)
  fillPool(selected, poolCap, [hotExtra], cfg.min, cfg.max)
  return {
    mode: 'volume',
    title: 'Refinar com cobertura',
    hint: `Mais jogos na mesma cartela + pool do lote anterior (${cfg.shortName}).`,
    tip: profile.tip,
    selected,
    fixed: [],
    excluded: [],
    gamesCount: profile.gamesVolume(games.length),
    quantity: pick,
    prizeFocus: 'min',
    hotBias: 0.45,
    coverage: true,
    useWheel: lotteryId !== 'lotomania' && lotteryId !== 'supersete',
    avoidPopular: true,
    bestHits,
    climbStrategies: profile.climbStrategies,
    preferSimpleVolume: profile.preferSimpleVolume,
    columns:
      lotteryId === 'supersete'
        ? lockSuperSeteColumns(star.numbers, star.hitNumbers)
        : undefined,
    clovers: lotteryId === 'maismilionaria' ? star.extra?.clovers : undefined,
    team: lotteryId === 'timemania' ? star.extra?.team : undefined,
    month: lotteryId === 'diadesorte' ? star.extra?.month : undefined,
  }
}
