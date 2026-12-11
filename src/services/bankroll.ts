import { ticketUnitPrice } from '../data/pricing'
import type { GeneratedGame } from '../types/lottery'
import { loadBankroll, saveBankroll, type BankrollSettings } from './storage'

export function currentMonthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function ensureBankrollMonth(settings?: BankrollSettings | null): BankrollSettings {
  const cur = settings ?? loadBankroll()
  const month = currentMonthKey()
  if (cur.monthKey === month) return cur
  const next = { ...cur, monthKey: month }
  saveBankroll(next)
  return next
}

export function gameCost(g: GeneratedGame): number {
  return ticketUnitPrice(g.lotteryId, g.numbers.length)
}

export type RoiSnapshot = {
  monthKey: string
  monthlyBudget: number
  perContestCap: number
  spent: number
  won: number
  balance: number
  remaining: number
  purchasedCount: number
  prizedCount: number
  overBudget: boolean
  /** Gasto já feito neste concurso (ids do grupo) */
  contestSpent: number
}

export function calcRoi(
  games: GeneratedGame[],
  settings?: BankrollSettings | null,
  contestGameIds?: string[],
): RoiSnapshot {
  const bank = ensureBankrollMonth(settings)
  const monthPrefix = bank.monthKey
  const inMonth = (iso?: string) => (iso ? iso.slice(0, 7) === monthPrefix : false)

  const purchased = games.filter((g) => g.purchased && inMonth(g.purchasedAt ?? g.createdAt))
  const spent = purchased.reduce((s, g) => s + gameCost(g), 0)
  const won = games
    .filter((g) => g.prized && g.prizeAmount != null && inMonth(g.purchasedAt ?? g.createdAt))
    .reduce((s, g) => s + (g.prizeAmount ?? 0), 0)

  const idSet = contestGameIds ? new Set(contestGameIds) : null
  const contestSpent = idSet
    ? games.filter((g) => idSet.has(g.id) && g.purchased).reduce((s, g) => s + gameCost(g), 0)
    : 0

  const remaining = Math.max(0, bank.monthlyBudget - spent)
  return {
    monthKey: bank.monthKey,
    monthlyBudget: bank.monthlyBudget,
    perContestCap: bank.perContestCap,
    spent,
    won,
    balance: won - spent,
    remaining,
    purchasedCount: purchased.length,
    prizedCount: games.filter((g) => g.prized && (g.prizeAmount ?? 0) > 0).length,
    overBudget: spent > bank.monthlyBudget + 0.01,
    contestSpent,
  }
}

/** Quanto ainda pode gastar neste concurso sem estourar teto nem banca. */
export function remainingForContest(roi: RoiSnapshot): number {
  const leftCap = Math.max(0, roi.perContestCap - roi.contestSpent)
  return Math.min(roi.remaining, leftCap)
}
