/**
 * Stress / comparação de geradores (walk-forward honesto).
 * Uso: npx tsx scripts/stress-bench.ts
 */
import { defaultFilters, LOTTERIES } from '../src/data/lotteries'
import { recommendedFiltersFor } from '../src/data/strategyFilters'
import { fetchHistory } from '../src/services/api'
import { walkForwardBacktest } from '../src/services/backtest'
import { calcSumRangeFromHistory } from '../src/services/sumHistory'
import type { GameFilters, LotteryId, StrategyId } from '../src/types/lottery'

type Scenario = {
  id: string
  label: string
  build: (lotteryId: LotteryId, history: Awaited<ReturnType<typeof fetchHistory>>) => GameFilters
}

const GAMES = 5
const RUNS = 2
const MAX_TESTS = 20
const MIN_TRAIN = 12
const HISTORY = 45

const LOTTERY_IDS: LotteryId[] = ['megasena', 'lotofacil', 'quina']

function base(lotteryId: LotteryId): GameFilters {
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
    sumMin: LOTTERIES[lotteryId].min * LOTTERIES[lotteryId].pick,
    sumMax: LOTTERIES[lotteryId].max * LOTTERIES[lotteryId].pick,
  }
}

const scenarios: Scenario[] = [
  {
    id: 'raw',
    label: 'Sem filtros (quase aleatório)',
    build: (id) => base(id),
  },
  {
    id: 'hot',
    label: 'Só quentes (hotBias 0.7)',
    build: (id) => ({ ...base(id), hotBias: 0.7 }),
  },
  {
    id: 'hot_soft',
    label: 'Quentes leves (0.45)',
    build: (id) => ({ ...base(id), hotBias: 0.45 }),
  },
  {
    id: 'coverage',
    label: 'Cobertura + anti-popular',
    build: (id) => ({
      ...base(id),
      hotBias: 0.45,
      coverage: true,
      avoidPopular: true,
    }),
  },
  {
    id: 'wheel',
    label: 'Roda + cobertura + anti-popular',
    build: (id) => ({
      ...base(id),
      hotBias: 0.45,
      coverage: true,
      avoidPopular: true,
      useWheel: true,
    }),
  },
  {
    id: 'sum_hist',
    label: 'Soma do histórico + quentes',
    build: (id, history) => {
      const f = { ...base(id), hotBias: 0.45, coverage: true, avoidPopular: true }
      const sum = calcSumRangeFromHistory(id, history, f.quantity)
      if (sum) {
        f.sumMin = sum.sumMin
        f.sumMax = sum.sumMax
      }
      return f
    },
  },
  {
    id: 'recommended',
    label: 'Preset recomendado do app',
    build: (id, history) => {
      const patch = recommendedFiltersFor(id)
      const f: GameFilters = {
        ...base(id),
        ...patch,
        gamesCount: GAMES,
        selected: [],
        coverage: true,
        avoidPopular: true,
        useWheel: true,
        prizeFocus: 'min',
      }
      const sum = calcSumRangeFromHistory(id, history, f.quantity)
      if (sum) {
        f.sumMin = sum.sumMin
        f.sumMax = sum.sumMax
      }
      return f
    },
  },
  {
    id: 'strategies_pattern',
    label: 'Estratégias: espalhar + finais',
    build: (id) => ({
      ...base(id),
      hotBias: 0.4,
      coverage: true,
      avoidPopular: true,
      strategies: ['espalhar_dezenas', 'finais_variados'] as StrategyId[],
      evenOdd: 'balanced',
    }),
  },
  {
    id: 'repetir',
    label: 'Repetir do último + quentes',
    build: (id) => ({
      ...base(id),
      hotBias: 0.5,
      coverage: true,
      strategies: ['repetir_ultimo'] as StrategyId[],
    }),
  },
  {
    id: 'evitar',
    label: 'Evitar do último + quentes',
    build: (id) => ({
      ...base(id),
      hotBias: 0.5,
      coverage: true,
      strategies: ['evitar_ultimo'] as StrategyId[],
    }),
  },
  {
    id: 'jackpot_focus',
    label: 'Foco jackpot + recomendado',
    build: (id, history) => {
      const patch = recommendedFiltersFor(id)
      const f: GameFilters = {
        ...base(id),
        ...patch,
        gamesCount: GAMES,
        selected: [],
        coverage: true,
        avoidPopular: true,
        useWheel: true,
        prizeFocus: 'jackpot',
        hotBias: Math.max(0.55, patch.hotBias ?? 0.5),
      }
      const sum = calcSumRangeFromHistory(id, history, f.quantity)
      if (sum) {
        f.sumMin = sum.sumMin
        f.sumMax = sum.sumMax
      }
      return f
    },
  },
  {
    id: 'balanced_full',
    label: 'Full: recomendado + soma + roda + min',
    build: (id, history) => {
      const patch = recommendedFiltersFor(id)
      const f: GameFilters = {
        ...base(id),
        ...patch,
        gamesCount: GAMES,
        selected: [],
        coverage: true,
        avoidPopular: true,
        useWheel: true,
        prizeFocus: 'min',
        hotBias: 0.5,
        evenOdd: 'balanced',
      }
      const sum = calcSumRangeFromHistory(id, history, f.quantity)
      if (sum) {
        f.sumMin = sum.sumMin
        f.sumMax = sum.sumMax
      }
      return f
    },
  },
]

