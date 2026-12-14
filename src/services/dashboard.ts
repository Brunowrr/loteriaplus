import { LOTTERIES } from '../data/lotteries'
import { formatBRL, ticketUnitPrice } from '../data/pricing'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'
import { currentMonthKey, gameCost } from './bankroll'
import type { BankrollSettings, PerformanceEntry } from './storage'

export type DashboardPeriod = 'all' | '7d' | '30d' | '90d' | 'month'

export type DashboardFilters = {
  period: DashboardPeriod
  lotteryId: LotteryId | 'all'
}

export type ModalityCount = {
  lotteryId: LotteryId
  name: string
  shortName: string
  total: number
  pending: number
  checked: number
  /** Premiação identificada na conferência (regra oficial). */
  prizedIdentified: number
  /** Com valor de rateio > 0 registrado. */
  prizedWithAmount: number
  spentRegistered: number
  prizeAmountRegistered: number
}

export type DashboardSnapshot = {
  filters: DashboardFilters
  generatedAt: string
  empty: boolean
  totals: {
    games: number
    pending: number
    checked: number
    prizedIdentified: number
    prizedWithAmount: number
    purchased: number
    contestsTracked: number
    spentRegistered: number
    /** Soma de prizeAmount quando premiado (rateio da fonte). */
    prizeAmountRegistered: number
    /** Saldo só se houver gasto ou prêmio registrado. */
    balance: number | null
    balanceAvailable: boolean
  }
  byModality: ModalityCount[]
  bankroll: {
    monthKey: string
    monthlyBudget: number
    spentMonth: number
    wonMonth: number
    remaining: number
    balanceMonth: number
  }
  performance: {
    checks: number
    prizedBatches: number
    nearMisses: number
  }
  latestContests: {
    lotteryId: LotteryId
    name: string
    concurso: number | null
    data: string | null
    freshness: string | null
    source: string | null
    fetchedAt: number | null
  }[]
  labels: {
    spent: string
    prizes: string
    balance: string
  }
}

function inPeriod(iso: string | undefined, period: DashboardPeriod, now = Date.now()): boolean {
  if (period === 'all' || !iso) return period === 'all' ? true : false
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return false
  if (period === 'month') {
    const d = new Date(now)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return iso.slice(0, 7) === key
  }
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
  return now - t <= days * 864e5
}

export function filterGames(
  games: GeneratedGame[],
  filters: DashboardFilters,
  now = Date.now(),
): GeneratedGame[] {
  return games.filter((g) => {
    if (filters.lotteryId !== 'all' && g.lotteryId !== filters.lotteryId) return false
    return inPeriod(g.createdAt, filters.period, now)
  })
}

