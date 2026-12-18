import { LOTTERIES, MONTHS, TEAMS } from '../data/lotteries'
import {
  decadeBucket,
  lotofacilCol,
  lotofacilLine,
  numberMatchesStrategy,
} from '../data/strategyFilters'
import type {
  ContestResult,
  FrequencyStat,
  GameFilters,
  GeneratedGame,
  LotteryId,
  StrategyId,
} from '../types/lottery'
import { analyzeGame } from './analysis'
import { avgOverlapWith, buildCoveringWheel, suggestedWheelPoolSize } from './coverage'
import {
  buildDelayMap,
  calcSuperSeteColumnStats,
  type SuperSeteColumnStat,
} from './drawStats'
import { attachReasonsToGames } from './explain'
import { maxConsecutiveRun, shuffle } from './math'
import { isPopularPattern, popularityScore } from './popularity'
import { calcBatchPrizeOdds } from './probability'

const PATTERN_STRATEGIES = new Set<StrategyId>([
  'sem_consecutivos',
  'espalhar_dezenas',
  'finais_variados',
  'decades_balance',
  'anti_historico',
  'priorizar_atrasadas',
  'evitar_atraso_extremo',
  'lotofacil_linhas',
  'lotofacil_colunas',
  'supersete_pares',
  'supersete_impares',
  'supersete_sem_rep',
])

