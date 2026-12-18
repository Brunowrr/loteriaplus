import { LOTTERIES, MONTHS, TEAMS } from '../data/lotteries'
import type { ContestResult, FrequencyStat, LotteryId } from '../types/lottery'

export type DecadeBucket = { label: string; count: number; pct: number }

export type ExtraStat = { key: string; label: string; count: number; lastAgo: number }

export type DrawRadar = {
  lotteryId: LotteryId
  contests: number
  hot: FrequencyStat[]
  cold: FrequencyStat[]
  delays: { number: number; delay: number }[]
  decades: DecadeBucket[]
  evenOdd: { even: number; odd: number }
  lastEcho: { last: number[]; avgRepeat: number }
  /** Time / mês / trevos quando a modalidade tem */
  extras: ExtraStat[]
  extrasKind?: 'team' | 'month' | 'clover'
}

export type SuperSeteColumnStat = {
  column: number
  counts: Map<number, number>
  delays: Map<number, number>
  contests: number
}

/**
 * Atraso real por dezena (quantos concursos desde a última aparição; 0 = saiu no último).
 * Inclui 2º sorteio na Dupla Sena.
 */
export function buildDelayMap(
  lotteryId: LotteryId,
  history: ContestResult[],
  min?: number,
  max?: number,
): Map<number, number> {
  const cfg = LOTTERIES[lotteryId]
  const lo = min ?? cfg.min
  const hi = max ?? cfg.max
  const sorted = [...history].sort((a, b) => b.concurso - a.concurso)
  const map = new Map<number, number>()
  for (let n = lo; n <= hi; n++) {
    let found = sorted.length
    for (let i = 0; i < sorted.length; i++) {
      if (
        sorted[i].dezenas?.includes(n) ||
        (lotteryId === 'duplasena' && sorted[i].dezenas2?.includes(n))
      ) {
        found = i
        break
      }
    }
    map.set(n, found)
  }
  return map
}

/** Estatística (frequência e atraso) separada por coluna (0..6) para o Super Sete. */
export function calcSuperSeteColumnStats(history: ContestResult[]): SuperSeteColumnStat[] {
  const sorted = [...history]
    .filter((c) => Array.isArray(c.dezenas) && c.dezenas.length === 7)
    .sort((a, b) => b.concurso - a.concurso)

  const seenConcurso = new Set<number>()
  const unique = sorted.filter((c) => {
    if (seenConcurso.has(c.concurso)) return false
    seenConcurso.add(c.concurso)
    return true
  })

  return Array.from({ length: 7 }, (_, col) => {
    const counts = new Map<number, number>()
    const delays = new Map<number, number>()
    for (let d = 0; d <= 9; d++) {
      counts.set(d, 0)
      delays.set(d, unique.length)
    }
    unique.forEach((c, idx) => {
      const d = c.dezenas[col]
      if (Number.isInteger(d) && d >= 0 && d <= 9) {
        counts.set(d, (counts.get(d) ?? 0) + 1)
        if ((delays.get(d) ?? unique.length) === unique.length) {
          delays.set(d, idx)
        }
      }
    })
    return { column: col, counts, delays, contests: unique.length }
  })
}

function contestDraws(lotteryId: LotteryId, c: ContestResult): number[][] {
  const out: number[][] = []
  if (c.dezenas?.length) out.push(c.dezenas)
  if (lotteryId === 'duplasena' && c.dezenas2?.length) out.push(c.dezenas2)
  return out
}

