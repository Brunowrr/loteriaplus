import type { LotteryId } from '../types/lottery'
import { LOTTERIES } from './lotteries'
import { combinations } from '../services/math'

/**
 * Preço da aposta simples (mínima) — Caixa, vigência pós-reajuste 2025.
 * Não alterar sem comprovação oficial da Caixa.
 */
export const BASE_TICKET_PRICE: Record<LotteryId, number> = {
  megasena: 6,
  lotofacil: 3.5,
  quina: 3,
  lotomania: 3,
  timemania: 3.5,
  diadesorte: 2.5,
  duplasena: 3,
  supersete: 3,
  maismilionaria: 6,
}

/** Modalidades com preço fixo (não escalam com C(pick, min)). */
const FIXED_PRICE: ReadonlySet<LotteryId> = new Set([
  'lotomania',
  'timemania',
  'supersete',
])

function clampPick(lotteryId: LotteryId, pick: number): number {
  const cfg = LOTTERIES[lotteryId]
  const lo = cfg.pickMin ?? cfg.pick
  const hi = cfg.pickMax ?? cfg.pick
  if (!Number.isFinite(pick)) return lo
  return Math.max(lo, Math.min(hi, Math.trunc(pick)))
}

/**
 * Custo de 1 cartela com `pick` dezenas.
 * Apostas múltiplas = C(pick, aposta_mínima) × preço simples (exceto modalidades fixas).
 * +Milionária: só a parte das dezenas (trevos extras não encarecem neste app).
 * Nunca retorna negativo / NaN.
 */
export function ticketUnitPrice(lotteryId: LotteryId, pick: number): number {
  const cfg = LOTTERIES[lotteryId]
  const base = BASE_TICKET_PRICE[lotteryId]
  if (!Number.isFinite(base) || base <= 0) return 0

  const p = clampPick(lotteryId, pick)

  if (FIXED_PRICE.has(lotteryId)) {
    return base
  }

  const simplePick = cfg.pick
  if (p <= simplePick) return base

  const combos = combinations(p, simplePick)
  if (!Number.isFinite(combos) || combos <= 0) return base

  const total = combos * base
  return Number.isFinite(total) && total > 0 ? total : 0
}

export function batchCost(lotteryId: LotteryId, pick: number, gamesCount: number): number {
  const n = Number.isFinite(gamesCount) ? Math.max(0, Math.trunc(gamesCount)) : 0
  if (n <= 0) return 0
  const unit = ticketUnitPrice(lotteryId, pick)
  const total = unit * n
  return Number.isFinite(total) && total >= 0 ? total : 0
}

export function formatBRL(value: number): string {
  const v = Number.isFinite(value) ? value : 0
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
