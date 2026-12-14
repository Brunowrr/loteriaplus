import { combinations } from '../src/services/math.ts'
import {
  calcOdds,
  calcPrizeOdds,
  prizeChanceByHits,
  maisMilionariaTierChance,
} from '../src/services/probability.ts'
import { ticketUnitPrice, BASE_TICKET_PRICE } from '../src/data/pricing.ts'
import { TEAMS } from '../src/data/lotteries.ts'
import { isOfficialPrize, isMaisMilionariaPrize } from '../src/services/prizeRules.ts'

function hg(N: number, K: number, n: number, k: number) {
  return (combinations(K, k) * combinations(N - K, n - k)) / combinations(N, n)
}

const report: { name: string; ok: boolean; detail?: string }[] = []
function check(name: string, ok: boolean, detail?: string) {
  report.push({ name, ok, detail })
  console.log(`${ok ? 'OK' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
}

check('Mega C(60,6)', combinations(60, 6) === 50_063_860, String(combinations(60, 6)))
check('Mega jackpot', Math.abs(prizeChanceByHits('megasena', 6, 6) - 1 / 50_063_860) < 1e-18)
check('Mega quadra', Math.abs(prizeChanceByHits('megasena', 6, 4) - hg(60, 6, 6, 4)) < 1e-15)
check('Lotofacil C(25,15)', combinations(25, 15) === 3_268_760)
check('Lotofacil 15', Math.abs(prizeChanceByHits('lotofacil', 15, 15) - 1 / 3_268_760) < 1e-18)
const lfAny = calcPrizeOdds('lotofacil', 15, 1).anyPrizeOne
check('Lotofacil any ~10.5-11%', lfAny > 0.1 && lfAny < 0.12, lfAny.toFixed(6))
check('Quina C(80,5)', combinations(80, 5) === 24_040_016)
check('Quina 5', Math.abs(prizeChanceByHits('quina', 5, 5) - 1 / 24_040_016) < 1e-18)
check(
  'Lotomania C(100,50)',
  calcOdds('lotomania', 50, 1).totalCombinations === combinations(100, 50),
)
check('Lotomania 0 prized', isOfficialPrize('lotomania', 0) === true)
check('Timemania teams', TEAMS.length > 0, String(TEAMS.length))
const tm = calcPrizeOdds('timemania', 10, 1)
check('Timemania team note', !!tm.note && /Time/i.test(tm.note || ''))
check('Timemania dez combos', calcOdds('timemania', 10, 1).totalCombinations === combinations(80, 10))
const ds = calcPrizeOdds('diadesorte', 7, 1)
check('Dia mes note', !!ds.note && /M[eê]s/i.test(ds.note || ''))
check('Dia dez combos', calcOdds('diadesorte', 7, 1).totalCombinations === combinations(31, 7))
const pExact = [6, 5, 4].reduce((s, h) => s + prizeChanceByHits('duplasena', 6, h), 0)
const dup = calcPrizeOdds('duplasena', 6, 1)
check(
  'Dupla union',
  Math.abs(dup.anyPrizeOne - (1 - (1 - pExact) ** 2)) < 1e-12,
  dup.anyPrizeOne.toFixed(8),
)
check('SuperSete 10^7', calcOdds('supersete', 7, 1).totalCombinations === 1e7)
check('SuperSete 7', Math.abs(prizeChanceByHits('supersete', 7, 7) - 1e-7) < 1e-18)
check('SuperSete min3', isOfficialPrize('supersete', 3) && !isOfficialPrize('supersete', 2))
const mm = calcOdds('maismilionaria', 6, 1)
check('+Mil total', mm.totalCombinations === combinations(50, 6) * 15)
check(
  '+Mil 6+2',
  Math.abs(maisMilionariaTierChance(6, 6, 2, 2) - (1 / combinations(50, 6)) * (1 / 15)) < 1e-18,
)
check('+Mil 3+0 no', !isMaisMilionariaPrize(3, 0))
check('+Mil 2+1 yes', isMaisMilionariaPrize(2, 1))
check('+Mil 10 tiers', calcPrizeOdds('maismilionaria', 6, 1).tiers.length === 10)

for (const [id, p] of Object.entries({
  megasena: 6,
  lotofacil: 3.5,
  quina: 3,
  lotomania: 3,
  timemania: 3.5,
  diadesorte: 2.5,
  duplasena: 3,
  supersete: 3,
  maismilionaria: 6,
})) {
  check(`Preço ${id}`, (BASE_TICKET_PRICE as Record<string, number>)[id] === p)
}
check('Mega 7=42', ticketUnitPrice('megasena', 7) === 42)
check('LF 16=56', ticketUnitPrice('lotofacil', 16) === 56)

const diaOdds = calcOdds('diadesorte', 7, 1)
check(
  'Dia dezenas C(31,7)',
  diaOdds.totalCombinations === combinations(31, 7),
  String(diaOdds.totalCombinations),
)
check(
  'Dia bilhete ×12 mês',
  diaOdds.ticketSpace === combinations(31, 7) * 12,
  String(diaOdds.ticketSpace),
)
const timeOdds = calcOdds('timemania', 10, 1)
check('Timemania 80 times', TEAMS.length === 80, String(TEAMS.length))
check(
  'Time bilhete ×80',
  timeOdds.ticketSpace === combinations(80, 10) * 80,
  String(timeOdds.ticketSpace),
)

// Timemania drawnCount 7 with pick 10 — hypergeometric must use drawn=7
const p7 = prizeChanceByHits('timemania', 10, 7)
const p7manual = hg(80, 7, 10, 7)
check('Timemania 7 hits uses drawnCount=7', Math.abs(p7 - p7manual) < 1e-15, String(p7))

console.log('---')
console.log('PASS', report.filter((r) => r.ok).length, 'FAIL', report.filter((r) => !r.ok).length)
for (const r of report.filter((r) => !r.ok)) console.log('FAIL DETAIL', r.name, r.detail)
process.exit(report.some((r) => !r.ok) ? 1 : 0)
