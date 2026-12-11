/**
 * Banco completo: todas as loterias · filtro a filtro · função a função
 * npx tsx scripts/full-filter-bench.ts
 */
import { writeFileSync } from 'node:fs'
import { defaultFilters, LOTTERIES } from '../src/data/lotteries'
import { STRATEGY_DEFS, STRATEGIES_BY_LOTTERY } from '../src/data/strategyFilters'
import { fetchHistory } from '../src/services/api'
import { walkForwardBacktest } from '../src/services/backtest'
import { calcSumRangeFromHistory } from '../src/services/sumHistory'
import type { GameFilters, LotteryId, StrategyId } from '../src/types/lottery'

const GAMES = 5
const MAX_TESTS = 16
const MIN_TRAIN = 12
const HISTORY = 40

const LOTTERY_IDS = Object.keys(LOTTERIES) as LotteryId[]

type Row = {
  lottery: LotteryId
  group: 'baseline' | 'strategy' | 'function'
  id: string
  label: string
  rate: number
  avgHits: number
  prized: number
  contests: number
  ok: boolean
  error?: string
}

function blank(lotteryId: LotteryId): GameFilters {
  const cfg = LOTTERIES[lotteryId]
  return {
    ...defaultFilters(lotteryId),
    gamesCount: GAMES,
    selected: [],
    fixed: [],
    excluded: [],
    strategies: [],
    evenOdd: 'any',
    hotBias: 0,
    coverage: false,
    useWheel: false,
    avoidPopular: false,
    prizeFocus: 'min',
    sumMin: cfg.min * (lotteryId === 'supersete' ? 0 : cfg.pick),
    sumMax: cfg.max * (lotteryId === 'supersete' ? 1 : cfg.pick),
  }
}

function functionVariants(
  lotteryId: LotteryId,
  history: Awaited<ReturnType<typeof fetchHistory>>,
): { id: string; label: string; filters: GameFilters }[] {
  const b = blank(lotteryId)
  const sum = calcSumRangeFromHistory(lotteryId, history, b.quantity)
  const out: { id: string; label: string; filters: GameFilters }[] = [
    { id: 'fn_hot_0', label: 'função hotBias=0', filters: { ...b, hotBias: 0 } },
    { id: 'fn_hot_045', label: 'função hotBias=0.45', filters: { ...b, hotBias: 0.45 } },
    { id: 'fn_hot_07', label: 'função hotBias=0.70', filters: { ...b, hotBias: 0.7 } },
    { id: 'fn_coverage', label: 'função coverage=on', filters: { ...b, hotBias: 0.45, coverage: true } },
    {
      id: 'fn_avoid_pop',
      label: 'função avoidPopular=on',
      filters: { ...b, hotBias: 0.45, avoidPopular: true },
    },
    {
      id: 'fn_wheel',
      label: 'função useWheel=on',
      filters: { ...b, hotBias: 0.45, useWheel: true, coverage: true },
    },
    {
      id: 'fn_cov_pop',
      label: 'função coverage+antiPopular',
      filters: { ...b, hotBias: 0.45, coverage: true, avoidPopular: true },
    },
    {
      id: 'fn_cov_pop_wheel',
      label: 'função coverage+antiPopular+roda',
      filters: { ...b, hotBias: 0.45, coverage: true, avoidPopular: true, useWheel: true },
    },
    {
      id: 'fn_even_bal',
      label: 'função evenOdd=balanced',
      filters: { ...b, hotBias: 0.45, evenOdd: 'balanced' },
    },
    {
      id: 'fn_even_more',
      label: 'função evenOdd=moreEven',
      filters: { ...b, hotBias: 0.45, evenOdd: 'moreEven' },
    },
    {
      id: 'fn_odd_more',
      label: 'função evenOdd=moreOdd',
      filters: { ...b, hotBias: 0.45, evenOdd: 'moreOdd' },
    },
    {
      id: 'fn_focus_min',
      label: 'função prizeFocus=min',
      filters: { ...b, hotBias: 0.45, coverage: true, prizeFocus: 'min' },
    },
    {
      id: 'fn_focus_bal',
      label: 'função prizeFocus=balanced',
      filters: { ...b, hotBias: 0.45, coverage: true, prizeFocus: 'balanced' },
    },
    {
      id: 'fn_focus_jack',
      label: 'função prizeFocus=jackpot',
      filters: { ...b, hotBias: 0.45, coverage: true, prizeFocus: 'jackpot' },
    },
    {
      id: 'fn_games_1',
      label: 'função gamesCount=1',
      filters: { ...b, hotBias: 0.45, coverage: true, avoidPopular: true, gamesCount: 1 },
    },
    {
      id: 'fn_games_10',
      label: 'função gamesCount=10',
      filters: { ...b, hotBias: 0.45, coverage: true, avoidPopular: true, gamesCount: 10 },
    },
  ]

  if (sum) {
    out.push({
      id: 'fn_sum_hist',
      label: 'função soma do histórico',
      filters: {
        ...b,
        hotBias: 0.45,
        coverage: true,
        sumMin: sum.sumMin,
        sumMax: sum.sumMax,
      },
    })
  }

  // Lotomania/Super Sete: roda pode ser pesada/irrelevante
  if (lotteryId === 'lotomania' || lotteryId === 'supersete') {
    return out.filter((x) => !x.id.includes('wheel'))
  }
  return out
}