export function buildDashboardSnapshot(input: {
  games: GeneratedGame[]
  bankroll: BankrollSettings
  performance: PerformanceEntry[]
  contestByLottery?: Partial<Record<LotteryId, ContestResult | null>>
  filters?: Partial<DashboardFilters>
  now?: number
}): DashboardSnapshot {
  const filters: DashboardFilters = {
    period: input.filters?.period ?? 'all',
    lotteryId: input.filters?.lotteryId ?? 'all',
  }
  const now = input.now ?? Date.now()
  const games = filterGames(input.games, filters, now)

  const byModalityMap = new Map<LotteryId, ModalityCount>()
  for (const id of Object.keys(LOTTERIES) as LotteryId[]) {
    byModalityMap.set(id, {
      lotteryId: id,
      name: LOTTERIES[id].name,
      shortName: LOTTERIES[id].shortName,
      total: 0,
      pending: 0,
      checked: 0,
      prizedIdentified: 0,
      prizedWithAmount: 0,
      spentRegistered: 0,
      prizeAmountRegistered: 0,
    })
  }

  const contestKeys = new Set<string>()
  let pending = 0
  let checked = 0
  let prizedIdentified = 0
  let prizedWithAmount = 0
  let purchased = 0
  let spentRegistered = 0
  let prizeAmountRegistered = 0

  for (const g of games) {
    const row = byModalityMap.get(g.lotteryId)
    if (!row) continue
    row.total += 1
    if (g.checked) {
      checked += 1
      row.checked += 1
    } else {
      pending += 1
      row.pending += 1
    }
    if (g.checked && g.prized) {
      prizedIdentified += 1
      row.prizedIdentified += 1
    }
    const amount = g.prizeAmount ?? 0
    if (g.checked && g.prized && amount > 0) {
      prizedWithAmount += 1
      row.prizedWithAmount += 1
      prizeAmountRegistered += amount
      row.prizeAmountRegistered += amount
    }
    if (g.purchased) {
      purchased += 1
      const cost = gameCost(g)
      spentRegistered += cost
      row.spentRegistered += cost
    }
    if (g.targetContest != null) contestKeys.add(`${g.lotteryId}:${g.targetContest}`)
    if (g.matchedContest != null) contestKeys.add(`${g.lotteryId}:m${g.matchedContest}`)
  }

  const byModality = [...byModalityMap.values()]
    .filter((m) => m.total > 0)
    .sort((a, b) => b.total - a.total)

  /** Banca do mês — só leitura (sem gravar localStorage). */
  const monthKey =
    input.bankroll.monthKey && input.bankroll.monthKey.length >= 7
      ? input.bankroll.monthKey
      : currentMonthKey(new Date(now))
  const inMonth = (iso?: string) => (iso ? iso.slice(0, 7) === monthKey : false)
  const purchasedMonth = input.games.filter(
    (g) => g.purchased && inMonth(g.purchasedAt ?? g.createdAt),
  )
  const spentMonth = purchasedMonth.reduce((s, g) => s + gameCost(g), 0)
  const wonMonth = input.games
    .filter((g) => g.prized && g.prizeAmount != null && inMonth(g.purchasedAt ?? g.createdAt))
    .reduce((s, g) => s + (g.prizeAmount ?? 0), 0)
  const remaining = Math.max(0, input.bankroll.monthlyBudget - spentMonth)

  const perfList =
    filters.lotteryId === 'all'
      ? input.performance
      : input.performance.filter((p) => p.lotteryId === filters.lotteryId)

  const checks = perfList.length
  const prizedBatches = perfList.filter((p) => p.prizedCount > 0).length
  const nearMisses = perfList.filter(
    (p) => p.prizedCount === 0 && p.missedBy != null && p.missedBy <= 2,
  ).length

  const latestContests = (Object.keys(LOTTERIES) as LotteryId[])
    .map((id) => {
      const c = input.contestByLottery?.[id] ?? null
      return {
        lotteryId: id,
        name: LOTTERIES[id].shortName,
        concurso: c?.concurso ?? null,
        data: c?.data || null,
        freshness: c?.meta?.freshness ?? null,
        source: c?.meta?.networkSource ?? c?.meta?.source ?? null,
        fetchedAt: c?.meta?.fetchedAt ?? c?.meta?.queriedAt ?? null,
      }
    })
    .filter((r) => filters.lotteryId === 'all' || r.lotteryId === filters.lotteryId)

  const balanceAvailable = spentRegistered > 0 || prizeAmountRegistered > 0
  const balance = balanceAvailable ? prizeAmountRegistered - spentRegistered : null

  return {
    filters,
    generatedAt: new Date(now).toISOString(),
    empty: games.length === 0,
    totals: {
      games: games.length,
      pending,
      checked,
      prizedIdentified,
      prizedWithAmount,
      purchased,
      contestsTracked: contestKeys.size,
      spentRegistered,
      prizeAmountRegistered,
      balance,
      balanceAvailable,
    },
    byModality,
    bankroll: {
      monthKey,
      monthlyBudget: input.bankroll.monthlyBudget,
      spentMonth,
      wonMonth,
      remaining,
      balanceMonth: wonMonth - spentMonth,
    },
    performance: { checks, prizedBatches, nearMisses },
    latestContests,
    labels: {
      spent: formatBRL(spentRegistered),
      prizes: formatBRL(prizeAmountRegistered),
      balance: balanceAvailable && balance != null ? formatBRL(balance) : '—',
    },
  }
}

/** Linhas para relatório tabular (export / impressão). */
export type ReportRow = Record<string, string | number>

export function gamesReportRows(games: GeneratedGame[]): ReportRow[] {
  return games.map((g) => ({
    id: g.id,
    modalidade: LOTTERIES[g.lotteryId]?.name ?? g.lotteryId,
    dezenas: g.numbers.join('-'),
    criado_em: formatDateBr(g.createdAt),
    concurso: g.targetContest ?? '',
    conferido: g.checked ? 'sim' : 'não',
    concurso_conferido: g.matchedContest ?? '',
    premiado_identificado: g.checked && g.prized ? 'sim' : 'não',
    valor_rateio: g.prizeAmount != null && g.prizeAmount > 0 ? formatBRL(g.prizeAmount) : '',
    comprado: g.purchased ? 'sim' : 'não',
    gasto_registrado: g.purchased ? formatBRL(ticketUnitPrice(g.lotteryId, g.numbers.length)) : '',
    faixa: g.prizeLabel ?? '',
  }))
}

