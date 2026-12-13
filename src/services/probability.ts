import { LOTTERIES } from '../data/lotteries'
import type { BatchPrizeOdds, GeneratedGame, LotteryId, OddsInfo } from '../types/lottery'
import { combinations, formatBigNumber, formatPercent } from './math'

export function calcOdds(lotteryId: LotteryId, pick: number, gamesCount: number): OddsInfo {
  const cfg = LOTTERIES[lotteryId]
  let total = 0

  if (lotteryId === 'supersete') {
    total = 10 ** 7
  } else if (lotteryId === 'maismilionaria') {
    total = combinations(50, pick) * combinations(6, 2)
  } else if (lotteryId === 'lotomania') {
    total = combinations(100, 50)
  } else {
    const pool = cfg.max - cfg.min + 1
    total = combinations(pool, pick)
  }

  const chanceOne = total > 0 ? 1 / total : 0
  const chanceN = total > 0 ? 1 - (1 - 1 / total) ** gamesCount : 0

  return {
    totalCombinations: total,
    chanceOneGame: `1 em ${formatBigNumber(total)}`,
    chancePercent: formatPercent(chanceOne * 100),
    chanceNGames:
      gamesCount <= 1
        ? `1 em ${formatBigNumber(total)}`
        : `~${formatPercent(chanceN * 100)} em ${gamesCount} jogos`,
    chanceNPercent: formatPercent(chanceN * 100),
    gamesCount,
  }
}

/** Probabilidade exata de k acertos (hipergeométrica / Super Sete). */
export function prizeChanceByHits(lotteryId: LotteryId, pick: number, hitsNeeded: number): number {
  const cfg = LOTTERIES[lotteryId]
  if (lotteryId === 'supersete') {
    return (combinations(7, hitsNeeded) * 9 ** (7 - hitsNeeded)) / 10 ** 7
  }
  if (lotteryId === 'maismilionaria') {
    // Aproxima só pelas dezenas (trevos à parte)
    const pool = 50
    const drawn = 6
    const needWrong = pick - hitsNeeded
    if (hitsNeeded > drawn || needWrong > pool - drawn || hitsNeeded > pick) return 0
    return (combinations(drawn, hitsNeeded) * combinations(pool - drawn, needWrong)) / combinations(pool, pick)
  }

  const pool = cfg.max - cfg.min + 1
  // drawnCount = sorteio oficial (Time 7 ≠ pick 10; Fácil cartela 16–20 ainda sorteia 15)
  const drawn = cfg.drawnCount ?? (lotteryId === 'lotomania' ? 20 : cfg.pick)
  const wrongPool = pool - drawn
  const needWrong = pick - hitsNeeded
  if (hitsNeeded > drawn || needWrong > wrongPool || hitsNeeded > pick || needWrong < 0) return 0
  return (combinations(drawn, hitsNeeded) * combinations(wrongPool, needWrong)) / combinations(pool, pick)
}

/** Alvo de cobertura condicional padrão da modalidade. */
export function defaultCoverHits(lotteryId: LotteryId): number {
  const cfg = LOTTERIES[lotteryId]
  return cfg.coverHitsDefault ?? Math.min(...cfg.prizeTiers.map((t) => t.hits).filter((h) => h > 0))
}

export type PrizeTierOdds = {
  hits: number
  label: string
  chanceOne: number
  chanceN: number
}

export type PrizeOddsSummary = {
  minHits: number
  minLabel: string
  /** Chance de acertar pelo menos a menor faixa premiada (1 jogo) */
  anyPrizeOne: number
  /** Chance de acertar pelo menos uma premiação em N jogos */
  anyPrizeN: number
  gamesCount: number
  tiers: PrizeTierOdds[]
  jackpotOne: number
  jackpotN: number
  jackpotLabel: string
}

function chanceAtLeastOne(pOne: number, gamesCount: number): number {
  if (pOne <= 0) return 0
  if (pOne >= 1) return 1
  return 1 - (1 - pOne) ** Math.max(1, gamesCount)
}

/**
 * Chance de premiação com base na quantidade de jogos (gerados ou a gerar).
 * “Qualquer prêmio” = união das faixas oficiais da modalidade.
 */
