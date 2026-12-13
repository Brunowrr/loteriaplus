import type { GeneratedGame, LotteryId, PrizeFocus } from '../types/lottery'

const KEY = 'loteriaplus-games-v1'
const PERF_KEY = 'loteriaplus-perf-v1'
const AGENDA_KEY = 'loteriaplus-agenda-v1'
const BANK_KEY = 'loteriaplus-bankroll-v1'
const FAV_KEY = 'loteriaplus-fav-strategy-v1'
const EXPORT_VERSION = 1

export type FavoriteStrategy = {
  lotteryId: LotteryId
  label: string
  filters: {
    strategies: string[]
    evenOdd: string
    hotBias: number
    selected: number[]
    quantity: number
    gamesCount: number
  }
  savedAt: string
}

export function loadFavorite(lotteryId: LotteryId): FavoriteStrategy | null {
  try {
    const raw = localStorage.getItem(FAV_KEY)
    if (!raw) return null
    const all = JSON.parse(raw) as FavoriteStrategy[]
    return all.find((f) => f.lotteryId === lotteryId) ?? null
  } catch {
    return null
  }
}

export function saveFavorite(fav: FavoriteStrategy): void {
  try {
    const raw = localStorage.getItem(FAV_KEY)
    const all = raw ? (JSON.parse(raw) as FavoriteStrategy[]) : []
    const next = [fav, ...all.filter((f) => f.lotteryId !== fav.lotteryId)].slice(0, 12)
    localStorage.setItem(FAV_KEY, JSON.stringify(next))
  } catch {
    /* ignore */
  }
}

export function loadGames(): GeneratedGame[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    return JSON.parse(raw) as GeneratedGame[]
  } catch {
    return []
  }
}

export function saveGames(games: GeneratedGame[]): void {
  localStorage.setItem(KEY, JSON.stringify(games.slice(0, 200)))
}

export function upsertGames(incoming: GeneratedGame[]): GeneratedGame[] {
  const current = loadGames()
  const next = [...incoming, ...current]
  saveGames(next)
  return next
}

export function updateGame(updated: GeneratedGame): GeneratedGame[] {
  const current = loadGames().map((g) => (g.id === updated.id ? updated : g))
  saveGames(current)
  return current
}

export function removeGame(id: string): GeneratedGame[] {
  const current = loadGames().filter((g) => g.id !== id)
  saveGames(current)
  return current
}

export function removeBatch(batchId: string): GeneratedGame[] {
  const current = loadGames().filter((g) => (g.batchId ?? g.id) !== batchId)
  saveGames(current)
  return current
}

/** Remove vários jogos de uma vez (ex.: todo o grupo do concurso). */
export function removeGames(ids: string[]): GeneratedGame[] {
  const drop = new Set(ids)
  const current = loadGames().filter((g) => !drop.has(g.id))
  saveGames(current)
  return current
}

export function clearGames(): void {
  localStorage.removeItem(KEY)
}

export type GamesBackup = {
  version: number
  exportedAt: string
  games: GeneratedGame[]
}

export function exportGamesJson(games?: GeneratedGame[]): string {
  const payload: GamesBackup = {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    games: games ?? loadGames(),
  }
  return JSON.stringify(payload, null, 2)
}