export function modalityReportRows(snap: DashboardSnapshot): ReportRow[] {
  return snap.byModality.map((m) => ({
    modalidade: m.name,
    jogos: m.total,
    pendentes: m.pending,
    conferidos: m.checked,
    premiados_identificados: m.prizedIdentified,
    com_valor_rateio: m.prizedWithAmount,
    gasto_registrado: formatBRL(m.spentRegistered),
    rateio_registrado: formatBRL(m.prizeAmountRegistered),
  }))
}

export function performanceReportRows(entries: PerformanceEntry[]): ReportRow[] {
  return entries.map((e) => ({
    id: e.id,
    data: formatDateBr(e.at),
    modalidade: LOTTERIES[e.lotteryId]?.name ?? e.lotteryId,
    concurso: e.contest,
    jogos: e.gamesCount,
    melhor_acertos: e.bestHits,
    premiados_lote: e.prizedCount,
    faltaram: e.missedBy ?? '',
    custo_estimado: e.costEstimate != null ? formatBRL(e.costEstimate) : '',
    estrategias: (e.strategyTags ?? []).join(', '),
  }))
}

/** Agrupa jogos por concurso alvo / conferido. */
export function contestReportRows(games: GeneratedGame[]): ReportRow[] {
  const map = new Map<string, { lotteryId: LotteryId; contest: number; total: number; checked: number; prized: number; spent: number; prize: number }>()
  for (const g of games) {
    const contest = g.matchedContest ?? g.targetContest
    if (contest == null) continue
    const key = `${g.lotteryId}:${contest}`
    let row = map.get(key)
    if (!row) {
      row = { lotteryId: g.lotteryId, contest, total: 0, checked: 0, prized: 0, spent: 0, prize: 0 }
      map.set(key, row)
    }
    row.total += 1
    if (g.checked) row.checked += 1
    if (g.checked && g.prized) row.prized += 1
    if (g.purchased) row.spent += gameCost(g)
    if (g.checked && g.prized && (g.prizeAmount ?? 0) > 0) row.prize += g.prizeAmount ?? 0
  }
  return [...map.values()]
    .sort((a, b) => b.contest - a.contest)
    .map((r) => ({
      modalidade: LOTTERIES[r.lotteryId]?.name ?? r.lotteryId,
      concurso: r.contest,
      jogos: r.total,
      conferidos: r.checked,
      premiados_identificados: r.prized,
      gasto_registrado: formatBRL(r.spent),
      rateio_registrado: formatBRL(r.prize),
    }))
}

export function prizedReportRows(games: GeneratedGame[]): ReportRow[] {
  return games
    .filter((g) => g.checked && g.prized)
    .map((g) => ({
      id: g.id,
      modalidade: LOTTERIES[g.lotteryId]?.name ?? g.lotteryId,
      concurso: g.matchedContest ?? g.targetContest ?? '',
      dezenas: g.numbers.join('-'),
      faixa: g.prizeLabel ?? '',
      valor_rateio: g.prizeAmount != null && g.prizeAmount > 0 ? formatBRL(g.prizeAmount) : '(sem valor)',
      nota: 'Premiação identificada — não implica recebimento registrado',
    }))
}

/** Histórico da banca derivado dos jogos comprados / rateios (sem inventar). */
export function bankrollHistoryRows(games: GeneratedGame[]): ReportRow[] {
  const byMonth = new Map<string, { spent: number; prize: number; purchased: number; prized: number }>()
  for (const g of games) {
    const iso = g.purchasedAt ?? g.createdAt
    if (!iso || iso.length < 7) continue
    const key = iso.slice(0, 7)
    let row = byMonth.get(key)
    if (!row) {
      row = { spent: 0, prize: 0, purchased: 0, prized: 0 }
      byMonth.set(key, row)
    }
    if (g.purchased) {
      row.purchased += 1
      row.spent += gameCost(g)
    }
    if (g.checked && g.prized && (g.prizeAmount ?? 0) > 0) {
      row.prized += 1
      row.prize += g.prizeAmount ?? 0
    }
  }
  return [...byMonth.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([mes, r]) => ({
      mes,
      jogos_comprados: r.purchased,
      gasto_registrado: formatBRL(r.spent),
      premios_com_valor: r.prized,
      rateio_registrado: formatBRL(r.prize),
      saldo_mes: formatBRL(r.prize - r.spent),
    }))
}

export function formatDateBr(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return iso
  return new Date(t).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
