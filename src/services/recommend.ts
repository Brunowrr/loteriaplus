import { LOTTERIES } from '../data/lotteries'
import {
  isMoldura,
  isPrime,
  midPoint,
  numberMatchesStrategy,
  recommendedFiltersFor,
} from '../data/strategyFilters'
import type {
  ContestResult,
  FrequencyStat,
  GameFilters,
  LotteryId,
} from '../types/lottery'
import { calcSumRangeFromHistory } from './sumHistory'

function lastDrawNumbers(history?: ContestResult[]): number[] {
  if (!history?.length) return []
  const latest = [...history].sort((a, b) => b.concurso - a.concurso)[0]
  return latest?.dezenas ?? []
}

/**
 * Monta pool recomendado: quentes + eco do último concurso + alinhamento aos filtros.
 * O tamanho fica acima da quantidade do jogo para o gerador escolher com folga.
 */
export function buildRecommendedPool(
  lotteryId: LotteryId,
  filters: GameFilters,
  frequencies: FrequencyStat[],
  history?: ContestResult[],
): number[] {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'supersete') return []

  const pick = filters.quantity
  const poolSize = Math.min(
    cfg.max - cfg.min + 1,
    Math.max(pick + 4, Math.round(pick * 1.8)),
  )

  const last = lastDrawNumbers(history)
  const lastSet = new Set(last)
  const excluded = new Set(filters.excluded)
  const fixed = new Set(filters.fixed)
  const freqMap = new Map(frequencies.map((f) => [f.number, f.count]))
  const maxCount = Math.max(1, ...frequencies.map((f) => f.count), 1)
  const mid = midPoint(cfg.min, cfg.max)
  const strategies = filters.strategies ?? []

  // Quantos repetir do último: ~20–30% do jogo, típico em loterias BR
  const repeatBudget = Math.min(
    last.length,
    Math.max(1, Math.round(pick * (lotteryId === 'lotofacil' || lotteryId === 'lotomania' ? 0.3 : 0.25))),
  )

  const scored: { n: number; score: number }[] = []
  for (let n = cfg.min; n <= cfg.max; n++) {
    if (excluded.has(n) || fixed.has(n)) continue

    let score = 1
    const freq = (freqMap.get(n) ?? 0) / maxCount
    score += freq * 4.2

    if (lastSet.has(n)) score += 2.8

    // leve preferência por “meio quente” (não só os #1)
    if (freq >= 0.45 && freq <= 0.9) score += 0.8

    for (const s of strategies) {
      if (numberMatchesStrategy(n, s, cfg.min, cfg.max, lotteryId, last)) {
        score += 1.4
      }
    }

    if (strategies.includes('pares') && n % 2 === 0) score += 0.6
    if (strategies.includes('moldura') && isMoldura(n, cfg.min, cfg.max, lotteryId)) score += 0.7
    if (strategies.includes('primos') && isPrime(n)) score += 0.5
    if (strategies.includes('baixos') && n <= mid) score += 0.4
    if (strategies.includes('altos') && n > mid) score += 0.4

    // evita extremos frios demais
    if (freq === 0 && frequencies.length > 3) score *= 0.55

    scored.push({ n, score })
  }

  scored.sort((a, b) => b.score - a.score || a.n - b.n)

  const chosen = new Set<number>()

  // 1) garante eco do concurso anterior entre os mais fortes dele
  const lastRanked = last
    .filter((n) => !excluded.has(n) && !fixed.has(n))
    .map((n) => ({ n, score: scored.find((s) => s.n === n)?.score ?? 0 }))
    .sort((a, b) => b.score - a.score)
  for (const item of lastRanked.slice(0, repeatBudget)) {
    chosen.add(item.n)
  }

  // 2) completa com melhores scores (quentes + filtros)
  for (const item of scored) {
    if (chosen.size >= poolSize) break
    chosen.add(item.n)
  }

  return [...chosen].sort((a, b) => a - b)
}

export function applyRecommendedSelection(
  lotteryId: LotteryId,
  current: GameFilters,
  frequencies: FrequencyStat[],
  history?: ContestResult[],
): { filters: GameFilters; summary: string } {
  const patch = recommendedFiltersFor(lotteryId)
  const next: GameFilters = {
    ...current,
    ...patch,
    fixed: current.fixed,
    excluded: current.excluded,
    quantity: current.quantity,
    gamesCount: current.gamesCount,
    team: current.team,
    month: current.month,
    clovers: current.clovers,
    columns: current.columns,
  }

  const sumRange = calcSumRangeFromHistory(lotteryId, history ?? [], next.quantity)
  if (sumRange) {
    next.sumMin = sumRange.sumMin
    next.sumMax = sumRange.sumMax
  }

  const pool = buildRecommendedPool(lotteryId, next, frequencies, history)
  // Mantém fixos; troca só o pool selecionado
  next.selected = pool.filter((n) => !current.fixed.includes(n) && !current.excluded.includes(n))

  const last = lastDrawNumbers(history)
  const fromLast = next.selected.filter((n) => last.includes(n)).length
  const hotTop = frequencies.slice(0, 8).map((f) => f.number)
  const fromHot = next.selected.filter((n) => hotTop.includes(n)).length

  const parts = [`${next.selected.length} no pool`]
  if (fromLast) parts.push(`${fromLast} do último concurso`)
  if (fromHot) parts.push(`${fromHot} entre os mais quentes`)
  if (sumRange) parts.push(`soma ${sumRange.sumMin}–${sumRange.sumMax} (hist.)`)
  parts.push(`gera ${next.quantity}`)

  return { filters: next, summary: parts.join(' · ') }
}
