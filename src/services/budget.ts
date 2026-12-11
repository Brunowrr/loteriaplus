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

function scorePlan(
  focus: PrizeFocus,
  anyPrize: number,
  minTier: number,
  jackpot: number,
  totalCost: number,
  budget: number,
): number {
  const efficiency = budget > 0 ? 1 - Math.abs(budget - totalCost) / budget * 0.15 : 1
  if (focus === 'min') return minTier * 1000 + anyPrize * 100 + efficiency
  if (focus === 'jackpot') return jackpot * 1e9 + anyPrize * 10 + efficiency
  return anyPrize * 1000 + minTier * 200 + jackpot * 1e6 + efficiency
}

/**
 * Dentro do orçamento, escolhe (dezenas × qtd. jogos) que maximiza a chance
 * conforme o foco (faixa mínima / equilibrado / jackpot).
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

  // Limita busca: cartelas muito caras raramente vencem “muitos jogos baratos” no modo mín.
  const pickHi =
    focus === 'jackpot'
      ? pickMax
      : Math.min(pickMax, pickMin + (lotteryId === 'lotofacil' ? 1 : 3))

  for (let pick = pickMin; pick <= pickHi; pick++) {
    const unit = ticketUnitPrice(lotteryId, pick)
    if (unit <= 0 || unit > money) continue
    const maxGames = Math.min(20, Math.floor(money / unit))
    for (let games = 1; games <= maxGames; games++) {
      const totalCost = batchCost(lotteryId, pick, games)
      if (totalCost > money + 1e-9) continue
      const odds = calcPrizeOdds(lotteryId, pick, games)
      // faixa mínima = tier de menor hits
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
  }

  return best
}
