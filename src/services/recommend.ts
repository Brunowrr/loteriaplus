import { LOTTERIES } from '../data/lotteries'
import { numberMatchesStrategy, STRATEGIES_BY_LOTTERY } from '../data/strategyFilters'
import type {
  ContestResult,
  FrequencyStat,
  GameFilters,
  LotteryId,
  StrategyId,
} from '../types/lottery'
import { buildDelayMap } from './drawStats'
import { calcSumRangeFromHistory } from './sumHistory'
import { sieveWindow } from './sieve'

export type RecommendForecast = {
  lotteryId: LotteryId
  window: number
  /** Dezenas mais possíveis no perfil recente (não certeza) */
  likelyNumbers: number[]
  evenShare: number
  oddShare: number
  avgSum: number
  avgEcho: number
  strategies: StrategyId[]
  evenOdd: GameFilters['evenOdd']
  hotBias: number
  consistency: number
  consistencyLabel: string
  /** @deprecated use consistency */
  veracity: number
  /** @deprecated use consistencyLabel */
  veracityLabel: string
  reasons: string[]
  summary: string
  disclaimer: string
}

/** Perfil estrutural por loteria — cada uma tem regras próprias. */
function lotteryProfile(lotteryId: LotteryId) {
  const cfg = LOTTERIES[lotteryId]
  const window = sieveWindow(lotteryId)
  const universe = cfg.max - cfg.min + 1
  // Pool sugerida: Fácil quase o board; Mega/Time ~40%; Mania maior
  const poolRatio =
    lotteryId === 'lotofacil'
      ? 1
      : lotteryId === 'lotomania'
        ? 0.55
        : lotteryId === 'diadesorte'
          ? 0.55
          : 0.4
  const poolSize = Math.min(
    universe,
    Math.max(cfg.pick + 4, Math.round(universe * poolRatio)),
  )
  const baseStrategies: StrategyId[] =
    lotteryId === 'lotofacil'
      ? ['espalhar_dezenas', 'finais_variados', 'lotofacil_linhas', 'lotofacil_colunas', 'moldura']
      : lotteryId === 'supersete'
        ? ['supersete_sem_rep']
        : lotteryId === 'lotomania'
          ? ['espalhar_dezenas', 'finais_variados', 'decades_balance']
          : ['espalhar_dezenas', 'finais_variados', 'decades_balance', 'repetir_ultimo']

  return {
    window,
    poolSize,
    baseStrategies: baseStrategies.filter((s) => STRATEGIES_BY_LOTTERY[lotteryId].includes(s)),
    maxConsecutive: lotteryId === 'lotofacil' ? 4 : lotteryId === 'lotomania' ? 8 : 3,
    hotBiasBase:
      lotteryId === 'lotofacil'
        ? 0.5
        : lotteryId === 'timemania' || lotteryId === 'quina'
          ? 0.62
          : lotteryId === 'lotomania'
            ? 0.42
            : 0.58,
  }
}

function drawsOf(c: ContestResult, lotteryId: LotteryId): number[][] {
  const out: number[][] = []
  if (c.dezenas?.length) out.push(c.dezenas)
  if (lotteryId === 'duplasena' && c.dezenas2?.length) out.push(c.dezenas2)
  return out
}

function drawnOf(c: ContestResult, lotteryId: LotteryId): number[] {
  return [...new Set(drawsOf(c, lotteryId).flat())]
}

/**
 * Motor de recomendação por loteria: lê o histórico recente e monta filtros +
 * previsão relativa (possível, não certeza).
 */
