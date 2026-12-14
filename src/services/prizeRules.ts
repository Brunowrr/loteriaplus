import { LOTTERIES, TEAMS } from '../data/lotteries'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'

/** Avaliação unificada de premiação — usada por checker e backtest. */
export type PrizeEval = {
  prized: boolean
  hits: number
  hitNumbers: number[]
  cloverHits: number
  prizeLabel: string
  drawDetail?: string
  teamHit: boolean
  monthHit: boolean
  missedBy?: number
}

export function minPrizeHits(lotteryId: LotteryId): number {
  const cfg = LOTTERIES[lotteryId]
  const positive = cfg.prizeTiers.map((t) => t.hits).filter((h) => h > 0)
  if (lotteryId === 'lotomania') return 0
  return positive.length ? Math.min(...positive) : 0
}

export function teamCount(): number {
  return TEAMS.length
}

/** Chance de acertar o Time do Coração (1 time entre N). */
export function timemaniaTeamHitChance(): number {
  const n = teamCount()
  return n > 0 ? 1 / n : 0
}

/** Chance de acertar o Mês da Sorte (1 em 12). */
export function diaDeSorteMonthHitChance(): number {
  return 1 / 12
}

export function matchesCloverBand(
  cloverHits: number,
  cloverMin?: number,
  cloverMax?: number,
): boolean {
  if (cloverMin == null && cloverMax == null) return true
  const lo = cloverMin ?? 0
  const hi = cloverMax ?? 2
  return cloverHits >= lo && cloverHits <= hi
}

/**
 * Premiação oficial +Milionária (10 faixas).
 * 3+0 e 2+0 NÃO premiam.
 */
export function isMaisMilionariaPrize(hits: number, cloverHits: number): boolean {
  if (hits >= 6) return true // 6+0/1/2
  if (hits === 5) return true // 5+0/1/2
  if (hits === 4) return true // 4+0/1/2
  if (hits === 3 && cloverHits >= 1) return true // 3+1 ou 3+2
  if (hits === 2 && cloverHits >= 1) return true // 2+1 ou 2+2
  return false
}

export function maisMilionariaLabel(hits: number, cloverHits: number): string {
  if (hits === 6 && cloverHits === 2) return '6 + 2 trevos'
  if (hits === 6) return `6 acertos + ${cloverHits} trevo(s)`
  if (hits === 5 && cloverHits === 2) return '5 + 2 trevos'
  if (hits === 5) return `5 acertos + ${cloverHits} trevo(s)`
  if (hits === 4 && cloverHits === 2) return '4 + 2 trevos'
  if (hits === 4) return `4 acertos + ${cloverHits} trevo(s)`
  if (hits === 3 && cloverHits === 2) return '3 + 2 trevos'
  if (hits === 3 && cloverHits === 1) return '3 + 1 trevo'
  if (hits === 2 && cloverHits === 2) return '2 + 2 trevos'
  if (hits === 2 && cloverHits === 1) return '2 + 1 trevo'
  return `${hits} dez. + ${cloverHits} trevo(s)`
}

export function isOfficialPrize(
  lotteryId: LotteryId,
  hits: number,
  cloverHits = 0,
  extras?: { teamHit?: boolean; monthHit?: boolean },
): boolean {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    return cfg.prizeTiers.some((t) => t.hits === hits)
  }
  if (lotteryId === 'maismilionaria') {
    return isMaisMilionariaPrize(hits, cloverHits)
  }
  const min = minPrizeHits(lotteryId)
  if (hits >= min && min > 0) return true
  // Time / mês: premiação adicional oficial (faixa própria)
  if (lotteryId === 'timemania' && extras?.teamHit) return true
  if (lotteryId === 'diadesorte' && extras?.monthHit) return true
  return false
}

export function tierLabel(lotteryId: LotteryId, hits: number, cloverHits = 0): string | undefined {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    return cfg.prizeTiers.find((t) => t.hits === hits)?.label
  }
  if (lotteryId === 'maismilionaria') {
    return isMaisMilionariaPrize(hits, cloverHits)
      ? maisMilionariaLabel(hits, cloverHits)
      : undefined
  }
  return [...cfg.prizeTiers]
    .sort((a, b) => b.hits - a.hits)
    .find((t) => hits >= t.hits && t.hits > 0)?.label
}

function hitsAgainst(draw: number[], game: number[]): number {
  const set = new Set(draw)
  return game.filter((n) => set.has(n)).length
}

/**
 * Avalia um jogo contra um concurso — fonte única para checker/backtest.
 */
