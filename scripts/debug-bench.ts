import { defaultFilters } from '../src/data/lotteries'
import { calcFrequencies, fetchHistory } from '../src/services/api'
import { walkForwardBacktest } from '../src/services/backtest'
import { generateGames } from '../src/services/generator'

async function main() {
  const hist = await fetchHistory('lotofacil', 30)
  console.log('hist', hist.length, 'first', hist[0]?.concurso, hist[0]?.dezenas?.slice(0, 8))
  const sorted = [...hist].sort((a, b) => a.concurso - b.concurso)
  const train = sorted.slice(0, 20)
  const test = sorted[20]
  const freqs = calcFrequencies(train, 1, 25)
  const f = {
    ...defaultFilters('lotofacil'),
    gamesCount: 3,
    selected: [] as number[],
    strategies: [] as never[],
    hotBias: 0.45,
    coverage: false,
    avoidPopular: false,
  }
  const games = generateGames('lotofacil', f, freqs, undefined, train)
  console.log(
    'generated',
    games.map((g) => g.numbers.join(',')),
  )
  console.log('test draw', test?.concurso, test?.dezenas?.join(','))
  const hits = games.map((g) => g.numbers.filter((n) => test.dezenas.includes(n)).length)
  console.log('hits', hits)
  const wf = walkForwardBacktest('lotofacil', f, hist, { minTrain: 12, maxTests: 10 })
  console.log('wf summary', wf?.summary)
  console.log('wf hits', wf?.hits?.slice(0, 5))
  console.log('wf contests', wf?.contests, 'prized', wf?.prizedContests, 'avg', wf?.avgBestHits)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