export function buildLotteryRecommend(
  lotteryId: LotteryId,
  history: ContestResult[],
  frequencies: FrequencyStat[],
  quantity?: number,
): RecommendForecast {
  const cfg = LOTTERIES[lotteryId]
  const profile = lotteryProfile(lotteryId)
  const pick = quantity ?? cfg.pick
  const sorted = [...history].sort((a, b) => b.concurso - a.concurso).slice(0, profile.window)
  const window = sorted.length || 1

  let even = 0
  let odd = 0
  let sumTotal = 0
  let drawCount = 0
  let echoTotal = 0
  let echoN = 0
  let consecHeavy = 0

  for (let i = 0; i < sorted.length; i++) {
    const curDraws = drawsOf(sorted[i], lotteryId)
    const prevDraws = i < sorted.length - 1 ? drawsOf(sorted[i + 1], lotteryId) : []

    for (let k = 0; k < curDraws.length; k++) {
      const nums = curDraws[k]
      if (!nums.length) continue
      drawCount++
      sumTotal += nums.reduce((a, b) => a + b, 0)
      for (const n of nums) {
        if (n % 2 === 0) even++
        else odd++
      }
      const sortedNums = [...nums].sort((a, b) => a - b)
      let run = 1
      let maxRun = 1
      for (let j = 1; j < sortedNums.length; j++) {
        if (sortedNums[j] === sortedNums[j - 1] + 1) {
          run++
          maxRun = Math.max(maxRun, run)
        } else run = 1
      }
      if (maxRun >= 3) consecHeavy++

      if (prevDraws.length) {
        const prev = new Set(prevDraws[k] ?? prevDraws[0])
        echoTotal += nums.filter((n) => prev.has(n)).length
        echoN++
      }
    }
  }

  const totalParity = Math.max(1, even + odd)
  const evenShare = even / totalParity
  const oddShare = odd / totalParity
  const avgSum = drawCount ? sumTotal / drawCount : 0
  const avgEcho = echoN ? echoTotal / echoN : 0

  const strategies = new Set<StrategyId>(profile.baseStrategies)
  let evenOdd: GameFilters['evenOdd'] = 'balanced'
  const reasons: string[] = []

  // Paridade automática pelo histórico recente
  if (lotteryId !== 'supersete') {
    if (oddShare >= 0.56) {
      evenOdd = 'moreOdd'
      strategies.add('impares')
      strategies.delete('pares')
      reasons.push(`Ímpares dominaram (${Math.round(oddShare * 100)}%) nos últimos ${window}`)
    } else if (evenShare >= 0.56) {
      evenOdd = 'moreEven'
      strategies.add('pares')
      strategies.delete('impares')
      reasons.push(`Pares dominaram (${Math.round(evenShare * 100)}%) nos últimos ${window}`)
    } else {
      evenOdd = 'balanced'
      strategies.add('pares')
      reasons.push(`Paridade equilibrada (~${Math.round(evenShare * 100)}% pares)`)
    }
  }

  if (avgEcho >= (lotteryId === 'lotofacil' ? 3.5 : lotteryId === 'lotomania' ? 8 : 1.2)) {
    strategies.add('repetir_ultimo')
    reasons.push(`Eco médio do concurso anterior: ${avgEcho.toFixed(1)} dezena(s)`)
  }

  if (drawCount > 0 && consecHeavy / drawCount >= 0.35) {
    strategies.add('sem_consecutivos')
    reasons.push('Muitos consecutivos no histórico — filtro anti-sequência')
  }

  // Atraso real no histórico recente (concursos desde a última aparição)
  if (sorted.length >= 4) {
    const delayMap = buildDelayMap(lotteryId, sorted, cfg.min, cfg.max)
    const maxDelay = Math.max(0, ...delayMap.values())
    if (maxDelay >= Math.max(4, Math.ceil(sorted.length * 0.75))) {
      strategies.add('priorizar_atrasadas')
      reasons.push(`Há dezenas há ${maxDelay} concurso(s) sem sair — mistura atraso real no peso`)
    }
  } else {
    const cold = [...frequencies].sort((a, b) => a.count - b.count).slice(0, 5)
    const hot = [...frequencies].sort((a, b) => b.count - a.count).slice(0, 8)
    if (cold[0] && hot[0] && hot[0].count > 0 && cold[0].count / hot[0].count < 0.35) {
      strategies.add('priorizar_atrasadas')
      reasons.push('Há dezenas bem atrasadas vs as quentes — mistura atraso no peso')
    }
  }

  if (lotteryId === 'lotofacil') {
    strategies.add('lotofacil_linhas')
    strategies.add('lotofacil_colunas')
    strategies.add('moldura')
    reasons.push('Fácil: linhas/colunas 5×5 + moldura (geometria do volante)')
  }
  if (lotteryId === 'megasena' || lotteryId === 'duplasena' || lotteryId === 'maismilionaria') {
    reasons.push(`${cfg.shortName}: cartela ${pick} · universo ${cfg.max} · janela ${window}`)
  }
  if (lotteryId === 'lotomania') {
    reasons.push('Mania: pool ampla + décadas equilibradas (50 dezenas)')
  }
  if (lotteryId === 'timemania') {
    reasons.push('Time: 10 jogadas × 7 sorteadas — eco e hot com peso maior')
  }
  if (lotteryId === 'supersete') {
    strategies.clear()
    strategies.add('supersete_sem_rep')
    reasons.push('Super Sete: sem repetir dígito nas colunas')
  }

  const allowed = new Set(STRATEGIES_BY_LOTTERY[lotteryId])
  const finalStrategies = [...strategies].filter((s) => allowed.has(s))

  // Ranking “possível” = quentes da janela + eco do último
  const last = sorted[0] ? drawnOf(sorted[0], lotteryId) : []
  const lastSet = new Set(last)
  const freqMap = new Map(frequencies.map((f) => [f.number, f.count]))
  const maxC = Math.max(1, ...frequencies.map((f) => f.count), 1)
  const scored: { n: number; s: number }[] = []
  for (let n = cfg.min; n <= cfg.max; n++) {
    let s = ((freqMap.get(n) ?? 0) / maxC) * 4
    if (lastSet.has(n)) s += 2.2
    if (evenOdd === 'moreOdd' && n % 2 !== 0) s += 0.6
    if (evenOdd === 'moreEven' && n % 2 === 0) s += 0.6
    for (const st of finalStrategies) {
      if (numberMatchesStrategy(n, st, cfg.min, cfg.max, lotteryId, last)) s += 0.25
    }
    scored.push({ n, s })
  }
  scored.sort((a, b) => b.s - a.s || a.n - b.n)
  const likelyNumbers = scored.slice(0, profile.poolSize).map((x) => x.n)

  const sampleFactor = Math.min(1, window / profile.window)
  const consistency = Math.round(
    (0.55 * sampleFactor + 0.45 * Math.min(1, frequencies.length / 20)) * 100,
  )
  const consistencyLabel =
    consistency >= 70
      ? 'Perfil recente consistente'
      : consistency >= 45
        ? 'Amostra média'
        : 'Poucos dados'

  return {
    lotteryId,
    window,
    likelyNumbers,
    evenShare,
    oddShare,
    avgSum,
    avgEcho,
    strategies: finalStrategies,
    evenOdd,
    hotBias: profile.hotBiasBase,
    consistency,
    consistencyLabel,
    veracity: consistency,
    veracityLabel: consistencyLabel,
    reasons,
    summary: `${cfg.shortName} · ${window} concursos · ${likelyNumbers.length} possíveis · ${evenOdd}`,
    disclaimer:
      'Lista priorizada pelo que mais saiu nos últimos concursos desta loteria. Serve para montar o jogo — não é previsão certa.',
  }
}

