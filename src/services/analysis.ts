import { LOTTERIES } from '../data/lotteries'
import {
  decadeBucket,
  lotofacilCol,
  lotofacilLine,
  numberMatchesStrategy,
  STRATEGY_DEFS,
} from '../data/strategyFilters'
import type {
  ContestOverlap,
  ContestResult,
  FrequencyStat,
  GameAnalysis,
  GameFilters,
  GeneratedGame,
  HistoryCompare,
  LotteryId,
  NumberHistoryInfo,
  NumberTemperature,
} from '../types/lottery'
import { explainGame } from './explain'
import { maxConsecutiveRun, padNumber } from './math'

function temperatureOf(
  n: number,
  frequencies: FrequencyStat[] | undefined,
): NumberTemperature {
  if (!frequencies?.length) return 'neutral'

  const sorted = [...frequencies].sort((a, b) => b.count - a.count || a.number - b.number)
  const hotCut = Math.max(1, Math.ceil(sorted.length * 0.2))
  const coldCut = Math.max(1, Math.ceil(sorted.length * 0.2))
  const hotSet = new Set(sorted.slice(0, hotCut).map((f) => f.number))
  const coldSet = new Set(sorted.slice(-coldCut).map((f) => f.number))

  if (hotSet.has(n)) return 'hot'
  if (coldSet.has(n)) return 'cold'
  return 'neutral'
}

function evenOddLabel(mode: GameFilters['evenOdd']): string {
  if (mode === 'balanced') return 'Equilibrado'
  if (mode === 'moreEven') return 'Mais pares'
  if (mode === 'moreOdd') return 'Mais ímpares'
  return 'Qualquer'
}

function checkEvenOdd(nums: number[], mode: GameFilters['evenOdd']): boolean {
  if (mode === 'any') return true
  const even = nums.filter((n) => n % 2 === 0).length
  const odd = nums.length - even
  if (mode === 'balanced') return Math.abs(even - odd) <= 1
  if (mode === 'moreEven') return even > odd
  return odd > even
}

function compareWithHistory(numbers: number[], history?: ContestResult[]): HistoryCompare | undefined {
  if (!history?.length) return undefined

  const ordered = [...history].sort((a, b) => b.concurso - a.concurso)
  const gameSet = new Set(numbers)

  const perNumber: NumberHistoryInfo[] = numbers.map((n) => {
    const contests: number[] = []
    let lastContest: number | undefined
    let lastDate: string | undefined

    for (const c of ordered) {
      if (c.dezenas.includes(n)) {
        contests.push(c.concurso)
        if (lastContest === undefined) {
          lastContest = c.concurso
          lastDate = c.data
        }
      }
    }

    return {
      number: n,
      appearances: contests.length,
      lastContest,
      lastDate,
      contests: contests.slice(0, 8),
    }
  })

  const overlaps: ContestOverlap[] = ordered
    .map((c) => {
      const shared = c.dezenas.filter((n) => gameSet.has(n)).sort((a, b) => a - b)
      return {
        concurso: c.concurso,
        data: c.data,
        shared,
        count: shared.length,
      }
    })
    .filter((o) => o.count > 0)
    .slice(0, 8)

  const last = ordered[0]
  const lastContest: ContestOverlap | undefined = last
    ? {
        concurso: last.concurso,
        data: last.data,
        shared: last.dezenas.filter((n) => gameSet.has(n)).sort((a, b) => a - b),
        count: last.dezenas.filter((n) => gameSet.has(n)).length,
      }
    : undefined

  return {
    contestsAnalyzed: ordered.length,
    lastContest,
    overlaps,
    perNumber,
    repeatedFromLast: lastContest?.shared ?? [],
    neverInWindow: perNumber.filter((p) => p.appearances === 0).map((p) => p.number),
  }
}