function weightedPick(pool: number[], weights: Map<number, number>): number {
  let total = 0
  const w = pool.map((n) => {
    const weight = Math.max(0.01, weights.get(n) ?? 1)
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
 * Score aditivo (não multiplica 0.55 em cascata — isso virava sorteio uniforme).
 * Histórico + pool + estratégias leves guiam a escolha; restrições duras vão em isValidGame.
 */
function buildWeights(
  pool: number[],
  frequencies: FrequencyStat[] | undefined,
  hotBias: number,
  strategies: StrategyId[],
  lotteryId: LotteryId,
  min: number,
  max: number,
  lastDraw?: number[],
  preferred?: Set<number>,
  targetSum?: number,
  remainingSlots?: number,
  currentSum?: number,
  delayMap?: Map<number, number>,
  historyLen = 0,
): Map<number, number> {
  const map = new Map<number, number>()
  const freqMap = new Map(frequencies?.map((f) => [f.number, f.count]) ?? [])
  const counts = [...freqMap.values()]
  const maxCount = Math.max(1, ...counts, 1)
  const hasRealDelay = !!delayMap && delayMap.size > 0 && historyLen > 0
  const maxDelay = hasRealDelay ? Math.max(1, ...delayMap.values()) : 1
  const extremeDelayCut = Math.max(10, Math.ceil(historyLen * 0.7))
  const lastSet = new Set(lastDraw ?? [])
  const softStrategies = strategies.filter((s) => !PATTERN_STRATEGIES.has(s))
  const wantRepeat = strategies.includes('repetir_ultimo')
  const wantAvoid = strategies.includes('evitar_ultimo')
  const slots = Math.max(1, remainingSlots ?? 1)
  const sumNow = currentSum ?? 0
  const idealPer = targetSum != null ? (targetSum - sumNow) / slots : null

  for (const n of pool) {
    let score = 1
    const freq = (freqMap.get(n) ?? 0) / maxCount

    // Histórico: quentes (e meio-quentes) conforme hotBias
    score += freq * (0.8 + hotBias * 4.5)
    if (freq >= 0.4 && freq <= 0.85) score += 0.6 * hotBias

    if (preferred?.has(n)) score += 6.5

    if (wantRepeat && lastSet.has(n)) score += 2.4
    if (wantAvoid && lastSet.has(n)) score *= 0.15

    if (strategies.includes('priorizar_atrasadas')) {
      if (hasRealDelay) {
        const delayRatio = (delayMap.get(n) ?? 0) / maxDelay
        score += delayRatio * 2.8
      } else {
        score += (1 - freq) * 1.8
      }
    }
    if (strategies.includes('evitar_atraso_extremo')) {
      if (hasRealDelay) {
        if ((delayMap.get(n) ?? 0) >= extremeDelayCut) score *= 0.35
      } else if (freq < 0.08) {
        score *= 0.45
      }
    }

    for (const s of softStrategies) {
      if (
        s === 'repetir_ultimo' ||
        s === 'evitar_ultimo' ||
        s === 'priorizar_atrasadas' ||
        s === 'evitar_atraso_extremo' ||
        s === 'anti_historico' ||
        s === 'decades_balance'
      ) {
        continue
      }
      // Strategy nudge must stay below hot-history span (was +1.35 and beat freq)
      if (numberMatchesStrategy(n, s, min, max, lotteryId, lastDraw)) score += 0.4
      else score += 0.08
    }

    // Empurra a soma em direção à média histórica da cartela
    if (idealPer != null) {
      const dist = Math.abs(n - idealPer)
      score += Math.max(0, 2.2 - dist / Math.max(4, (max - min) / 8))
    }

    map.set(n, Math.max(0.05, score))
  }
  return map
}

function matchesEvenOdd(nums: number[], mode: GameFilters['evenOdd']): boolean {
  if (mode === 'any') return true
  const even = nums.filter((n) => n % 2 === 0).length
  const odd = nums.length - even
  if (mode === 'balanced') return Math.abs(even - odd) <= 1
  if (mode === 'moreEven') return even > odd
  return odd > even
}

function countMatching(
  nums: number[],
  strategy: StrategyId,
  min: number,
  max: number,
  lotteryId: LotteryId,
  lastDraw?: number[],
): number {
  return nums.filter((n) => numberMatchesStrategy(n, strategy, min, max, lotteryId, lastDraw)).length
}

function uniqueEndings(nums: number[]): number {
  return new Set(nums.map((n) => Math.abs(n) % 10)).size
}

function uniqueDecades(nums: number[]): number {
  return new Set(nums.map(decadeBucket)).size
}

function matchesStrategies(
  nums: number[],
  strategies: StrategyId[],
  lotteryId: LotteryId,
  min: number,
  max: number,
  lastDraw?: number[],
): boolean {
  if (!strategies.length) return true
  const pick = nums.length
  const span = Math.max(1, max - min + 1)

  for (const s of strategies) {
    // Mínimo proporcional à taxa natural da propriedade (evita forçar moldura 15% → 40%)
    let minHit = Math.max(1, Math.ceil(pick * 0.4))
    if (s === 'moldura' && lotteryId !== 'lotofacil') {
      let moldCount = 0
      for (let n = min; n <= max; n++) {
        if (numberMatchesStrategy(n, 'moldura', min, max, lotteryId, lastDraw)) moldCount++
      }
      minHit = Math.max(1, Math.round((pick * moldCount) / span))
    }
    if (s === 'sem_consecutivos') {
      if (maxConsecutiveRun(nums) > 1) return false
      continue
    }
    if (s === 'espalhar_dezenas') {
      if (uniqueDecades(nums) < Math.min(3, pick)) return false
      continue
    }
    if (s === 'finais_variados') {
      if (uniqueEndings(nums) < Math.min(4, pick)) return false
      continue
    }
    if (s === 'decades_balance') {
      const caps = new Map<number, number>()
      for (const n of nums) {
        const d = decadeBucket(n)
        caps.set(d, (caps.get(d) ?? 0) + 1)
      }
      const maxPer = pick <= 6 ? 2 : pick <= 10 ? 3 : 4
      if ([...caps.values()].some((c) => c > maxPer)) return false
      continue
    }
    if (s === 'priorizar_atrasadas' || s === 'evitar_atraso_extremo' || s === 'anti_historico') {
      continue
    }
    if (s === 'lotofacil_linhas') {
      if (new Set(nums.map(lotofacilLine)).size < 4) return false
      continue
    }
    if (s === 'lotofacil_colunas') {
      if (new Set(nums.map(lotofacilCol)).size < 4) return false
      continue
    }
    if (s === 'repetir_ultimo') {
      if (!lastDraw?.length) continue
      if (countMatching(nums, s, min, max, lotteryId, lastDraw) < Math.min(2, lastDraw.length)) {
        return false
      }
      continue
    }
    if (s === 'evitar_ultimo') {
      if (!lastDraw?.length) continue
      if (countMatching(nums, s, min, max, lotteryId, lastDraw) < pick) return false
      continue
    }
    if (['supersete_pares', 'supersete_impares', 'supersete_sem_rep'].includes(s)) continue

    if (s === 'pares' && strategies.includes('impares')) {
      const even = nums.filter((n) => n % 2 === 0).length
      if (Math.abs(even - (pick - even)) > 1) return false
      continue
    }
    if (s === 'impares' && strategies.includes('pares')) continue

    if (s === 'baixos' && strategies.includes('altos')) {
      const mid = Math.floor((min + max) / 2)
      const low = nums.filter((n) => n <= mid).length
      if (Math.abs(low - (pick - low)) > 1) return false
      continue
    }
    if (s === 'altos' && strategies.includes('baixos')) continue

    if (s === 'primos' && strategies.includes('nao_primos')) {
      const primes = countMatching(nums, 'primos', min, max, lotteryId, lastDraw)
      if (Math.abs(primes - (pick - primes)) > 2) return false
      continue
    }
    if (s === 'nao_primos' && strategies.includes('primos')) continue

    if (s === 'moldura' && strategies.includes('miolo')) {
      const mold = countMatching(nums, 'moldura', min, max, lotteryId, lastDraw)
      if (Math.abs(mold - (pick - mold)) > 2) return false
      continue
    }
    if (s === 'miolo' && strategies.includes('moldura')) continue

    if (countMatching(nums, s, min, max, lotteryId, lastDraw) < minHit) return false
  }

  return true
}

function isValidGame(
  nums: number[],
  filters: GameFilters,
  lotteryId: LotteryId,
  min: number,
  max: number,
  useSum: boolean,
  useCons: boolean,
  lastDraw?: number[],
): boolean {
  if (!matchesEvenOdd(nums, filters.evenOdd)) return false
  if (useSum) {
    const sum = nums.reduce((a, b) => a + b, 0)
    if (sum < filters.sumMin || sum > filters.sumMax) return false
  }
  if (useCons && maxConsecutiveRun(nums) > filters.maxConsecutive) return false
  if (!matchesStrategies(nums, filters.strategies, lotteryId, min, max, lastDraw)) return false
  return true
}

function gameQualityScore(
  nums: number[],
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  lastDraw?: number[],
  delayMap?: Map<number, number>,
  historyLen = 0,
): number {
  const pop = filters.avoidPopular !== false ? popularityScore(nums) : 0
  const freqMap = new Map(frequencies?.map((f) => [f.number, f.count]) ?? [])
  const maxCount = Math.max(1, ...[...freqMap.values(), 1])
  const hotScore = nums.reduce((a, n) => a + (freqMap.get(n) ?? 0) / maxCount, 0)
  const lastSet = new Set(lastDraw ?? [])
  const lastHits = nums.filter((n) => lastSet.has(n)).length
  const sum = nums.reduce((a, b) => a + b, 0)
  const midSum = (filters.sumMin + filters.sumMax) / 2
  const sumFit = 1 - Math.min(1, Math.abs(sum - midSum) / Math.max(1, midSum))

  let score = hotScore * (0.5 + filters.hotBias * 2) + sumFit * 3 + uniqueDecades(nums) * 0.35
  score += uniqueEndings(nums) * 0.2 - pop * 0.9

  if (delayMap && delayMap.size > 0 && historyLen > 0) {
    const maxDelay = Math.max(1, ...delayMap.values())
    if (filters.strategies.includes('priorizar_atrasadas')) {
      const delayScore = nums.reduce((a, n) => a + (delayMap.get(n) ?? 0) / maxDelay, 0)
      score += delayScore * 2.2
    }
    if (filters.strategies.includes('evitar_atraso_extremo')) {
      const cut = Math.max(10, Math.ceil(historyLen * 0.7))
      const extremeHits = nums.filter((n) => (delayMap.get(n) ?? 0) >= cut).length
      score -= extremeHits * 1.6
    }
  }

  if (filters.strategies.includes('repetir_ultimo')) score += Math.min(3, lastHits) * 0.8
  if (filters.prizeFocus === 'min') score += uniqueDecades(nums) * 0.25
  if (filters.prizeFocus === 'jackpot') score += hotScore * 0.4

  return score
}

function generateOne(
  lotteryId: LotteryId,
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  lastDraw?: number[],
  delayMap?: Map<number, number>,
  historyLen = 0,
): number[] {
  const cfg = LOTTERIES[lotteryId]
  const pick = filters.quantity
  const fixed = [...new Set(filters.fixed)].filter((n) => n >= cfg.min && n <= cfg.max)
  const preferred = new Set(
    [...new Set(filters.selected)].filter((n) => n >= cfg.min && n <= cfg.max && !fixed.includes(n)),
  )
  const excluded = new Set(filters.excluded)

  if (filters.strategies.includes('evitar_ultimo') && lastDraw?.length) {
    for (const n of lastDraw) excluded.add(n)
  }

  if (fixed.length > pick) throw new Error('Mais números fixos do que a quantidade do jogo')

  const pool: number[] = []
  for (let n = cfg.min; n <= cfg.max; n++) {
    if (!excluded.has(n) && !fixed.includes(n)) pool.push(n)
  }

  let workingFixed = [...fixed]
  if (filters.strategies.includes('repetir_ultimo') && lastDraw?.length) {
    const needFromLast = Math.min(
      Math.max(1, Math.round(pick * 0.25)),
      lastDraw.length,
      pick - workingFixed.length,
    )
    const candidates = shuffle(
      lastDraw.filter((n) => !excluded.has(n) && !workingFixed.includes(n)),
    )
    workingFixed.push(...candidates.slice(0, needFromLast))
  }

  const need = pick - workingFixed.length
  if (pool.length < need) throw new Error('Poucos números disponíveis após exclusões/filtros')

  // selected = peso (+6.5), nunca trava o universo (Mega/Time precisam do board inteiro)
  const availablePool = pool.filter((n) => !workingFixed.includes(n))

  const useSum = cfg.filters.sumRange
  const useCons = cfg.filters.consecutive && !filters.strategies.includes('sem_consecutivos')
  const targetSum = useSum ? (filters.sumMin + filters.sumMax) / 2 : undefined
  const avoidPopular = filters.avoidPopular !== false

  let bestValid: number[] | null = null
  let bestScore = -Infinity

  for (let attempt = 0; attempt < 4000; attempt++) {
    const chosen = [...workingFixed]
    const available = [...availablePool]

    while (chosen.length < pick) {
      const remaining = pick - chosen.length
      const sumNow = chosen.reduce((a, b) => a + b, 0)
      const weights = buildWeights(
        available,
        frequencies,
        filters.hotBias,
        filters.strategies,
        lotteryId,
        cfg.min,
        cfg.max,
        lastDraw,
        preferred,
        targetSum,
        remaining,
        sumNow,
        delayMap,
        historyLen,
      )
      const n = weightedPick(available, weights)
      chosen.push(n)
      available.splice(available.indexOf(n), 1)
    }

    const sorted = [...chosen].sort((a, b) => a - b)
    if (!isValidGame(sorted, filters, lotteryId, cfg.min, cfg.max, useSum, useCons, lastDraw)) {
      continue
    }

    const score = gameQualityScore(sorted, filters, frequencies, lastDraw, delayMap, historyLen)
    if (score > bestScore) {
      bestScore = score
      bestValid = sorted
    }

    // Devolve o melhor amostrado (não o primeiro válido) — hot score importa em Mega/Time
    if (attempt > 40 && bestValid && (!avoidPopular || !isPopularPattern(bestValid))) {
      return bestValid
    }
    if (attempt > 200 && bestValid) return bestValid
  }

  if (bestValid) return bestValid

  // Última tentativa: relaxa só popularidade; nunca devolve jogo que falha filtros duros
  for (let attempt = 0; attempt < 1500; attempt++) {
    const chosen = [...workingFixed]
    const available = shuffle([...availablePool])
    while (chosen.length < pick && available.length) {
      chosen.push(available.pop()!)
    }
    const sorted = [...chosen].sort((a, b) => a - b)
    if (isValidGame(sorted, filters, lotteryId, cfg.min, cfg.max, useSum, useCons, lastDraw)) {
      return sorted
    }
  }

  throw new Error(
    'Não foi possível montar um jogo que respeite soma/estratégias. Afrouxe a soma ou menos filtros.',
  )
}

function generateSuperSete(
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  lastDraw?: number[],
  colStats?: SuperSeteColumnStat[],
  colUseCounts?: Map<number, number>[],
  useCoverage = true,
): number[] {
  const cols = [...(filters.columns ?? Array(7).fill(-1))]
  const columnPicks = filters.columnPicks
  const strategies = filters.strategies
  const used = new Set<number>()
  const wantPar = strategies.includes('supersete_pares') && !strategies.includes('supersete_impares')
  const wantImpar =
    strategies.includes('supersete_impares') && !strategies.includes('supersete_pares')
  const freqMap = new Map(frequencies?.map((f) => [f.number, f.count]) ?? [])

  return cols.map((c, idx) => {
    if (c >= 0 && c <= 9) {
      used.add(c)
      return c
    }

    const marked = columnPicks?.[idx]?.filter((d) => Number.isInteger(d) && d >= 0 && d <= 9)
    let pool =
      marked && marked.length > 0 ? [...new Set(marked)] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    if (strategies.includes('evitar_ultimo') && lastDraw?.[idx] !== undefined) {
      pool = pool.filter((d) => d !== lastDraw[idx])
    }
    if (wantPar) pool = pool.filter((d) => d % 2 === 0)
    if (wantImpar) pool = pool.filter((d) => d % 2 !== 0)
    if (strategies.includes('supersete_sem_rep')) pool = pool.filter((d) => !used.has(d))
    if (!pool.length) {
      pool =
        marked && marked.length > 0
          ? [...new Set(marked)]
          : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !used.has(d))
    }
    if (!pool.length) pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

    if (
      strategies.includes('repetir_ultimo') &&
      lastDraw?.[idx] !== undefined &&
      pool.includes(lastDraw[idx]) &&
      Math.random() < 0.4
    ) {
      const d = lastDraw[idx]
      used.add(d)
      return d
    }

    const colStat = colStats?.[idx]
    const hasColHistory = !!colStat && colStat.contests > 0
    const colCounts = hasColHistory ? colStat.counts : freqMap
    const maxColCount = Math.max(1, ...colCounts.values())
    const maxColDelay = hasColHistory ? Math.max(1, ...colStat.delays.values()) : 1
    const extremeCut = hasColHistory ? Math.max(10, Math.ceil(colStat.contests * 0.7)) : 10
    const colUses = colUseCounts?.[idx]

    const weights = new Map(
      pool.map((d) => {
        const freqNorm = (colCounts.get(d) ?? 0) / maxColCount
        let w = 1 + freqNorm * (0.8 + filters.hotBias * 3.5)
        if (hasColHistory) {
          const delay = colStat.delays.get(d) ?? 0
          if (strategies.includes('priorizar_atrasadas')) {
            w += (delay / maxColDelay) * 2.4
          }
          if (strategies.includes('evitar_atraso_extremo') && delay >= extremeCut) {
            w *= 0.35
          }
        }
        const uses = colUses?.get(d) ?? 0
        if (uses > 0) {
          w *= useCoverage ? Math.pow(0.7, uses) : Math.pow(0.88, uses)
        }
        return [d, Math.max(0.05, w)]
      }),
    )
    const d = weightedPick(pool, weights)
    used.add(d)
    return d
  })
}

/**
 * Escolhe a opção menos usada no lote; empate → maior peso histórico.
 * Assim um lote de k jogos cobre até k extras distintos, não o mesmo repetido.
 */
function pickDiverse<T>(
  options: T[],
  weight: (o: T) => number,
  used: Map<string, number>,
  key: (o: T) => string,
): T {
  let best = options[0]
  let bestUsed = Infinity
  let bestWeight = -Infinity
  for (const o of options) {
    const k = key(o)
    const u = used.get(k) ?? 0
    const w = weight(o)
    if (u < bestUsed || (u === bestUsed && w > bestWeight)) {
      best = o
      bestUsed = u
      bestWeight = w
    }
  }
  const k = key(best)
  used.set(k, (used.get(k) ?? 0) + 1)
  return best
}

function generateClovers(filters: GameFilters): number[] {
  const fixed = [...new Set(filters.clovers ?? [])].filter((n) => n >= 1 && n <= 6)
  if (fixed.length >= 2) return fixed.slice(0, 2).sort((a, b) => a - b)
  const pool = [1, 2, 3, 4, 5, 6].filter((n) => !fixed.includes(n))
  const rest = shuffle(pool).slice(0, 2 - fixed.length)
  return [...fixed, ...rest].sort((a, b) => a - b)
}

function buildWheelPool(
  lotteryId: LotteryId,
  filters: GameFilters,
  frequencies?: FrequencyStat[],
): number[] {
  const cfg = LOTTERIES[lotteryId]
  const pick = filters.quantity
  const want = suggestedWheelPoolSize(lotteryId, pick)
  const excluded = new Set(filters.excluded)
  const selected = filters.selected.filter((n) => !excluded.has(n))

  if (selected.length + filters.fixed.length >= pick) {
    const base = [...new Set([...filters.fixed, ...selected])]
    if (base.length >= want) return base.slice(0, want).sort((a, b) => a - b)
    const hot = (frequencies ?? [])
      .filter((f) => !excluded.has(f.number) && !base.includes(f.number))
      .map((f) => f.number)
    return [...base, ...hot].slice(0, want).sort((a, b) => a - b)
  }

  const hot = (frequencies ?? []).map((f) => f.number)
  const pool: number[] = [...filters.fixed]
  for (const n of [...selected, ...hot]) {
    if (!excluded.has(n) && !pool.includes(n)) pool.push(n)
    if (pool.length >= want) break
  }
  for (let n = cfg.min; n <= cfg.max && pool.length < want; n++) {
    if (!excluded.has(n) && !pool.includes(n)) pool.push(n)
  }
  return pool.sort((a, b) => a - b)
}

export function generateGames(
  lotteryId: LotteryId,
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  targetContest?: number,
  history?: ContestResult[],
): GeneratedGame[] {
  const games: GeneratedGame[] = []
  const count = Math.max(1, Math.min(20, filters.gamesCount))
  const batchId = `batch-${lotteryId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const sortedHistory = [...(history ?? [])].sort((a, b) => b.concurso - a.concurso)
  const cfg = LOTTERIES[lotteryId]
  const lastDraw =
    lotteryId === 'duplasena' && sortedHistory[0]
      ? [...new Set([...(sortedHistory[0].dezenas ?? []), ...(sortedHistory[0].dezenas2 ?? [])])]
      : sortedHistory[0]?.dezenas
  const delayMap =
    sortedHistory.length > 0
      ? buildDelayMap(lotteryId, sortedHistory, cfg.min, cfg.max)
      : undefined
  const superSeteColStats =
    lotteryId === 'supersete' && sortedHistory.length > 0
      ? calcSuperSeteColumnStats(sortedHistory)
      : undefined
  const seen = new Set<string>()
  const histWindow = filters.strategies.includes('anti_historico') ? 80 : 8
  const recentTickets = new Set<string>()
  for (const c of sortedHistory.slice(0, histWindow)) {
    if (c.dezenas?.length) {
      recentTickets.add([...c.dezenas].sort((a, b) => a - b).join('-'))
    }
    if (lotteryId === 'duplasena' && c.dezenas2?.length) {
      recentTickets.add([...c.dezenas2].sort((a, b) => a - b).join('-'))
    }
  }
  const useCoverage = filters.coverage !== false
  const useWheel = !!filters.useWheel && lotteryId !== 'supersete' && lotteryId !== 'lotomania'
  const avoidPopular = filters.avoidPopular !== false
  const minHits = Math.min(...cfg.prizeTiers.map((t) => t.hits).filter((h) => h > 0))
  const useSum = cfg.filters.sumRange
  const useCons = cfg.filters.consecutive && !filters.strategies.includes('sem_consecutivos')
  const coverTarget =
    filters.prizeFocus === 'jackpot'
      ? Math.max(minHits, cfg.coverHitsDefault ?? minHits)
      : (cfg.coverHitsDefault ?? minHits)

  // Extras (time / mês / trevos) variam entre os jogos do lote
  const extraUse = {
    team: new Map<string, number>(),
    month: new Map<string, number>(),
    clover: new Map<string, number>(),
  }

  let wheelGames: number[][] | null = null
  if (useWheel) {
    const pool = buildWheelPool(lotteryId, filters, frequencies)
    // Fechamento já respeita filtros duros durante a busca: cada jogo do roda
    // entra no lote com a cobertura calculada (não é descartado depois).
    wheelGames = buildCoveringWheel({
      pool,
      pick: filters.quantity,
      gamesCount: count,
      coverHits: coverTarget,
      avoidPopular,
      fixed: filters.fixed,
      accept: (g) =>
        isValidGame(g, filters, lotteryId, cfg.min, cfg.max, useSum, useCons, lastDraw),
    })
  }

  for (let i = 0; i < count; i++) {
    let numbers: number[] | null = null
    const extra: GeneratedGame['extra'] = {}
    let attempts = 0

    while (attempts < 20 && !numbers) {
      attempts++
      let candidate: number[]
      let fromWheel = false

      if (lotteryId === 'supersete') {
        const colUseCounts = Array.from({ length: 7 }, () => new Map<number, number>())
        for (const g of games) {
          g.numbers.forEach((d, col) => {
            if (col < 7) colUseCounts[col].set(d, (colUseCounts[col].get(d) ?? 0) + 1)
          })
        }
        candidate = generateSuperSete(
          filters,
          frequencies,
          lastDraw,
          superSeteColStats,
          colUseCounts,
          useCoverage,
        )
      } else if (wheelGames?.[i] && attempts === 1) {
        candidate = wheelGames[i]
        fromWheel = true
      } else {
        const used = games.flatMap((g) => g.numbers)
        const useCounts = new Map<number, number>()
        for (const n of used) useCounts.set(n, (useCounts.get(n) ?? 0) + 1)
        // Decaimento relativo: count*0.75^uses (não zera quente na Mega com uses*5)
        const adjustedFreq = frequencies?.map((f) => {
          const uses = useCounts.get(f.number) ?? 0
          const decay = useCoverage ? Math.pow(0.75, uses) : Math.pow(0.88, uses)
          return { ...f, count: Math.max(0, f.count * decay) }
        })
        candidate = generateOne(
          lotteryId,
          filters,
          adjustedFreq ?? frequencies,
          lastDraw,
          delayMap,
          sortedHistory.length,
        )
      }

      const key = candidate.join('-')
      if (seen.has(key) || recentTickets.has(key)) continue

      if (lotteryId !== 'supersete') {
        if (
          !isValidGame(candidate, filters, lotteryId, cfg.min, cfg.max, useSum, useCons, lastDraw)
        ) {
          continue
        }
        // Jogo do fechamento já é diversificado pela cobertura: não re-filtra por overlap
        if (!fromWheel) {
          if (useCoverage && games.length) {
            const overlap = avgOverlapWith(
              candidate,
              games.map((g) => g.numbers),
            )
            if (overlap > 0.5 && attempts < 12) continue
          }
          if (avoidPopular && isPopularPattern(candidate) && attempts < 10) continue
        }
      }

      numbers = candidate
    }

    if (!numbers) {
      // Garante saída válida mesmo se cobertura/popular recusarem tudo
      numbers =
        lotteryId === 'supersete'
          ? generateSuperSete(filters, frequencies, lastDraw, superSeteColStats, undefined, useCoverage)
          : generateOne(lotteryId, filters, frequencies, lastDraw, delayMap, sortedHistory.length)
    }

    seen.add(numbers.join('-'))

    if (lotteryId === 'supersete') extra.columns = numbers
    if (lotteryId === 'timemania') {
      if (filters.team) {
        extra.team = filters.team
      } else {
        const counts = new Map<string, number>()
        for (const c of sortedHistory.slice(0, 60)) {
          if (c.timeCoracao) counts.set(c.timeCoracao, (counts.get(c.timeCoracao) ?? 0) + 1)
        }
        extra.team = pickDiverse(
          shuffle([...TEAMS]),
          (t) => counts.get(t) ?? 0,
          extraUse.team,
          (t) => t,
        )
      }
    }
    if (lotteryId === 'diadesorte') {
      if (filters.month) {
        extra.month = filters.month
      } else {
        const counts = new Map<string, number>()
        for (const c of sortedHistory.slice(0, 60)) {
          if (c.mesSorte) counts.set(c.mesSorte, (counts.get(c.mesSorte) ?? 0) + 1)
        }
        extra.month = pickDiverse(
          shuffle([...MONTHS]),
          (m) => counts.get(m) ?? 0,
          extraUse.month,
          (m) => m,
        )
      }
    }
    if (lotteryId === 'maismilionaria') {
      if (filters.clovers?.length) {
        extra.clovers = generateClovers(filters)
      } else {
        // Pares de trevos: prioriza os mais frequentes e varia entre os jogos do lote
        const counts = new Map<number, number>()
        for (const c of sortedHistory.slice(0, 60)) {
          for (const t of c.trevos ?? []) counts.set(t, (counts.get(t) ?? 0) + 1)
        }
        const pairs: number[][] = []
        for (let a = 1; a <= 6; a++) for (let b = a + 1; b <= 6; b++) pairs.push([a, b])
        extra.clovers = pickDiverse(
          shuffle(pairs),
          (p) => (counts.get(p[0]) ?? 0) + (counts.get(p[1]) ?? 0),
          extraUse.clover,
          (p) => p.join('-'),
        )
      }
    }

    const strategyTags = buildStrategyTags(filters)
    games.push({
      id: `${lotteryId}-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}`,
      lotteryId,
      numbers,
      extra,
      batchId,
      createdAt: new Date().toISOString(),
      targetContest,
      strategyTags,
      analysis: analyzeGame(lotteryId, numbers, filters, frequencies, sortedHistory),
    })
  }

  const batchOdds = calcBatchPrizeOdds(games)
  if (batchOdds) {
    for (const g of games) g.batchOdds = batchOdds
  }

  return attachReasonsToGames(lotteryId, games, filters, frequencies, sortedHistory)
}

function buildStrategyTags(filters: {
  coverage?: boolean
  useWheel?: boolean
  avoidPopular?: boolean
  hotBias?: number
  prizeFocus?: string
  strategies?: string[]
  selected?: number[]
}): string[] {
  const tags: string[] = []
  if (filters.coverage !== false) tags.push('cobertura')
  if (filters.useWheel) tags.push('roda')
  if (filters.avoidPopular !== false) tags.push('anti-popular')
  if ((filters.hotBias ?? 0) >= 0.4) tags.push('quente')
  if (filters.prizeFocus) tags.push(`foco:${filters.prizeFocus}`)
  if (filters.selected?.length) tags.push('pool')
  for (const s of filters.strategies ?? []) tags.push(s)
  return [...new Set(tags)]
}
