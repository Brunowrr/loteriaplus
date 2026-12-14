import { LOTTERIES } from '../data/lotteries'
import type { GameFilters, LotteryId } from '../types/lottery'
import { BASE_TICKET_PRICE, formatBRL, ticketUnitPrice } from '../data/pricing'

/** Super Sete: 7 colunas · dígitos 0–9 · máx. 3 por coluna (regra Caixa). */
export const SUPERSETE_COLUMNS = 7
export const SUPERSETE_DIGIT_MIN = 0
export const SUPERSETE_DIGIT_MAX = 9
export const SUPERSETE_MAX_PER_COLUMN = 3

export function emptyColumnPicks(): number[][] {
  return Array.from({ length: SUPERSETE_COLUMNS }, () => [])
}

export function normalizeColumnPicks(picks?: number[][] | null): number[][] {
  const base = emptyColumnPicks()
  if (!picks) return base
  for (let i = 0; i < SUPERSETE_COLUMNS; i++) {
    const raw = picks[i] ?? []
    const uniq = [...new Set(raw.filter((d) => Number.isInteger(d) && d >= 0 && d <= 9))]
      .sort((a, b) => a - b)
      .slice(0, SUPERSETE_MAX_PER_COLUMN)
    base[i] = uniq
  }
  return base
}

/** Espelha picks → columns legado (−1 livre, dígito se exatamente 1). */
export function columnsFromPicks(picks: number[][]): number[] {
  return normalizeColumnPicks(picks).map((col) => (col.length === 1 ? col[0]! : -1))
}

export function columnCounts(picks?: number[][] | null): number[] {
  return normalizeColumnPicks(picks).map((c) => c.length)
}

/** Combinações Super Sete = produto das qtds por coluna (0 se alguma coluna vazia). */
export function superSeteCombinations(picks?: number[][] | null): number {
  const cols = normalizeColumnPicks(picks)
  if (cols.some((c) => c.length === 0)) return 0
  return cols.reduce((acc, c) => acc * c.length, 1)
}

export function superSeteTicketPrice(picks?: number[][] | null): number {
  const combos = superSeteCombinations(picks)
  if (combos <= 0) return 0
  const base = BASE_TICKET_PRICE.supersete
  const total = combos * base
  return Number.isFinite(total) && total > 0 ? total : 0
}

export function isSuperSeteReady(picks?: number[][] | null): boolean {
  return normalizeColumnPicks(picks).every((c) => c.length >= 1)
}

/** Toggle dígito numa coluna — respeita máx. 3. */
export function toggleColumnDigit(
  picks: number[][] | undefined,
  columnIndex: number,
  digit: number,
): number[][] {
  const next = normalizeColumnPicks(picks)
  if (columnIndex < 0 || columnIndex >= SUPERSETE_COLUMNS) return next
  if (!Number.isInteger(digit) || digit < 0 || digit > 9) return next
  const col = new Set(next[columnIndex])
  if (col.has(digit)) col.delete(digit)
  else {
    if (col.size >= SUPERSETE_MAX_PER_COLUMN) return next
    col.add(digit)
  }
  next[columnIndex] = [...col].sort((a, b) => a - b)
  return next
}

export function clearColumnPicks(): number[][] {
  return emptyColumnPicks()
}

/** Completa colunas vazias com 1 dígito aleatório (não ultrapassa máx.). */
export function completeColumnPicks(picks?: number[][] | null): number[][] {
  const next = normalizeColumnPicks(picks)
  for (let i = 0; i < SUPERSETE_COLUMNS; i++) {
    if (next[i].length > 0) continue
    const digit = Math.floor(Math.random() * 10)
    next[i] = [digit]
  }
  return next
}

export type VolanteCostSummary = {
  selected: number
  required: number
  unitCost: number
  batchCost: number
  gamesCount: number
  label: string
  ready: boolean
  detail?: string
}

/**
 * Contador + custo unificado para a barra do volante.
 * Super Sete: produto das colunas × preço base.
 * Demais: ticketUnitPrice(quantity).
 */
export function volanteCostSummary(
  lotteryId: LotteryId,
  filters: GameFilters,
): VolanteCostSummary {
  const cfg = LOTTERIES[lotteryId]
  const gamesCount = Math.max(1, Math.trunc(filters.gamesCount) || 1)

  if (lotteryId === 'supersete') {
    const picks = normalizeColumnPicks(filters.columnPicks)
    const filled = picks.filter((c) => c.length > 0).length
    const unit = superSeteTicketPrice(picks)
    const ready = isSuperSeteReady(picks)
    const combos = superSeteCombinations(picks)
    return {
      selected: filled,
      required: SUPERSETE_COLUMNS,
      unitCost: unit,
      batchCost: unit * gamesCount,
      gamesCount,
      ready,
      label: ready
        ? `${formatBRL(unit)} / jogo · ${combos} comb. · ${filled}/7 cols`
        : `${filled}/7 colunas · complete para ver o custo`,
      detail: ready
        ? picks.map((c, i) => `C${i + 1}:${c.join('') || '—'}`).join(' · ')
        : undefined,
    }
  }

  const pool = new Set([...filters.selected, ...filters.fixed])
  const selected = pool.size
  const required = filters.quantity
  const unit = ticketUnitPrice(lotteryId, required)
  const ready = selected >= required
  return {
    selected,
    required,
    unitCost: unit,
    batchCost: unit * gamesCount,
    gamesCount,
    ready,
    label: `${selected}/${required} · ${formatBRL(unit)} / cartela (${cfg.shortName})`,
    detail:
      filters.quantity !== cfg.pick
        ? `Aposta com ${filters.quantity} dezenas`
        : undefined,
  }
}

/** Completa seleção clássica até `quantity` (pool = selected∪fixed). */
export function completeClassicSelection(
  lotteryId: LotteryId,
  filters: GameFilters,
): number[] {
  const cfg = LOTTERIES[lotteryId]
  const need = filters.quantity
  const fixed = new Set(filters.fixed)
  const excluded = new Set(filters.excluded)
  const selected = new Set(filters.selected.filter((n) => !excluded.has(n) && !fixed.has(n)))
  const have = new Set([...fixed, ...selected])
  if (have.size >= need) return [...have].sort((a, b) => a - b).slice(0, need)

  const pool: number[] = []
  for (let n = cfg.min; n <= cfg.max; n++) {
    if (!excluded.has(n) && !have.has(n)) pool.push(n)
  }
  // shuffle simples
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  for (const n of pool) {
    if (have.size >= need) break
    have.add(n)
  }
  return [...have].sort((a, b) => a - b)
}