export function calcPrizeOdds(
  lotteryId: LotteryId,
  pick: number,
  gamesCount: number,
): PrizeOddsSummary {
  const cfg = LOTTERIES[lotteryId]
  const nGames = Math.max(1, gamesCount)

  // Lotomania: 0 acertos também premia — tratar à parte na soma
  const tiers = cfg.prizeTiers.map((tier) => {
    const chanceOne = prizeChanceByHits(lotteryId, pick, tier.hits)
    return {
      hits: tier.hits,
      label: tier.label,
      chanceOne,
      chanceN: chanceAtLeastOne(chanceOne, nGames),
    }
  })

  let anyPrizeOne = 0
  if (lotteryId === 'lotomania') {
    // faixas 15–20 + 0 (sem overlap)
    anyPrizeOne = tiers.reduce((acc, t) => acc + t.chanceOne, 0)
  } else {
    // faixas são "exatamente K" e disjuntas → soma = P(acertar alguma)
    anyPrizeOne = tiers.reduce((acc, t) => acc + t.chanceOne, 0)
  }

  anyPrizeOne = Math.min(1, Math.max(0, anyPrizeOne))
  const anyPrizeN = chanceAtLeastOne(anyPrizeOne, nGames)

  const minTier = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]
  const topTier = cfg.prizeTiers[0]

  return {
    minHits: minTier?.hits ?? 0,
    minLabel: minTier?.label ?? 'premiação',
    anyPrizeOne,
    anyPrizeN,
    gamesCount: nGames,
    tiers,
    jackpotOne: tiers[0]?.chanceOne ?? 0,
    jackpotN: tiers[0]?.chanceN ?? 0,
    jackpotLabel: topTier?.label ?? 'prêmio máximo',
  }
}

export function formatOddsRatio(p: number): string {
  if (p <= 0) return '—'
  if (p >= 1) return 'quase certo'
  const inv = 1 / p
  if (inv >= 10) return `1 em ${formatBigNumber(Math.round(inv))}`
  return formatPercent(p * 100)
}

export type ImproveOddsPlan = {
  quantity: number
  gamesCount: number
  currentAny: number
  improvedAny: number
  label: string
}

/**
 * Aplica filtros/histórico na montagem — a chance combinatória só muda
 * se pick ou gamesCount mudarem (use o plano de orçamento para isso).
 */
export function planPrizeStrategy(
  lotteryId: LotteryId,
  currentPick: number,
  currentGames: number,
): ImproveOddsPlan {
  const cfg = LOTTERIES[lotteryId]
  const pick = Math.max(cfg.pickMin ?? cfg.pick, currentPick)
  const games = Math.max(1, currentGames)
  const currentAny = calcPrizeOdds(lotteryId, pick, games).anyPrizeN
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'

  return {
    quantity: pick,
    gamesCount: games,
    currentAny,
    improvedAny: currentAny,
    label: `filtros + histórico · cartela ${pick} · ${games} jogo(s) · mira ${minLabel} (odds iguais se N e dezenas iguais)`,
  }
}

/** @deprecated use planPrizeStrategy — não aumenta dezenas (encarece). */
export function planImproveOdds(
  lotteryId: LotteryId,
  currentPick: number,
  currentGames: number,
): ImproveOddsPlan | null {
  return planPrizeStrategy(lotteryId, currentPick, currentGames)
}

/** @deprecated não usar para Aplicar — aumentar cartela encarece o jogo. */
export function planIncreaseCartela(
  lotteryId: LotteryId,
  currentPick: number,
  currentGames: number,
): ImproveOddsPlan | null {
  return planPrizeStrategy(lotteryId, currentPick, currentGames)
}

/** Jaccard médio entre pares de cartelas (0 = disjuntos, 1 = idênticos). */
export function avgPairwiseOverlap(games: GeneratedGame[]): number {
  if (games.length < 2) return 0
  let sum = 0
  let pairs = 0
  for (let i = 0; i < games.length; i++) {
    const a = new Set(games[i].numbers)
    for (let j = i + 1; j < games.length; j++) {
      const b = games[j].numbers
      let inter = 0
      for (const n of b) if (a.has(n)) inter += 1
      const uni = a.size + b.length - inter
      sum += uni > 0 ? inter / uni : 0
      pairs += 1
    }
  }
  return pairs ? sum / pairs : 0
}

/**
 * Chance do lote com correção de sobreposição.
 * Independência superestima a união quando as cartelas compartilham dezenas;
 * usamos N efetivo = 1 + (N-1)*(1 - overlap médio).
 */
