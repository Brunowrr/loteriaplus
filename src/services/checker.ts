import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'
import {
  evaluatePrize,
  isOfficialPrize,
  matchesCloverBand,
  minPrizeHits,
  tierLabel,
} from './prizeRules'

export { isOfficialPrize, minPrizeHits, tierLabel }

/** Faixa parseada de uma descrição oficial / espelho — sem substring frágil. */
export type ParsedRateioFaixa = {
  hits?: number
  clovers?: number
  cloverMin?: number
  cloverMax?: number
  named?: 'sena' | 'quina' | 'quadra' | 'terno' | 'time' | 'mes'
}

const NAMED_HITS: Record<NonNullable<ParsedRateioFaixa['named']>, number | undefined> = {
  sena: 6,
  quina: 5,
  quadra: 4,
  terno: 3,
  time: undefined,
  mes: undefined,
}

/**
 * Extrai hits/trevos de `descricaoFaixa` de forma estruturada.
 * Evita `includes("1")` casar com "15 acertos", "11", etc.
 */
export function parseRateioFaixa(descricao: string): ParsedRateioFaixa | null {
  const raw = descricao.trim()
  if (!raw) return null
  const d = raw.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

  // +Mil / espelhos: "6 + 2", "6+2 trevos", "5 acertos + 1 trevo"
  const plus = d.match(/(\d+)\s*\+\s*(\d+)/)
  if (plus) {
    return {
      hits: Number(plus[1]),
      clovers: Number(plus[2]),
      cloverMin: Number(plus[2]),
      cloverMax: Number(plus[2]),
    }
  }

  const acertos = d.match(/(?:^|[^\d])(\d{1,2})\s*acert/)
  if (acertos) {
    return { hits: Number(acertos[1]) }
  }

  // "faixa 1" sozinho não dá hits — deixa para índice
  if (/\btime\b/.test(d) || /coracao/.test(d)) return { named: 'time' }
  if (/\bmes\b/.test(d) && /sorte/.test(d)) return { named: 'mes' }

  if (/\bsena\b/.test(d)) return { named: 'sena', hits: 6 }
  if (/\bquina\b/.test(d)) return { named: 'quina', hits: 5 }
  if (/\bquadra\b/.test(d)) return { named: 'quadra', hits: 4 }
  if (/\bterno\b/.test(d)) return { named: 'terno', hits: 3 }

  return null
}

function rateioMatchesEval(
  parsed: ParsedRateioFaixa,
  lotteryId: LotteryId,
  hits: number,
  cloverHits: number,
  extras?: { teamHit?: boolean; monthHit?: boolean },
): boolean {
  if (parsed.named === 'time') return lotteryId === 'timemania' && !!extras?.teamHit
  if (parsed.named === 'mes') return lotteryId === 'diadesorte' && !!extras?.monthHit

  if (lotteryId === 'maismilionaria') {
    if (parsed.hits != null && parsed.hits !== hits) return false
    if (parsed.clovers != null) return parsed.clovers === cloverHits
    if (parsed.cloverMin != null || parsed.cloverMax != null) {
      return matchesCloverBand(cloverHits, parsed.cloverMin, parsed.cloverMax)
    }
    return false
  }

  if (parsed.hits != null) return parsed.hits === hits

  if (parsed.named) {
    const namedHits = NAMED_HITS[parsed.named]
    return namedHits != null && namedHits === hits
  }
  return false
}

export type RateioLookup = {
  value?: number
  matched: boolean
  reason?: string
}

/**
 * Resolve valor oficial da faixa a partir de `listaRateioPremio`.
 * Comparação estruturada — nunca inventa valor; se ambíguo/ausente, `matched: false`.
 */