async function benchLottery(
  lotteryId: LotteryId,
  history: Awaited<ReturnType<typeof fetchHistory>>,
): Promise<Row[]> {
  const rows: Row[] = []

  const push = (group: Row['group'], id: string, label: string, filters: GameFilters) => {
    try {
      const result = walkForwardBacktest(lotteryId, filters, history, {
        minTrain: MIN_TRAIN,
        maxTests: MAX_TESTS,
      })
      if (!result) {
        rows.push({
          lottery: lotteryId,
          group,
          id,
          label,
          rate: 0,
          avgHits: 0,
          prized: 0,
          contests: 0,
          ok: false,
          error: 'sem resultado WF',
        })
        return
      }
      rows.push({
        lottery: lotteryId,
        group,
        id,
        label,
        rate: result.rate,
        avgHits: result.avgBestHits,
        prized: result.prizedContests,
        contests: result.contests,
        ok: true,
      })
    } catch (e) {
      rows.push({
        lottery: lotteryId,
        group,
        id,
        label,
        rate: 0,
        avgHits: 0,
        prized: 0,
        contests: 0,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      })
    }
  }

  // baseline
  push('baseline', 'baseline_raw', 'BASE sem filtros', blank(lotteryId))

  // cada estratégia isolada
  for (const sid of STRATEGIES_BY_LOTTERY[lotteryId]) {
    const def = STRATEGY_DEFS[sid]
    push('strategy', `st_${sid}`, `filtro ${def.label}`, {
      ...blank(lotteryId),
      hotBias: 0.35,
      strategies: [sid as StrategyId],
    })
  }

  // cada função
  for (const v of functionVariants(lotteryId, history)) {
    push('function', v.id, v.label, v.filters)
  }

  return rows
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`
}

function top(rows: Row[], n = 5) {
  return [...rows].filter((r) => r.ok).sort((a, b) => b.rate - a.rate || b.avgHits - a.avgHits).slice(0, n)
}

async function main() {
  console.log('=== BANCO COMPLETO · filtro×filtro · função×função · todas loterias ===')
  console.log(`lote=${GAMES} jogos · WF=${MAX_TESTS} · treino≥${MIN_TRAIN} · hist=${HISTORY}\n`)

  const all: Row[] = []
  const tAll = Date.now()

  for (const lotteryId of LOTTERY_IDS) {
    console.log(`\n▶ ${LOTTERIES[lotteryId].name}`)
    let history
    try {
      history = await fetchHistory(lotteryId, HISTORY)
    } catch (e) {
      console.log('  API falhou:', e instanceof Error ? e.message : e)
      continue
    }
    console.log(`  hist=${history.length} · dezenas ok=${history.filter((h) => h.dezenas.length).length}`)

    const t0 = Date.now()
    const rows = await benchLottery(lotteryId, history)
    all.push(...rows)
    const ok = rows.filter((r) => r.ok).length
    console.log(`  cenários ${ok}/${rows.length} · ${((Date.now() - t0) / 1000).toFixed(1)}s`)

    const bestSt = top(rows.filter((r) => r.group === 'strategy'), 3)
    const bestFn = top(rows.filter((r) => r.group === 'function'), 3)
    const base = rows.find((r) => r.id === 'baseline_raw')
    console.log(`  baseline: ${base ? pct(base.rate) : '—'} · hits ${base?.avgHits.toFixed(2) ?? '—'}`)
    console.log('  top filtros:')
    bestSt.forEach((r, i) => console.log(`    ${i + 1}. ${pct(r.rate)} hits ${r.avgHits.toFixed(2)} · ${r.label}`))
    console.log('  top funções:')
    bestFn.forEach((r, i) => console.log(`    ${i + 1}. ${pct(r.rate)} hits ${r.avgHits.toFixed(2)} · ${r.label}`))
  }

  // agregados
  const byId = new Map<string, { label: string; group: string; rates: number[]; hits: number[]; n: number }>()
  for (const r of all.filter((x) => x.ok && x.contests > 0)) {
    const cur = byId.get(r.id) ?? { label: r.label, group: r.group, rates: [], hits: [], n: 0 }
    cur.rates.push(r.rate)
    cur.hits.push(r.avgHits)
    cur.n += 1
    byId.set(r.id, cur)
  }

  const global = [...byId.entries()]
    .map(([id, v]) => ({
      id,
      label: v.label,
      group: v.group,
      rate: v.rates.reduce((a, b) => a + b, 0) / v.rates.length,
      hits: v.hits.reduce((a, b) => a + b, 0) / v.hits.length,
      n: v.n,
    }))
    .sort((a, b) => b.rate - a.rate || b.hits - a.hits)

  console.log('\n\n======== RANKING GLOBAL · FILTROS (estratégias) ========')
  global
    .filter((g) => g.group === 'strategy' && g.n >= 3)
    .slice(0, 15)
    .forEach((g, i) => {
      console.log(
        `${String(i + 1).padStart(2)}. ${pct(g.rate).padStart(6)}  hits ${g.hits.toFixed(2).padStart(5)}  (${g.n} lot.)  ${g.label}`,
      )
    })

  console.log('\n======== RANKING GLOBAL · FUNÇÕES ========')
  global
    .filter((g) => g.group === 'function' && g.n >= 3)
    .slice(0, 15)
    .forEach((g, i) => {
      console.log(
        `${String(i + 1).padStart(2)}. ${pct(g.rate).padStart(6)}  hits ${g.hits.toFixed(2).padStart(5)}  (${g.n} lot.)  ${g.label}`,
      )
    })

  const baseG = global.find((g) => g.id === 'baseline_raw')
  console.log(`\nBaseline global: ${baseG ? pct(baseG.rate) : '—'} hits ${baseG?.hits.toFixed(2) ?? '—'}`)

  const payload = {
    meta: { GAMES, MAX_TESTS, MIN_TRAIN, HISTORY, elapsedMs: Date.now() - tAll, at: new Date().toISOString() },
    rows: all,
    global,
  }
  writeFileSync('scripts/bench-results.json', JSON.stringify(payload, null, 2), 'utf8')
  console.log(`\nSalvo em scripts/bench-results.json · total ${((Date.now() - tAll) / 1000).toFixed(0)}s`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