type Row = {
  lottery: LotteryId
  scenario: string
  label: string
  rate: number
  prized: number
  contests: number
  avgHits: number
  runsOk: number
}

async function runScenario(
  lotteryId: LotteryId,
  scenario: Scenario,
  history: Awaited<ReturnType<typeof fetchHistory>>,
): Promise<Row | null> {
  const rates: number[] = []
  const avgs: number[] = []
  let prized = 0
  let contests = 0

  for (let r = 0; r < RUNS; r++) {
    const filters = scenario.build(lotteryId, history)
    const result = walkForwardBacktest(lotteryId, filters, history, {
      minTrain: MIN_TRAIN,
      maxTests: MAX_TESTS,
    })
    if (!result) continue
    rates.push(result.rate)
    avgs.push(result.avgBestHits)
    prized += result.prizedContests
    contests += result.contests
  }

  if (!rates.length) return null

  return {
    lottery: lotteryId,
    scenario: scenario.id,
    label: scenario.label,
    rate: rates.reduce((a, b) => a + b, 0) / rates.length,
    prized,
    contests,
    avgHits: avgs.reduce((a, b) => a + b, 0) / avgs.length,
    runsOk: rates.length,
  }
}

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`
}

async function main() {
  console.log('=== LoteriaPlus STRESS BENCH ===')
  console.log(
    `Jogos/lote=${GAMES} · runs=${RUNS} · testes WF=${MAX_TESTS} · treino≥${MIN_TRAIN} · hist=${HISTORY}`,
  )
  console.log('')

  const all: Row[] = []

  for (const lotteryId of LOTTERY_IDS) {
    console.log(`\n▶ Buscando histórico ${LOTTERIES[lotteryId].name}…`)
    const t0 = Date.now()
    let history
    try {
      history = await fetchHistory(lotteryId, HISTORY)
    } catch (e) {
      console.error(`  FALHA API ${lotteryId}:`, e)
      continue
    }
    console.log(
      `  ${history.length} concursos em ${((Date.now() - t0) / 1000).toFixed(1)}s · último #${history[0]?.concurso}`,
    )

    for (const scenario of scenarios) {
      const t1 = Date.now()
      process.stdout.write(`  · ${scenario.id.padEnd(18)} `)
      try {
        const row = await runScenario(lotteryId, scenario, history)
        if (!row) {
          console.log('sem resultado')
          continue
        }
        all.push(row)
        console.log(
          `${pct(row.rate).padStart(6)} premiados · média ${row.avgHits.toFixed(2)} hits · ${(
            (Date.now() - t1) /
            1000
          ).toFixed(1)}s`,
        )
      } catch (e) {
        console.log('ERRO', e instanceof Error ? e.message : e)
      }
    }
  }

  console.log('\n\n=== RANKING POR LOTERIA (taxa de alguma premiação no walk-forward) ===\n')

  for (const lotteryId of LOTTERY_IDS) {
    const rows = all
      .filter((r) => r.lottery === lotteryId)
      .sort((a, b) => b.rate - a.rate || b.avgHits - a.avgHits)
    if (!rows.length) continue
    console.log(`\n${LOTTERIES[lotteryId].name}`)
    console.log('─'.repeat(72))
    console.log(
      `${'#'.padStart(2)}  ${'taxa'.padStart(7)}  ${'hitsΔ'.padStart(6)}  cenário`,
    )
    rows.forEach((r, i) => {
      const mark = i === 0 ? '★' : ' '
      console.log(
        `${mark}${String(i + 1).padStart(2)}  ${pct(r.rate).padStart(7)}  ${r.avgHits
          .toFixed(2)
          .padStart(6)}  ${r.label}`,
      )
    })
    const best = rows[0]
    const raw = rows.find((r) => r.scenario === 'raw')
    if (best && raw) {
      const delta = (best.rate - raw.rate) * 100
      console.log(
        `  → Melhor vs sem filtro: ${delta >= 0 ? '+' : ''}${delta.toFixed(1)} pp · ${best.label}`,
      )
    }
  }

  // Score global normalizado por loteria (média das posições / taxas relativas)
  console.log('\n\n=== SCORE GLOBAL (média da taxa nas 3 loterias) ===\n')
  const byScenario = new Map<string, { label: string; rates: number[]; hits: number[] }>()
  for (const r of all) {
    const cur = byScenario.get(r.scenario) ?? { label: r.label, rates: [], hits: [] }
    cur.rates.push(r.rate)
    cur.hits.push(r.avgHits)
    byScenario.set(r.scenario, cur)
  }
  const global = [...byScenario.entries()]
    .map(([id, v]) => ({
      id,
      label: v.label,
      rate: v.rates.reduce((a, b) => a + b, 0) / v.rates.length,
      hits: v.hits.reduce((a, b) => a + b, 0) / v.hits.length,
      n: v.rates.length,
    }))
    .filter((g) => g.n >= 2)
    .sort((a, b) => b.rate - a.rate || b.hits - a.hits)

  global.forEach((g, i) => {
    console.log(
      `${i === 0 ? '★' : ' '}${String(i + 1).padStart(2)}  ${pct(g.rate).padStart(7)}  hits ${g.hits
        .toFixed(2)
        .padStart(5)}  ${g.label}`,
    )
  })

  console.log('\nNota: walk-forward ≠ garantia de lucro; mede só frequência de faixa mínima no passado.')
  console.log('Stress concluído.\n')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