export function resolveRateioValue(
  contest: ContestResult,
  lotteryId: LotteryId,
  hits: number,
  opts?: {
    cloverHits?: number
    prizeLabel?: string
    teamHit?: boolean
    monthHit?: boolean
  },
): RateioLookup {
  const list = contest.listaRateioPremio ?? []
  if (!list.length) {
    return { matched: false, reason: 'sem listaRateioPremio no concurso' }
  }

  const cloverHits = opts?.cloverHits ?? 0
  const extras = { teamHit: opts?.teamHit, monthHit: opts?.monthHit }

  const structural: { index: number; valor: number }[] = []
  for (let i = 0; i < list.length; i++) {
    const row = list[i]
    const parsed = parseRateioFaixa(row.descricaoFaixa ?? '')
    if (!parsed) continue
    if (rateioMatchesEval(parsed, lotteryId, hits, cloverHits, extras)) {
      structural.push({ index: i, valor: Number(row.valorPremio) || 0 })
    }
  }

  if (structural.length === 1) {
    const v = structural[0].valor
    if (v > 0) return { matched: true, value: v }
    return { matched: false, reason: 'faixa encontrada sem valorPremio (>0)' }
  }
  if (structural.length > 1) {
    return { matched: false, reason: 'múltiplas faixas estruturais — não atribuído' }
  }

  // Fallback: ordem das faixas oficiais do config (faixa 1 = topo)
  const tiers = LOTTERIES[lotteryId].prizeTiers
  if (lotteryId === 'maismilionaria') {
    const tierIdx = tiers.findIndex(
      (t) => t.hits === hits && matchesCloverBand(cloverHits, t.cloverMin, t.cloverMax),
    )
    if (tierIdx >= 0 && tierIdx < list.length) {
      const v = Number(list[tierIdx].valorPremio) || 0
      if (v > 0) return { matched: true, value: v }
      return { matched: false, reason: 'faixa por índice sem valorPremio' }
    }
  } else if (
    lotteryId !== 'timemania' &&
    lotteryId !== 'diadesorte' &&
    !(opts?.teamHit || opts?.monthHit)
  ) {
    // Mesma ordem de prizeTiers (maior hits primeiro no config)
    const tierIdx = tiers.findIndex((t) => {
      if (lotteryId === 'lotomania') return t.hits === hits
      return t.hits === hits && t.hits > 0
    })
    if (tierIdx >= 0 && tierIdx < list.length) {
      // Só usa índice se a descrição da linha não contradisser (quando parseável)
      const row = list[tierIdx]
      const parsed = parseRateioFaixa(row.descricaoFaixa ?? '')
      if (!parsed || rateioMatchesEval(parsed, lotteryId, hits, cloverHits, extras)) {
        const v = Number(row.valorPremio) || 0
        if (v > 0) return { matched: true, value: v }
      }
    }
  }

  return {
    matched: false,
    reason: 'faixa não identificada nos dados oficiais — valor não atribuído',
  }
}

/** @deprecated use resolveRateioValue — mantido para compat mínima */
function rateioValue(
  contest: ContestResult,
  lotteryId: LotteryId,
  hits: number,
  label?: string,
  cloverHits = 0,
): number | undefined {
  return resolveRateioValue(contest, lotteryId, hits, {
    cloverHits,
    prizeLabel: label,
  }).value
}

export function checkGame(game: GeneratedGame, contest: ContestResult): GeneratedGame {
  const ev = evaluatePrize(game, contest)

  // Dupla incompleta: não inventa conferência do 2º sorteio
  if (game.lotteryId === 'duplasena' && !contest.dezenas2?.length) {
    return {
      ...game,
      checked: true,
      hits: ev.hits,
      hitNumbers: ev.hitNumbers,
      prizeLabel: 'Conferência incompleta — 2º sorteio ausente',
      matchedContest: contest.concurso,
      prized: false,
      missedBy: ev.missedBy,
      drawDetail: ev.drawDetail,
      prizeAmount: undefined,
    }
  }

  const lookup = ev.prized
    ? resolveRateioValue(contest, game.lotteryId, ev.hits, {
        cloverHits: ev.cloverHits,
        prizeLabel: ev.prizeLabel,
        teamHit: ev.teamHit,
        monthHit: ev.monthHit,
      })
    : { matched: false as const }

  const money = lookup.matched ? lookup.value : undefined
  const prizeAmount = money != null && money > 0 ? money : ev.prized ? 0 : undefined
  let prizeLabel = ev.prizeLabel
  if (money != null && money > 0) {
    prizeLabel = `${prizeLabel} · ${money.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })}`
  } else if (ev.prized && !lookup.matched) {
    // Premiado pela regra, sem valor oficial confiável
    prizeLabel = `${prizeLabel} · valor não informado na fonte`
  }

  return {
    ...game,
    checked: true,
    hits: ev.hits,
    hitNumbers: ev.hitNumbers,
    prizeLabel,
    matchedContest: contest.concurso,
    prized: ev.prized,
    missedBy: ev.missedBy,
    drawDetail: ev.drawDetail,
    prizeAmount,
  }
}

/** Resumo do grupo vs resultado: melhor jogo e quanto faltou. */
export function compareGroupToResult(games: GeneratedGame[]): {
  bestHits: number
  prizedCount: number
  missedBy?: number
  minNeeded: number
  summary: string
} {
  if (!games.length) {
    return { bestHits: 0, prizedCount: 0, minNeeded: 0, summary: 'Sem jogos' }
  }
  const lotteryId = games[0].lotteryId
  const minNeeded = minPrizeHits(lotteryId)
  const bestHits = Math.max(0, ...games.map((g) => g.hits ?? 0))
  const prizedCount = games.filter((g) => g.prized).length
  const missedBy = prizedCount > 0 ? undefined : Math.max(0, minNeeded - bestHits)
  const summary =
    prizedCount > 0
      ? `${prizedCount} premiado(s) · melhor ${bestHits} pts`
      : missedBy != null && missedBy > 0
        ? `Melhor ${bestHits} pts · faltaram ${missedBy} p/ faixa mínima (${minNeeded})`
        : `Melhor ${bestHits} pts · sem faixa premiada`
  return { bestHits, prizedCount, missedBy, minNeeded, summary }
}

export type { LotteryId }

export { rateioValue }
