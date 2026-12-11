import { LOTTERIES } from '../data/lotteries'
import { batchCost, formatBRL, ticketUnitPrice } from '../data/pricing'
import type { LotteryId, PrizeFocus } from '../types/lottery'
import { calcPrizeOdds } from './probability'

export type { PrizeFocus }

export type BudgetPlan = {
  pick: number
  gamesCount: number
  unitPrice: number
  totalCost: number
  leftover: number
  anyPrize: number
  minTierChance: number
  jackpotChance: number
  focus: PrizeFocus
  label: string
}

/** Interpreta valor digitado em pt-BR (1.000,50) ou simples (1000 / 1000.5). */
export function parseMoneyBR(raw: string): number {
  const t = raw.trim()
  if (!t) return 0

  const hasComma = t.includes(',')
  const cleaned = t.replace(/[^\d.,]/g, '')
  if (!cleaned) return 0

  if (hasComma) {
    // 1.000,50 → 1000.50
    const n = Number(cleaned.replace(/\./g, '').replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  }

  const parts = cleaned.split('.')
  if (parts.length > 2) {
    // 1.000.000
    const n = Number(parts.join(''))
    return Number.isFinite(n) ? n : 0
  }

  if (parts.length === 2) {
    const [left, right] = parts
    // 1.000 → milheiro BR; 10.5 → decimal
    if (right.length === 3 && left.length >= 1) {
      const n = Number(left + right)
      return Number.isFinite(n) ? n : 0
    }
    const n = Number(`${left}.${right}`)
    return Number.isFinite(n) ? n : 0
  }

  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

/** Exibe valor no campo (1.000,00). */
export function formatMoneyInput(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ''
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function scorePlan(
  focus: PrizeFocus,
  anyPrize: number,
  minTier: number,
  jackpot: number,
  totalCost: number,
  budget: number,
): number {
  const efficiency = budget > 0 ? 1 - (Math.abs(budget - totalCost) / budget) * 0.15 : 1
  if (focus === 'min') return minTier * 1000 + anyPrize * 100 + efficiency
  if (focus === 'jackpot') return jackpot * 1e9 + anyPrize * 10 + efficiency
  return anyPrize * 1000 + minTier * 200 + jackpot * 1e6 + efficiency
}

/**
 * Dentro do orçamento, escolhe (dezenas × qtd. jogos) que maximiza a chance
 * conforme o foco (faixa mínima / equilibrado / jackpot).
 * Usa o máximo de jogos que cabem no valor — sem teto artificial.
 */
export function planPrizeBudget(
  lotteryId: LotteryId,
  budget: number,
  focus: PrizeFocus = 'min',
): BudgetPlan | null {
  const cfg = LOTTERIES[lotteryId]
  const pickMin = cfg.pickMin ?? cfg.pick
  const pickMax = cfg.pickMax ?? cfg.pick
  const money = Math.max(0, budget)
  if (money < ticketUnitPrice(lotteryId, pickMin)) return null

  let best: BudgetPlan | null = null
  let bestScore = -Infinity

  // Jackpot: permite cartelas maiores; demais: poucos steps acima do simples
  const pickHi =
    focus === 'jackpot'
      ? pickMax
      : Math.min(pickMax, pickMin + (lotteryId === 'lotofacil' ? 1 : 3))

  for (let pick = pickMin; pick <= pickHi; pick++) {
    const unit = ticketUnitPrice(lotteryId, pick)
    if (unit <= 0 || unit > money) continue

    // Mais jogos da mesma cartela sempre sobe a chance → enche o orçamento
    const games = Math.floor(money / unit)
    if (games < 1) continue

    const totalCost = batchCost(lotteryId, pick, games)
    if (totalCost > money + 1e-9) continue

    const odds = calcPrizeOdds(lotteryId, pick, games)
    const minHits = Math.min(...odds.tiers.map((t) => t.hits))
    const minTierChance = odds.tiers.find((t) => t.hits === minHits)?.chanceN ?? odds.anyPrizeN
    const sc = scorePlan(focus, odds.anyPrizeN, minTierChance, odds.jackpotN, totalCost, money)
    if (sc > bestScore) {
      bestScore = sc
      const focusLabel =
        focus === 'min' ? 'faixa mínima' : focus === 'jackpot' ? 'prêmio máximo' : 'equilíbrio'
      best = {
        pick,
        gamesCount: games,
        unitPrice: unit,
        totalCost,
        leftover: money - totalCost,
        anyPrize: odds.anyPrizeN,
        minTierChance,
        jackpotChance: odds.jackpotN,
        focus,
        label: `${games}×${pick} dez. · ${formatBRL(totalCost)} · mira ${focusLabel}`,
      }
    }
  }

  return best
}
