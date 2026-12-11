import type { LotteryId } from '../types/lottery'
import { LOTTERIES } from './lotteries'
import { combinations } from '../services/math'

/** Preço da aposta simples (mínima) — Caixa, vigência pós-reajuste 2025. */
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

/**
 * Custo de 1 cartela com `pick` dezenas.
 * Apostas múltiplas = C(pick, aposta_mínima) × preço simples (exceto modalidades fixas).
 */
export function ticketUnitPrice(lotteryId: LotteryId, pick: number): number {
  const cfg = LOTTERIES[lotteryId]
  const base = BASE_TICKET_PRICE[lotteryId]
  const p = Math.max(cfg.pickMin ?? cfg.pick, Math.min(cfg.pickMax ?? cfg.pick, pick))

  if (
    lotteryId === 'lotomania' ||
    lotteryId === 'timemania' ||
    lotteryId === 'supersete'
  ) {
    return base
  }

  // +Milionária: trevos à parte — cobramos só a parte das dezenas
  const simplePick = cfg.pick
  if (p <= simplePick) return base
  return combinations(p, simplePick) * base
}

export function batchCost(lotteryId: LotteryId, pick: number, gamesCount: number): number {
  return ticketUnitPrice(lotteryId, pick) * Math.max(1, gamesCount)
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