export function evaluatePrize(game: GeneratedGame, contest: ContestResult): PrizeEval {
  const lotteryId = game.lotteryId
  let hits = 0
  let hitNumbers: number[] = []
  let cloverHits = 0
  let drawDetail: string | undefined
  let teamHit = false
  let monthHit = false

  if (lotteryId === 'supersete') {
    const drawnCols = contest.dezenas
    hitNumbers = game.numbers.filter((n, i) => drawnCols[i] === n)
    hits = hitNumbers.length
    drawDetail = `Colunas: ${hits}/7 dígito(s) na posição`
  } else if (lotteryId === 'duplasena') {
    const h1 = game.numbers.filter((n) => contest.dezenas.includes(n))
    const hasSecond = Array.isArray(contest.dezenas2) && contest.dezenas2.length > 0
    const h2 = hasSecond
      ? game.numbers.filter((n) => contest.dezenas2!.includes(n))
      : []
    const best =
      !hasSecond || h1.length >= h2.length
        ? { hits: h1.length, nums: h1, which: '1º' as const }
        : { hits: h2.length, nums: h2, which: '2º' as const }
    hits = best.hits
    hitNumbers = best.nums
    const fmt = (arr: number[]) =>
      arr.length ? arr.map((n) => String(n).padStart(2, '0')).join('-') : '—'
    drawDetail = hasSecond
      ? `1º: ${h1.length} [${fmt(h1)}] · 2º: ${h2.length} [${fmt(h2)}] · melhor ${best.which}`
      : `1º: ${h1.length} [${fmt(h1)}] · 2º ausente — conferência incompleta`
  } else if (lotteryId === 'maismilionaria') {
    hitNumbers = game.numbers.filter((n) => contest.dezenas.includes(n))
    hits = hitNumbers.length
    const myClovers = game.extra?.clovers ?? []
    const drawnClovers = contest.trevos ?? []
    cloverHits = myClovers.filter((t) => drawnClovers.includes(t)).length
    drawDetail = `Trevos: ${cloverHits}/2`
  } else {
    hitNumbers = game.numbers.filter((n) => (contest.dezenas ?? []).includes(n))
    hits = hitNumbers.length
  }

  if (lotteryId === 'timemania' && game.extra?.team && contest.timeCoracao) {
    teamHit = game.extra.team.toLowerCase() === contest.timeCoracao.toLowerCase()
  }
  if (lotteryId === 'diadesorte' && game.extra?.month && contest.mesSorte) {
    monthHit = game.extra.month.toLowerCase() === contest.mesSorte.toLowerCase()
  }

  const prized = isOfficialPrize(lotteryId, hits, cloverHits, { teamHit, monthHit })

  let prizeLabel = 'Sem prêmio'
  if (prized) {
    if (lotteryId === 'maismilionaria') {
      prizeLabel = maisMilionariaLabel(hits, cloverHits)
    } else if (lotteryId === 'duplasena') {
      prizeLabel = `${tierLabel(lotteryId, hits) ?? `${hits} acertos`} (melhor sorteio)`
    } else if (lotteryId === 'supersete') {
      prizeLabel = tierLabel(lotteryId, hits) ?? `${hits} acertos`
    } else {
      const base = tierLabel(lotteryId, hits)
      if (base) prizeLabel = base
      else if (teamHit) prizeLabel = 'Time do Coração'
      else if (monthHit) prizeLabel = 'Mês da Sorte'
      else prizeLabel = `${hits} acertos`
    }
    if (teamHit && lotteryId === 'timemania' && hits >= minPrizeHits('timemania')) {
      prizeLabel += ' + Time'
    } else if (teamHit && lotteryId === 'timemania' && hits < minPrizeHits('timemania')) {
      prizeLabel = 'Time do Coração'
      drawDetail = drawDetail ?? 'Time do coração conferiu'
    }
    if (monthHit && lotteryId === 'diadesorte' && hits >= minPrizeHits('diadesorte')) {
      prizeLabel += ' + Mês'
    } else if (monthHit && lotteryId === 'diadesorte' && hits < minPrizeHits('diadesorte')) {
      prizeLabel = 'Mês da Sorte'
    }
  } else {
    const min = minPrizeHits(lotteryId)
    if (lotteryId === 'supersete') {
      prizeLabel = `Sem prêmio · ${hits}/7`
    } else if (lotteryId === 'maismilionaria') {
      prizeLabel = `Sem prêmio · ${hits} dez. + ${cloverHits} trevo(s)`
    } else if (lotteryId === 'lotomania') {
      prizeLabel = `Sem prêmio · ${hits} acertos`
    } else if (lotteryId === 'duplasena') {
      prizeLabel = `Sem prêmio · ${hits}/4 · melhor sorteio`
    } else {
      prizeLabel = `Sem prêmio · ${hits}/${min}`
    }
  }

  const min = minPrizeHits(lotteryId)
  const missedBy =
    prized || lotteryId === 'lotomania'
      ? undefined
      : lotteryId === 'maismilionaria'
        ? hits >= 2
          ? undefined
          : Math.max(0, 2 - hits)
        : Math.max(0, min - hits)

  return {
    prized,
    hits,
    hitNumbers,
    cloverHits,
    prizeLabel,
    drawDetail,
    teamHit,
    monthHit,
    missedBy,
  }
}

/** Score rápido só com dezenas (e trevos se houver) — para backtest de lote sem extras no jogo. */
export function scoreNumbersAgainstContest(
  lotteryId: LotteryId,
  numbers: number[],
  contest: ContestResult,
  extra?: GeneratedGame['extra'],
): { bestHits: number; prized: boolean; prizeLabel?: string; cloverHits: number } {
  const stub: GeneratedGame = {
    id: 'tmp',
    lotteryId,
    numbers,
    createdAt: '',
    extra,
  }
  const ev = evaluatePrize(stub, contest)
  return {
    bestHits: ev.hits,
    prized: ev.prized,
    prizeLabel: ev.prized ? ev.prizeLabel : undefined,
    cloverHits: ev.cloverHits,
  }
}

export { hitsAgainst }
