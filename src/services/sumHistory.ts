import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, LotteryId } from '../types/lottery'

export type HistoricalSumRange = {
  sumMin: number
  sumMax: number
  avg: number
  histMin: number
  histMax: number
  samples: number
  drawSize: number
}

/**
 * Faixa de soma com base nos concursos: percentis ~8–92% das somas sorteadas,
 * escalada para a qtd. de dezenas da cartela atual.
 */
export function calcSumRangeFromHistory(
  lotteryId: LotteryId,
  history: ContestResult[],
  quantity: number,
): HistoricalSumRange | null {
  if (lotteryId === 'supersete' || !history.length) return null

  const cfg = LOTTERIES[lotteryId]
  const rows: { sum: number; len: number }[] = []
  for (const c of history) {
    const drawSets =
      lotteryId === 'duplasena' ? [c.dezenas, c.dezenas2] : [c.dezenas]
    for (const dez of drawSets) {
      if (!dez?.length) continue
      const sum = dez.reduce((a, b) => a + b, 0)
      if (sum > 0) rows.push({ sum, len: dez.length })
    }
  }

  if (rows.length < 3) return null

  const sums = rows.map((r) => r.sum).sort((a, b) => a - b)
  const drawSize = Math.round(rows.reduce((a, r) => a + r.len, 0) / rows.length) || cfg.pick
  const histMin = sums[0]
  const histMax = sums[sums.length - 1]
  const lo = sums[Math.max(0, Math.floor((sums.length - 1) * 0.08))]
  const hi = sums[Math.min(sums.length - 1, Math.ceil((sums.length - 1) * 0.92))]
  const avg = sums.reduce((a, b) => a + b, 0) / sums.length

  const pick = Math.max(cfg.pickMin ?? cfg.pick, Math.min(cfg.pickMax ?? cfg.pick, quantity))
  const scale = pick / Math.max(1, drawSize)

  const absMin = cfg.min * pick
  const absMax = cfg.max * pick

  const sumMin = Math.max(absMin, Math.round(lo * scale))
  const sumMax = Math.min(absMax, Math.max(sumMin + 1, Math.round(hi * scale)))

  return {
    sumMin,
    sumMax,
    avg: Math.round(avg * scale),
    histMin,
    histMax,
    samples: rows.length,
    drawSize,
  }
}

/** Fallback sem histórico (faixa ampla em torno da média teórica). */
export function fallbackSumRange(lotteryId: LotteryId, quantity: number) {
  const cfg = LOTTERIES[lotteryId]
  const pick = Math.max(cfg.pickMin ?? cfg.pick, Math.min(cfg.pickMax ?? cfg.pick, quantity))
  const mid = Math.round(((cfg.min + cfg.max) * pick) / 2)
  const pad = Math.round(mid * (lotteryId === 'lotomania' ? 0.22 : 0.28))
  return {
    sumMin: Math.max(cfg.min * pick, mid - pad),
    sumMax: Math.min(cfg.max * pick, mid + pad),
  }
}