export function downloadGamesBackup(games?: GeneratedGame[]): void {
  const blob = new Blob([exportGamesJson(games)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `loteriaplus-jogos-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** Mescla jogos importados (por id). Retorna lista final. */
export function importGamesJson(raw: string, mode: 'merge' | 'replace' = 'merge'): GeneratedGame[] {
  const parsed = JSON.parse(raw) as GamesBackup | GeneratedGame[]
  const incoming = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.games)
      ? parsed.games
      : []
  if (!incoming.length) throw new Error('Arquivo sem jogos válidos')

  const normalized = incoming
    .filter((g) => g && typeof g === 'object' && g.id && g.lotteryId && Array.isArray(g.numbers))
    .map((g) => ({
      ...g,
      createdAt: g.createdAt || new Date().toISOString(),
    }))

  if (mode === 'replace') {
    saveGames(normalized)
    return loadGames()
  }

  const byId = new Map(loadGames().map((g) => [g.id, g]))
  for (const g of normalized) byId.set(g.id, g)
  const next = [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  saveGames(next)
  return next
}

/* ——— Histórico de desempenho ——— */

export type PerformanceEntry = {
  id: string
  at: string
  lotteryId: LotteryId
  contest: number
  gamesCount: number
  bestHits: number
  prizedCount: number
  missedBy?: number
  strategyTags: string[]
  costEstimate?: number
}

export function loadPerformance(): PerformanceEntry[] {
  try {
    const raw = localStorage.getItem(PERF_KEY)
    if (!raw) return []
    return JSON.parse(raw) as PerformanceEntry[]
  } catch {
    return []
  }
}

export function savePerformance(entries: PerformanceEntry[]): void {
  localStorage.setItem(PERF_KEY, JSON.stringify(entries.slice(0, 300)))
}

export function recordPerformance(entry: Omit<PerformanceEntry, 'id' | 'at'>): PerformanceEntry[] {
  const next: PerformanceEntry = {
    ...entry,
    id: `perf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
  }
  const list = [next, ...loadPerformance()]
  savePerformance(list)
  return list
}

export function clearPerformance(): void {
  localStorage.removeItem(PERF_KEY)
}

export type PerfSummary = {
  lotteryId: LotteryId
  checks: number
  prizedBatches: number
  avgBestHits: number
  nearMisses: number
  topStrategies: { tag: string; count: number; prized: number }[]
}

export function summarizePerformance(entries?: PerformanceEntry[]): PerfSummary[] {
  const list = entries ?? loadPerformance()
  const byLot = new Map<LotteryId, PerformanceEntry[]>()
  for (const e of list) {
    const arr = byLot.get(e.lotteryId) ?? []
    arr.push(e)
    byLot.set(e.lotteryId, arr)
  }

  const out: PerfSummary[] = []
  for (const [lotteryId, rows] of byLot) {
    const tagMap = new Map<string, { count: number; prized: number }>()
    let bestSum = 0
    let prizedBatches = 0
    let nearMisses = 0
    for (const r of rows) {
      bestSum += r.bestHits
      if (r.prizedCount > 0) prizedBatches += 1
      if (r.prizedCount === 0 && (r.missedBy ?? 99) <= 2 && r.missedBy != null) nearMisses += 1
      for (const tag of r.strategyTags) {
        const cur = tagMap.get(tag) ?? { count: 0, prized: 0 }
        cur.count += 1
        if (r.prizedCount > 0) cur.prized += 1
        tagMap.set(tag, cur)
      }
    }
    const topStrategies = [...tagMap.entries()]
      .map(([tag, v]) => ({ tag, ...v }))
      .sort((a, b) => b.prized - a.prized || b.count - a.count)
      .slice(0, 6)

    out.push({
      lotteryId,
      checks: rows.length,
      prizedBatches,
      avgBestHits: rows.length ? bestSum / rows.length : 0,
      nearMisses,
      topStrategies,
    })
  }
  return out.sort((a, b) => b.checks - a.checks)
}

/* ——— Agenda do automático ——— */

export type AgendaItem = {
  lotteryId: LotteryId
  budget: number
  focus: PrizeFocus
  targetContest?: number
  enabled: boolean
  remindHour: number // 0–23
  note?: string
  updatedAt: string
}

export function loadAgenda(): AgendaItem[] {
  try {
    const raw = localStorage.getItem(AGENDA_KEY)
    if (!raw) return []
    return JSON.parse(raw) as AgendaItem[]
  } catch {
    return []
  }
}

export function saveAgenda(items: AgendaItem[]): void {
  localStorage.setItem(AGENDA_KEY, JSON.stringify(items))
}

export function upsertAgendaItem(item: AgendaItem): AgendaItem[] {
  const list = loadAgenda().filter((a) => a.lotteryId !== item.lotteryId)
  list.unshift({ ...item, updatedAt: new Date().toISOString() })
  saveAgenda(list)
  return list
}

export function removeAgendaItem(lotteryId: LotteryId): AgendaItem[] {
  const list = loadAgenda().filter((a) => a.lotteryId !== lotteryId)
  saveAgenda(list)
  return list
}

/* ——— Banca ——— */

export type BankrollSettings = {
  monthKey: string
  monthlyBudget: number
  perContestCap: number
}

const DEFAULT_BANK: BankrollSettings = {
  monthKey: '',
  monthlyBudget: 150,
  perContestCap: 35,
}

export function loadBankroll(): BankrollSettings {
  try {
    const raw = localStorage.getItem(BANK_KEY)
    if (!raw) return { ...DEFAULT_BANK }
    return { ...DEFAULT_BANK, ...(JSON.parse(raw) as BankrollSettings) }
  } catch {
    return { ...DEFAULT_BANK }
  }
}

export function saveBankroll(settings: BankrollSettings): void {
  localStorage.setItem(BANK_KEY, JSON.stringify(settings))
}

/** Marca jogos como comprados (gasto confirmado na lotérica). */
export function markGamesPurchased(ids: string[], purchased = true): GeneratedGame[] {
  const now = new Date().toISOString()
  const drop = new Set(ids)
  const current = loadGames().map((g) => {
    if (!drop.has(g.id)) return g
    if (!purchased) {
      return { ...g, purchased: false, purchasedAt: undefined }
    }
    return { ...g, purchased: true, purchasedAt: g.purchasedAt ?? now }
  })
  saveGames(current)
  return current
}