export function buildDrawRadar(
  lotteryId: LotteryId,
  history: ContestResult[],
  frequencies: FrequencyStat[],
): DrawRadar {
  const cfg = LOTTERIES[lotteryId]
  const sorted = [...history].sort((a, b) => b.concurso - a.concurso)
  const hot = [...frequencies].sort((a, b) => b.count - a.count).slice(0, 10)
  const cold = [...frequencies].sort((a, b) => a.count - b.count || a.number - b.number).slice(0, 8)
  const delayMap = buildDelayMap(lotteryId, sorted, cfg.min, cfg.max)
  const delays = [...delayMap.entries()]
    .map(([number, delay]) => ({ number, delay }))
    .sort((a, b) => b.delay - a.delay || a.number - b.number)

  const decadeMap = new Map<number, number>()
  let even = 0
  let odd = 0
  for (const c of sorted) {
    for (const draw of contestDraws(lotteryId, c)) {
      for (const n of draw) {
        const d = Math.floor(Math.abs(n) / 10)
        decadeMap.set(d, (decadeMap.get(d) ?? 0) + 1)
        if (n % 2 === 0) even++
        else odd++
      }
    }
  }
  const decadeTotal = Math.max(1, even + odd)
  const decades: DecadeBucket[] = [...decadeMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, count]) => ({
      label: `${String(d * 10).padStart(2, '0')}-${String(d * 10 + 9).padStart(2, '0')}`,
      count,
      pct: (count / decadeTotal) * 100,
    }))

  const last = sorted[0]
    ? [...new Set(contestDraws(lotteryId, sorted[0]).flat())]
    : []
  let echoSum = 0
  let echoN = 0
  for (let i = 0; i < Math.min(20, sorted.length - 1); i++) {
    const curDraws = contestDraws(lotteryId, sorted[i])
    const prevDraws = contestDraws(lotteryId, sorted[i + 1])
    for (let k = 0; k < curDraws.length; k++) {
      const prevSet = new Set(prevDraws[k] ?? prevDraws[0] ?? [])
      echoSum += curDraws[k].filter((n) => prevSet.has(n)).length
      echoN++
    }
  }

  const extras = buildExtraStats(lotteryId, sorted)

  return {
    lotteryId,
    contests: sorted.length,
    hot,
    cold,
    delays,
    decades,
    evenOdd: { even, odd },
    lastEcho: { last, avgRepeat: echoN ? echoSum / echoN : 0 },
    extras: extras.list,
    extrasKind: extras.kind,
  }
}

function buildExtraStats(
  lotteryId: LotteryId,
  sorted: ContestResult[],
): { list: ExtraStat[]; kind?: DrawRadar['extrasKind'] } {
  if (lotteryId === 'timemania') {
    const map = new Map<string, { count: number; last: number }>()
    sorted.forEach((c, idx) => {
      const t = c.timeCoracao
      if (!t) return
      const cur = map.get(t) ?? { count: 0, last: idx }
      cur.count += 1
      cur.last = Math.min(cur.last, idx)
      map.set(t, cur)
    })
    const list = [...map.entries()]
      .map(([key, v]) => ({ key, label: key, count: v.count, lastAgo: v.last }))
      .sort((a, b) => b.count - a.count || a.lastAgo - b.lastAgo)
      .slice(0, 12)
    // garante times da lista vigente mesmo com 0
    for (const t of TEAMS.slice(0, 5)) {
      if (!list.some((x) => x.key === t)) {
        list.push({ key: t, label: t, count: 0, lastAgo: sorted.length })
      }
    }
    return { list: list.slice(0, 12), kind: 'team' }
  }

  if (lotteryId === 'diadesorte') {
    const map = new Map<string, { count: number; last: number }>()
    sorted.forEach((c, idx) => {
      const m = c.mesSorte
      if (!m) return
      const cur = map.get(m) ?? { count: 0, last: idx }
      cur.count += 1
      cur.last = Math.min(cur.last, idx)
      map.set(m, cur)
    })
    const list = MONTHS.map((m) => {
      const v = map.get(m) ?? { count: 0, last: sorted.length }
      return { key: m, label: m, count: v.count, lastAgo: v.last }
    }).sort((a, b) => b.count - a.count)
    return { list, kind: 'month' }
  }

  if (lotteryId === 'maismilionaria') {
    const map = new Map<number, { count: number; last: number }>()
    sorted.forEach((c, idx) => {
      for (const t of c.trevos ?? []) {
        const cur = map.get(t) ?? { count: 0, last: idx }
        cur.count += 1
        cur.last = Math.min(cur.last, idx)
        map.set(t, cur)
      }
    })
    const list = [1, 2, 3, 4, 5, 6].map((t) => {
      const v = map.get(t) ?? { count: 0, last: sorted.length }
      return { key: String(t), label: `Trevo ${t}`, count: v.count, lastAgo: v.last }
    }).sort((a, b) => b.count - a.count)
    return { list, kind: 'clover' }
  }

  return { list: [] }
}

/** Top times/meses/trevos para sugerir no Rápido. */
export function topExtraSuggestion(
  lotteryId: LotteryId,
  history: ContestResult[],
): { team?: string; month?: string; clovers?: number[] } {
  const radar = buildDrawRadar(lotteryId, history, [])
  if (radar.extrasKind === 'team' && radar.extras[0]) return { team: radar.extras[0].key }
  if (radar.extrasKind === 'month' && radar.extras[0]) return { month: radar.extras[0].key }
  if (radar.extrasKind === 'clover') {
    return { clovers: radar.extras.slice(0, 2).map((e) => Number(e.key)) }
  }
  return {}
}
