import { LOTTERIES } from '../data/lotteries'
import { STRATEGY_DEFS } from '../data/strategyFilters'
import type { ContestResult, FrequencyStat, GameFilters, GeneratedGame, LotteryId } from '../types/lottery'
import { padNumber } from './math'
import { popularityScore } from './popularity'

/** Motivos legíveis de por que o jogo ficou assim. */
export function explainGame(
  lotteryId: LotteryId,
  numbers: number[],
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  history?: ContestResult[],
  batchOverlapAvg?: number,
): string[] {
  const cfg = LOTTERIES[lotteryId]
  const zp = cfg.zeroPad
  const reasons: string[] = []
  const sortedHist = [...(history ?? [])].sort((a, b) => b.concurso - a.concurso)
  const last = sortedHist[0]?.dezenas ?? []
  const lastSet = new Set(last)
  const freqMap = new Map(frequencies?.map((f) => [f.number, f.count]) ?? [])
  const topHot = new Set((frequencies ?? []).slice(0, 12).map((f) => f.number))

  const sum = numbers.reduce((a, b) => a + b, 0)
  const even = numbers.filter((n) => n % 2 === 0).length
  const fromLast = numbers.filter((n) => lastSet.has(n))
  const fromHot = numbers.filter((n) => topHot.has(n))
  const fromPool = numbers.filter(
    (n) => filters.selected.includes(n) || filters.fixed.includes(n),
  )
  const fixedHit = filters.fixed.filter((n) => numbers.includes(n))

  if (fixedHit.length) {
    reasons.push(`Fixos incluídos: ${fixedHit.map((n) => padNumber(n, zp)).join(' · ')}`)
  }
  if (fromPool.length && fromPool.length !== fixedHit.length) {
    reasons.push(
      `${fromPool.length} dezena(s) vieram do seu pool no volante`,
    )
  }
  if (fromHot.length) {
    reasons.push(
      `${fromHot.length} entre as mais frequentes do histórico: ${fromHot
        .slice(0, 8)
        .map((n) => padNumber(n, zp))
        .join(' · ')}`,
    )
  }
  if (fromLast.length && last.length) {
    reasons.push(
      `${fromLast.length} repetiram o concurso ${sortedHist[0]?.concurso ?? 'anterior'}: ${fromLast
        .map((n) => padNumber(n, zp))
        .join(' · ')}`,
    )
  }
  if (cfg.filters.sumRange) {
    const mid = (filters.sumMin + filters.sumMax) / 2
    const fit =
      sum >= filters.sumMin && sum <= filters.sumMax
        ? 'dentro da faixa histórica'
        : 'fora da faixa (revisar filtros)'
    reasons.push(`Soma ${sum} (alvo ~${Math.round(mid)}, faixa ${filters.sumMin}–${filters.sumMax}) · ${fit}`)
  }
  reasons.push(`${even} pares · ${numbers.length - even} ímpares · modo ${filters.evenOdd}`)

  for (const s of filters.strategies ?? []) {
    const def = STRATEGY_DEFS[s]
    if (def) reasons.push(`Estratégia ativa: ${def.label}`)
  }

  if (filters.hotBias > 0) {
    const avgFreq =
      numbers.reduce((a, n) => a + (freqMap.get(n) ?? 0), 0) / Math.max(1, numbers.length)
    reasons.push(
      `Peso histórico ${Math.round(filters.hotBias * 100)}% · média de aparições ~${avgFreq.toFixed(1)}`,
    )
  }

  if (batchOverlapAvg != null && batchOverlapAvg >= 0) {
    reasons.push(
      batchOverlapAvg < 0.35
        ? `Baixa sobreposição com o restante do lote (${(batchOverlapAvg * 100).toFixed(0)}%)`
        : `Sobreposição média no lote ${(batchOverlapAvg * 100).toFixed(0)}%`,
    )
  }

  const pop = popularityScore(numbers)
  if (filters.avoidPopular !== false) {
    reasons.push(
      pop < 4
        ? 'Padrão pouco óbvio (anti-popular)'
        : 'Ainda tem traços de padrão comum no volante',
    )
  }

  if (filters.prizeFocus === 'min') reasons.push('Montagem mirando faixa mínima de premiação')
  if (filters.prizeFocus === 'jackpot') reasons.push('Montagem inclinada ao prêmio máximo')
  if (filters.useWheel) reasons.push('Gerado com diversificação tipo roda no pool')

  return reasons.slice(0, 10)
}

export function attachReasonsToGames(
  lotteryId: LotteryId,
  games: GeneratedGame[],
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  history?: ContestResult[],
): GeneratedGame[] {
  return games.map((g, idx) => {
    const others = games.filter((_, i) => i !== idx).map((x) => x.numbers)
    let overlap = 0
    if (others.length) {
      const set = new Set(g.numbers)
      overlap =
        others.reduce((acc, o) => {
          let inter = 0
          for (const n of o) if (set.has(n)) inter++
          const uni = new Set([...g.numbers, ...o]).size
          return acc + (uni ? inter / uni : 0)
        }, 0) / others.length
    }
    const reasons = explainGame(lotteryId, g.numbers, filters, frequencies, history, overlap)
    return {
      ...g,
      analysis: g.analysis
        ? { ...g.analysis, reasons }
        : undefined,
    }
  })
}