export function analyzeGame(
  lotteryId: LotteryId,
  numbers: number[],
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  history?: ContestResult[],
): GameAnalysis {
  const cfg = LOTTERIES[lotteryId]
  const freqMap = new Map(frequencies?.map((f) => [f.number, f]) ?? [])
  const zeroPad = cfg.zeroPad

  const temperatures = numbers.map((n) => {
    const temp = temperatureOf(n, frequencies)
    const stat = freqMap.get(n)
    return {
      number: n,
      temperature: temp,
      count: stat?.count ?? 0,
      percent: stat?.percent ?? 0,
    }
  })

  const hotNumbers = temperatures.filter((t) => t.temperature === 'hot').map((t) => t.number)
  const coldNumbers = temperatures.filter((t) => t.temperature === 'cold').map((t) => t.number)
  const neutralNumbers = temperatures
    .filter((t) => t.temperature === 'neutral')
    .map((t) => t.number)

  const sum = numbers.reduce((a, b) => a + b, 0)
  const even = numbers.filter((n) => n % 2 === 0).length
  const odd = numbers.length - even
  const consecutive = maxConsecutiveRun(numbers)
  const fixedUsed = filters.fixed.filter((n) => numbers.includes(n))
  const excludedHit = filters.excluded.filter((n) => numbers.includes(n))
  const historyCompare = compareWithHistory(numbers, history)

  const checks: GameAnalysis['filterChecks'] = []

  if (cfg.filters.fix) {
    const ok = filters.fixed.every((n) => numbers.includes(n))
    checks.push({
      key: 'fix',
      label: 'Números fixos',
      detail:
        filters.fixed.length === 0
          ? 'Nenhum fixo'
          : `Incluiu ${fixedUsed.map((n) => padNumber(n, zeroPad)).join(', ')}`,
      ok: filters.fixed.length === 0 ? true : ok,
      active: filters.fixed.length > 0,
    })
  }

  if (cfg.filters.exclude) {
    checks.push({
      key: 'exclude',
      label: 'Números excluídos',
      detail:
        filters.excluded.length === 0
          ? 'Nenhuma exclusão'
          : excludedHit.length
            ? `Violou: ${excludedHit.map((n) => padNumber(n, zeroPad)).join(', ')}`
            : `Respeitou ${filters.excluded.length} exclusão(ões)`,
      ok: excludedHit.length === 0,
      active: filters.excluded.length > 0,
    })
  }

  if (cfg.filters.evenOdd) {
    const ok = checkEvenOdd(numbers, filters.evenOdd)
    checks.push({
      key: 'evenOdd',
      label: 'Par / Ímpar',
      detail: `${even} pares · ${odd} ímpares · filtro: ${evenOddLabel(filters.evenOdd)}`,
      ok,
      active: filters.evenOdd !== 'any',
    })
  }

  if (cfg.filters.sumRange) {
    const ok = sum >= filters.sumMin && sum <= filters.sumMax
    checks.push({
      key: 'sum',
      label: 'Soma das dezenas',
      detail: `Soma ${sum} (faixa ${filters.sumMin}–${filters.sumMax})`,
      ok,
      active: true,
    })
  }

  if (cfg.filters.consecutive) {
    const ok = consecutive <= filters.maxConsecutive
    checks.push({
      key: 'consecutive',
      label: 'Consecutivos',
      detail: `Maior sequência: ${consecutive} (máx. ${filters.maxConsecutive})`,
      ok,
      active: true,
    })
  }

  if (cfg.filters.hotBias) {
    checks.push({
      key: 'hotBias',
      label: 'Viés números quentes',
      detail:
        filters.hotBias <= 0
          ? 'Desligado'
          : `${Math.round(filters.hotBias * 100)}% · ${hotNumbers.length} quente(s) no jogo`,
      ok: true,
      active: filters.hotBias > 0,
    })
  }

  const lastDraw = history?.[0]?.dezenas
  for (const s of filters.strategies ?? []) {
    const def = STRATEGY_DEFS[s]
    let ok = true
    let detail = def.hint

    if (s === 'sem_consecutivos') {
      ok = consecutive <= 1
      detail = `Maior sequência: ${consecutive}`
    } else if (s === 'espalhar_dezenas') {
      const decades = new Set(numbers.map(decadeBucket)).size
      ok = decades >= Math.min(3, numbers.length)
      detail = `${decades} faixa(s) de dezena usadas`
    } else if (s === 'finais_variados') {
      const endings = new Set(numbers.map((n) => Math.abs(n) % 10)).size
      ok = endings >= Math.min(4, numbers.length)
      detail = `${endings} finais diferentes`
    } else if (s === 'lotofacil_linhas') {
      const lines = new Set(numbers.map(lotofacilLine)).size
      ok = lines >= 4
      detail = `${lines} linhas cobertas`
    } else if (s === 'lotofacil_colunas') {
      const cols = new Set(numbers.map(lotofacilCol)).size
      ok = cols >= 4
      detail = `${cols} colunas cobertas`
    } else if (
      s === 'supersete_pares' ||
      s === 'supersete_impares' ||
      s === 'supersete_sem_rep'
    ) {
      if (s === 'supersete_sem_rep') {
        ok = new Set(numbers).size === numbers.length
        detail = ok ? 'Sem dígitos repetidos' : 'Há dígitos repetidos'
      } else {
        const hit = numbers.filter((n) =>
          numberMatchesStrategy(n, s === 'supersete_pares' ? 'pares' : 'impares', 0, 9, lotteryId),
        ).length
        ok = hit >= Math.ceil(numbers.length * 0.5)
        detail = `${hit}/${numbers.length} dígitos no filtro`
      }
    } else {
      const hit = numbers.filter((n) =>
        numberMatchesStrategy(n, s, cfg.min, cfg.max, lotteryId, lastDraw),
      ).length
      const need = Math.max(1, Math.ceil(numbers.length * 0.4))
      ok = hit >= need
      detail = `${hit}/${numbers.length} dezenas batem com ${def.label}`
    }

    checks.push({
      key: `strategy-${s}`,
      label: def.label,
      detail,
      ok,
      active: true,
    })
  }

  if (cfg.filters.teams && filters.team) {
    checks.push({
      key: 'team',
      label: 'Time do Coração',
      detail: filters.team,
      ok: true,
      active: true,
    })
  }

  if (cfg.filters.months && filters.month) {
    checks.push({
      key: 'month',
      label: 'Mês de Sorte',
      detail: filters.month,
      ok: true,
      active: true,
    })
  }

  if (cfg.filters.clovers) {
    checks.push({
      key: 'clovers',
      label: 'Trevos',
      detail: filters.clovers?.length
        ? `Fixos pedidos: ${filters.clovers.join(', ')}`
        : 'Aleatórios',
      ok: true,
      active: (filters.clovers?.length ?? 0) > 0,
    })
  }

  if (cfg.filters.columns) {
    const fixedCols = (filters.columns ?? []).filter((c) => c >= 0).length
    checks.push({
      key: 'columns',
      label: 'Colunas Super Sete',
      detail: fixedCols ? `${fixedCols} coluna(s) fixada(s)` : 'Todas aleatórias',
      ok: true,
      active: fixedCols > 0,
    })
  }

  const activeChecks = checks.filter((c) => c.active)
  const allFiltersOk = activeChecks.every((c) => c.ok)

  const summaryParts = [
    `${hotNumbers.length} quente(s)`,
    `${coldNumbers.length} fria(s)`,
    `${neutralNumbers.length} neutra(s)`,
  ]

  if (historyCompare?.lastContest) {
    summaryParts.push(
      `${historyCompare.lastContest.count} repetiu(ram) do concurso ${historyCompare.lastContest.concurso}`,
    )
  }

  const reasons = explainGame(lotteryId, numbers, filters, frequencies, history)

  return {
    temperatures,
    hotNumbers,
    coldNumbers,
    neutralNumbers,
    sum,
    even,
    odd,
    consecutive,
    filterChecks: checks,
    allFiltersOk,
    summary: `${summaryParts.join(' · ')}${
      activeChecks.length
        ? allFiltersOk
          ? ' · filtros OK'
          : ' · algum filtro falhou'
        : ''
    }`,
    history: historyCompare,
    reasons,
  }
}

export function attachAnalysis(
  game: GeneratedGame,
  filters: GameFilters,
  frequencies?: FrequencyStat[],
  history?: ContestResult[],
): GeneratedGame {
  return {
    ...game,
    analysis: analyzeGame(game.lotteryId, game.numbers, filters, frequencies, history),
  }
}
