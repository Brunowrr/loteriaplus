import { LOTTERIES } from '../data/lotteries'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'

export function minPrizeHits(lotteryId: LotteryId): number {
  const cfg = LOTTERIES[lotteryId]
  const positive = cfg.prizeTiers.map((t) => t.hits).filter((h) => h > 0)
  if (lotteryId === 'lotomania') return 0 // 0 também premia; mínimo “útil” tratado à parte
  return positive.length ? Math.min(...positive) : 0
}

export function isOfficialPrize(lotteryId: LotteryId, hits: number, cloverHits = 0): boolean {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    return cfg.prizeTiers.some((t) => t.hits === hits)
  }
  if (lotteryId === 'maismilionaria') {
    // Faixas oficiais simplificadas: 6+2, 6+1/0, 5+2/1/0, 4+2/1, 3+2
    if (hits >= 6 && cloverHits >= 0) return true
    if (hits === 5) return true
    if (hits === 4 && cloverHits >= 1) return true
    if (hits === 3 && cloverHits >= 2) return true
    return false
  }
  const min = minPrizeHits(lotteryId)
  return hits >= min
}

function tierLabel(lotteryId: LotteryId, hits: number): string | undefined {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'lotomania') {
    return cfg.prizeTiers.find((t) => t.hits === hits)?.label
  }
  return [...cfg.prizeTiers]
    .sort((a, b) => b.hits - a.hits)
    .find((t) => hits >= t.hits && t.hits > 0)?.label
}

function rateioValue(contest: ContestResult, hits: number, label?: string): number | undefined {
  const hitStr = String(hits)
  const byHits = contest.listaRateioPremio.find((r) =>
    r.descricaoFaixa?.toLowerCase().includes(hitStr),
  )
  if (byHits && byHits.valorPremio > 0) return byHits.valorPremio
  if (label) {
    const low = label.toLowerCase()
    const byLabel = contest.listaRateioPremio.find((r) =>
      r.descricaoFaixa?.toLowerCase().includes(low.split(' ')[0] ?? ''),
    )
    if (byLabel && byLabel.valorPremio > 0) return byLabel.valorPremio
  }
  return undefined
}

export function checkGame(game: GeneratedGame, contest: ContestResult): GeneratedGame {
  let hits = 0
  let hitNumbers: number[] = []
  let cloverHits = 0
  let drawDetail: string | undefined
  let prizeLabel = 'Sem prêmio'
  let prized = false

  if (game.lotteryId === 'supersete') {
    const drawnCols = contest.dezenas
    hitNumbers = game.numbers.filter((n, i) => drawnCols[i] === n)
    hits = hitNumbers.length
    prized = isOfficialPrize('supersete', hits)
    prizeLabel = prized ? (tierLabel('supersete', hits) ?? `${hits} acertos`) : `Sem prêmio · ${hits}/3`
    drawDetail = `Colunas: ${hits} dígito(s) na posição`
  } else if (game.lotteryId === 'duplasena') {
    const h1 = game.numbers.filter((n) => contest.dezenas.includes(n))
    const h2 = contest.dezenas2
      ? game.numbers.filter((n) => contest.dezenas2!.includes(n))
      : []
    const best = h1.length >= h2.length ? { hits: h1.length, nums: h1, which: '1º' } : { hits: h2.length, nums: h2, which: '2º' }
    hits = best.hits
    hitNumbers = best.nums
    prized = isOfficialPrize('duplasena', hits)
    prizeLabel = prized
      ? `${tierLabel('duplasena', hits) ?? `${hits} acertos`} (${best.which} sorteio)`
      : `Sem prêmio · ${hits}/4 · melhor no ${best.which}`
    const fmt = (arr: number[]) =>
      arr.length ? arr.map((n) => String(n).padStart(2, '0')).join('-') : '—'
    drawDetail = `1º sorteio: ${h1.length} acerto(s) [${fmt(h1)}] · 2º sorteio: ${h2.length} acerto(s) [${fmt(h2)}] · melhor: ${best.which}`
  } else if (game.lotteryId === 'maismilionaria') {
    hitNumbers = game.numbers.filter((n) => contest.dezenas.includes(n))
    hits = hitNumbers.length
    const myClovers = game.extra?.clovers ?? []
    const drawnClovers = contest.trevos ?? []
    cloverHits = myClovers.filter((t) => drawnClovers.includes(t)).length
    prized = isOfficialPrize('maismilionaria', hits, cloverHits)
    if (prized) {
      if (hits === 6 && cloverHits === 2) prizeLabel = '6 + 2 trevos'
      else if (hits === 6) prizeLabel = `6 acertos + ${cloverHits} trevo(s)`
      else if (hits === 5) prizeLabel = `5 acertos + ${cloverHits} trevo(s)`
      else if (hits === 4) prizeLabel = `4 + ${cloverHits} trevo(s)`
      else prizeLabel = `3 + 2 trevos`
    } else {
      prizeLabel = `Sem prêmio · ${hits} dez. + ${cloverHits} trevo(s)`
    }
    drawDetail = `Trevos: ${cloverHits}/2`
  } else {
    hitNumbers = game.numbers.filter((n) => contest.dezenas.includes(n))
    hits = hitNumbers.length
    prized = isOfficialPrize(game.lotteryId, hits)
    if (prized) {
      prizeLabel = tierLabel(game.lotteryId, hits) ?? `${hits} acertos`
    } else {
      const min = minPrizeHits(game.lotteryId)
      prizeLabel =
        game.lotteryId === 'lotomania'
          ? `Sem prêmio · ${hits} acertos`
          : `Sem prêmio · ${hits}/${min}`
    }
  }

  // Extras Timemania / Dia de Sorte
  if (game.lotteryId === 'timemania' && game.extra?.team && contest.timeCoracao) {
    if (game.extra.team.toLowerCase() === contest.timeCoracao.toLowerCase()) {
      prizeLabel += ' + Time'
      if (!prized && hits < minPrizeHits('timemania')) {
        // time sozinho não conta como faixa de dezenas, mas anota
        drawDetail = 'Time do coração conferiu'
      }
    }
  }
  if (game.lotteryId === 'diadesorte' && game.extra?.month && contest.mesSorte) {
    if (game.extra.month.toLowerCase() === contest.mesSorte.toLowerCase()) {
      prizeLabel += ' + Mês'
    }
  }

  const money = prized ? rateioValue(contest, hits, prizeLabel) : undefined
  const prizeAmount = money != null && money > 0 ? money : prized ? 0 : undefined
  if (money != null && money > 0) {
    prizeLabel = `${prizeLabel} · ${money.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    })}`
  }

  const min = minPrizeHits(game.lotteryId)
  const missedBy =
    prized || game.lotteryId === 'lotomania'
      ? undefined
      : game.lotteryId === 'maismilionaria'
        ? hits >= 4
          ? undefined
          : Math.max(0, 4 - hits)
        : Math.max(0, min - hits)

  return {
    ...game,
    checked: true,
    hits,
    hitNumbers,
    prizeLabel,
    matchedContest: contest.concurso,
    prized,
    missedBy,
    drawDetail,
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