/**
 * Monta pool recomendado a partir do forecast (respeita excluídos/fixos).
 */
export function buildRecommendedPool(
  lotteryId: LotteryId,
  filters: GameFilters,
  frequencies: FrequencyStat[],
  history?: ContestResult[],
): number[] {
  const forecast = buildLotteryRecommend(lotteryId, history ?? [], frequencies, filters.quantity)
  const excluded = new Set(filters.excluded)
  const fixed = new Set(filters.fixed)
  return forecast.likelyNumbers.filter((n) => !excluded.has(n) && !fixed.has(n))
}

export function applyRecommendedSelection(
  lotteryId: LotteryId,
  current: GameFilters,
  frequencies: FrequencyStat[],
  history?: ContestResult[],
): { filters: GameFilters; summary: string; forecast: RecommendForecast } {
  const forecast = buildLotteryRecommend(lotteryId, history ?? [], frequencies, current.quantity)
  const cfg = LOTTERIES[lotteryId]
  const profile = lotteryProfile(lotteryId)

  const sumRange = calcSumRangeFromHistory(lotteryId, history ?? [], current.quantity)

  const next: GameFilters = {
    ...current,
    strategies: forecast.strategies,
    evenOdd: forecast.evenOdd,
    hotBias: forecast.hotBias,
    maxConsecutive: profile.maxConsecutive,
    sumMin: sumRange?.sumMin ?? current.sumMin,
    sumMax: sumRange?.sumMax ?? current.sumMax,
    fixed: current.fixed,
    excluded: current.excluded,
    quantity: current.quantity,
    gamesCount: current.gamesCount,
    team: current.team,
    month: current.month,
    clovers: current.clovers,
    columns: current.columns,
    coverage: true,
    avoidPopular: true,
  }

  const pool = forecast.likelyNumbers.filter(
    (n) => !current.fixed.includes(n) && !current.excluded.includes(n),
  )
  next.selected = pool

  const fromLast = pool.filter((n) => {
    const last = history?.length
      ? [...history].sort((a, b) => b.concurso - a.concurso)[0]
      : null
    return last ? drawnOf(last, lotteryId).includes(n) : false
  }).length

  const parts = [
    `${pool.length} possíveis`,
    forecast.evenOdd,
    `${forecast.window} concursos`,
  ]
  if (fromLast) parts.push(`${fromLast} do último`)
  if (sumRange) parts.push(`soma ${sumRange.sumMin}–${sumRange.sumMax}`)
  parts.push(`gera ${next.quantity} (${cfg.shortName})`)

  return { filters: next, summary: parts.join(' · '), forecast }
}