export function calcBatchPrizeOdds(games: GeneratedGame[]): BatchPrizeOdds | null {
  if (!games.length) return null
  const lotteryId = games[0].lotteryId
  const cfg = LOTTERIES[lotteryId]
  const perGame = games.map((g) => calcPrizeOdds(lotteryId, g.numbers.length, 1))

  const missAnyIndep = perGame.reduce((acc, p) => acc * (1 - p.anyPrizeOne), 1)
  const anyPrizeIndependent = 1 - missAnyIndep

  const avgOverlap = avgPairwiseOverlap(games)
  const n = games.length
  const effectiveGames = Math.max(1, 1 + (n - 1) * (1 - avgOverlap))
  const avgAnyOne =
    perGame.reduce((s, p) => s + p.anyPrizeOne, 0) / Math.max(1, perGame.length)
  const avgJackOne =
    perGame.reduce((s, p) => s + p.jackpotOne, 0) / Math.max(1, perGame.length)

  // Correção: interpola entre 1 jogo e união independente via N efetivo
  const anyPrize = chanceAtLeastOne(avgAnyOne, effectiveGames)
  const jackpot = chanceAtLeastOne(avgJackOne, effectiveGames)

  const pick = games[0].numbers.length
  const samePick = games.every((g) => g.numbers.length === pick)
  const tierCount = perGame[0].tiers.length
  const tiers = Array.from({ length: tierCount }, (_, idx) => {
    const label = perGame[0].tiers[idx].label
    const hits = perGame[0].tiers[idx].hits
    const avgTier =
      perGame.reduce((s, p) => s + (p.tiers[idx]?.chanceOne ?? 0), 0) / perGame.length
    return { hits, label, chance: chanceAtLeastOne(avgTier, effectiveGames) }
  })

  const minTier = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]
  const overlapPct = Math.round(avgOverlap * 100)
  const summary =
    n === 1
      ? `1 jogo · ${formatPercent(anyPrize * 100)} de alguma premiação`
      : `${n} jogo(s) · ~${formatPercent(anyPrize * 100)} (N≈${effectiveGames.toFixed(1)}${
          overlapPct > 0 ? ` · overlap ${overlapPct}%` : ''
        }) · indep. ${formatPercent(anyPrizeIndependent * 100)}`

  return {
    gamesCount: n,
    pick: samePick ? pick : Math.round(games.reduce((s, g) => s + g.numbers.length, 0) / games.length),
    anyPrize,
    anyPrizeIndependent,
    jackpot,
    jackpotLabel: cfg.prizeTiers[0]?.label ?? 'máximo',
    minLabel: minTier?.label ?? 'premiação',
    tiers,
    avgOverlap,
    effectiveGames,
    summary,
  }
}

/**
 * Não altera cartela nem jogos — só confirma os valores do usuário.
 * A estratégia de premiação fica nos filtros + geração a partir do pool.
 */
export function tuneFiltersForPrizeChance(
  lotteryId: LotteryId,
  quantity: number,
  gamesCount: number,
): { quantity: number; gamesCount: number; tuned: boolean; label: string } {
  const cfg = LOTTERIES[lotteryId]
  const pickMin = cfg.pickMin ?? cfg.pick
  const pickMax = cfg.pickMax ?? cfg.pick
  const q = Math.min(pickMax, Math.max(pickMin, quantity))
  const g = Math.max(1, Math.min(20, gamesCount))
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'
  const maxLabel = cfg.prizeTiers[0]?.label ?? 'máxima'
  return {
    quantity: q,
    gamesCount: g,
    tuned: false,
    label: `cartela ${q} · ${g} jogo(s) · ${minLabel}→${maxLabel}`,
  }
}

/**
 * Usa o pool do usuário com a cartela e qtd. de jogos que ele escolheu.
 * Não aumenta dezenas (evita encarecer).
 */
export function optimizeFromSelectedPool(
  lotteryId: LotteryId,
  selectedCount: number,
  currentQuantity: number,
  currentGames: number,
): { quantity: number; gamesCount: number; label: string; minChance: number } | null {
  if (selectedCount <= 0) return null

  const cfg = LOTTERIES[lotteryId]
  const pickMin = cfg.pickMin ?? cfg.pick
  const pickMax = cfg.pickMax ?? cfg.pick
  const quantity = Math.min(pickMax, Math.max(pickMin, currentQuantity))
  const gamesCount = Math.max(1, currentGames)

  if (selectedCount < pickMin) return null

  const minChance = calcPrizeOdds(lotteryId, quantity, gamesCount).anyPrizeN
  const minLabel = [...cfg.prizeTiers].sort((a, b) => a.hits - b.hits)[0]?.label ?? 'mínima'
  const maxLabel = cfg.prizeTiers[0]?.label ?? 'máxima'

  return {
    quantity,
    gamesCount,
    minChance,
    label: `pool ${selectedCount} · cartela ${quantity} · ${gamesCount} jogo(s) · ${minLabel}→${maxLabel}`,
  }
}
