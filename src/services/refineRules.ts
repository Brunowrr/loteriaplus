import type { LotteryId, StrategyId } from '../types/lottery'

/** Perfil de refino / subir faixa — regras próprias de cada modalidade. */
export type RefineProfile = {
  /** Tamanho do pool de dezenas para o próximo lote */
  poolCap: number
  /** Quão perto da faixa mínima entra em “quase-prêmio” */
  nearGap: number
  /**
   * Hits mínimos (além de já premiado) para modo subir faixa.
   * Ex.: Lotomania sobe só a partir de 15; 0 acertos premiado não “sobe”.
   */
  climbFloor: number | 'minPrize'
  /** Quantas dezenas do que bateu ficam fixas */
  fixCount: (bestHits: number, pick: number) => number
  gamesClimb: (prevCount: number) => number
  gamesNear: (prevCount: number) => number
  gamesVolume: (prevCount: number) => number
  /** Estratégias extras no subir faixa */
  climbStrategies: StrategyId[]
  /** Preferir vários jogos simples em vez de cartela cara */
  preferSimpleVolume: boolean
  /** Texto curto na UI Meus jogos */
  tip: string
  climbHint: (bestHits: number, target: number, fixed: number, topLabel: string) => string
  nearHint: (bestHits: number, missing: number, minLabel: string) => string
}

function clampGames(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

export const REFINE_PROFILES: Record<LotteryId, RefineProfile> = {
  lotofacil: {
    poolCap: 20,
    nearGap: 3,
    climbFloor: 'minPrize',
    fixCount: (bestHits) => Math.max(8, bestHits - 3),
    gamesClimb: (n) => clampGames(n + 4, 8, 14),
    gamesNear: (n) => clampGames(n + 3, 6, 12),
    gamesVolume: (n) => clampGames(n + 3, 6, 12),
    climbStrategies: [
      'lotofacil_linhas',
      'lotofacil_colunas',
      'espalhar_dezenas',
      'finais_variados',
    ],
    preferSimpleVolume: true,
    tip: 'Na Fácil, vários jogos simples costumam render mais que cartela cara. A chance de 15 é baixíssima.',
    climbHint: (h, t, fixed) =>
      `Você já premiou com ${h}. Fixamos ${fixed} dezenas que bateram e geramos cartelas cobrindo o pool — caminho barato para tentar ${t}/14/15.`,
    nearHint: (h, miss, minLabel) =>
      `Pool das dezenas que mais bateram · faltaram ~${miss} p/ ${minLabel} (hoje ${h} pts).`,
  },

  megasena: {
    poolCap: 16,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) =>
      bestHits >= 5 ? Math.min(4, pick - 2) : Math.min(3, pick - 2),
    gamesClimb: (n) => clampGames(n + 4, 6, 12),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'moldura', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: 'Quadra→Quina→Sena: fixe o núcleo que bateu e varie 2–3 dezenas. Volume de jogos simples costuma ser mais eficiente que múltipla cara.',
    climbHint: (h, t, fixed, top) =>
      `Premiou na faixa de ${h} acertos. Núcleo de ${fixed} dezenas fixas + volume para mirar ${t}+ (topo: ${top}).`,
    nearHint: (h, miss, minLabel) =>
      `Quase ${minLabel}: ${h} pts · faltaram ~${miss}. Reforçamos as dezenas que mais bateram.`,
  },

  quina: {
    poolCap: 18,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) =>
      bestHits >= 4 ? Math.min(3, pick - 1) : Math.min(2, pick - 1),
    gamesClimb: (n) => clampGames(n + 4, 6, 12),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'moldura', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: 'Duque→Terno→Quadra→Quina: suba um degrau por vez fixando o que já acertou e espalhando o restante no 1–80.',
    climbHint: (h, t, fixed, top) =>
      `Já premiou com ${h}. Fixamos ${fixed} dezenas e geramos volume para tentar ${t}+ (topo: ${top}).`,
    nearHint: (h, miss, minLabel) =>
      `${h} pts · faltaram ~${miss} p/ ${minLabel}. Pool prioriza o que bateu.`,
  },

  duplasena: {
    poolCap: 16,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) =>
      bestHits >= 5 ? Math.min(4, pick - 2) : Math.min(3, pick - 2),
    gamesClimb: (n) => clampGames(n + 4, 6, 12),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'moldura', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: 'Dois sorteios: o refino usa o melhor resultado do lote. Mesma lógica da Mega — núcleo fixo + volume.',
    climbHint: (h, t, fixed, top) =>
      `Melhor faixa do lote: ${h} acertos. ${fixed} fixas + cobertura para mirar ${t}+ (${top}).`,
    nearHint: (h, miss, minLabel) =>
      `Quase ${minLabel} (melhor ${h}, faltaram ~${miss}). Refino com dezenas que bateram em qualquer sorteio.`,
  },

  diadesorte: {
    poolCap: 16,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) => Math.min(Math.max(3, bestHits - 1), pick - 2),
    gamesClimb: (n) => clampGames(n + 3, 5, 10),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: '4→5→6→7: mantenha o mês de sorte se ajudou e varie 1–2 dezenas do núcleo.',
    climbHint: (h, t, fixed) =>
      `Premiou com ${h}. Núcleo de ${fixed} dezenas + volume para ${t}+. Mês de sorte do melhor jogo é reaproveitado quando houver.`,
    nearHint: (h, miss, minLabel) =>
      `${h} pts · ~${miss} p/ ${minLabel}. Dezenas quentes do lote entram no pool.`,
  },

  timemania: {
    poolCap: 18,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) => Math.min(Math.max(3, bestHits - 1), pick - 3),
    gamesClimb: (n) => clampGames(n + 3, 5, 10),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'moldura', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: '3→…→7 acertos: fixe o que bateu e mantenha o Time do Coração do melhor jogo quando possível.',
    climbHint: (h, t, fixed) =>
      `Já premiou com ${h}. ${fixed} dezenas fixas + volume para ${t}+. Time do melhor jogo é reaproveitado.`,
    nearHint: (h, miss, minLabel) =>
      `Quase ${minLabel}: ${h} pts, faltaram ~${miss}.`,
  },

  lotomania: {
    poolCap: 60,
    nearGap: 3,
    climbFloor: 15, // 0 acertos também premia — não trata como “subir”
    fixCount: (bestHits) => Math.min(35, Math.max(20, bestHits - 2)),
    gamesClimb: (n) => clampGames(n + 2, 4, 8),
    gamesNear: (n) => clampGames(n + 2, 4, 8),
    gamesVolume: (n) => clampGames(n + 2, 4, 8),
    climbStrategies: ['pares', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: true,
    tip: 'Na Mania o alvo útil é 15–20 (ou 0). Subir faixa vale de 15 em diante; 0 acertos usa reforço de cobertura.',
    climbHint: (h, t, fixed) =>
      `Você está em ${h} acertos. Mantemos ~${fixed} dezenas que bateram e regeneramos o restante do bolão de 50 para mirar ${t}+.`,
    nearHint: (h, missing) =>
      `Melhor ${h} no lote. Ajuste o bolão com as dezenas que mais bateram (folga ~${missing} p/ 15).`,
  },

  supersete: {
    poolCap: 10, // dígitos 0–9
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: () => 0, // trava por coluna, não por “fixo” global
    gamesClimb: (n) => clampGames(n + 4, 6, 12),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['supersete_sem_rep'],
    preferSimpleVolume: true,
    tip: '3→…→7 colunas: trava os dígitos que já acertaram na posição e sorteia o restante.',
    climbHint: (h, t, _f, top) =>
      `${h} colunas certas. Travamos as posições que bateram e regeneramos as outras para mirar ${t}+ (${top}).`,
    nearHint: (h, miss, minLabel) =>
      `${h}/7 colunas · faltaram ~${miss} p/ ${minLabel}.`,
  },

  maismilionaria: {
    poolCap: 16,
    nearGap: 2,
    climbFloor: 'minPrize',
    fixCount: (bestHits, pick) =>
      bestHits >= 5 ? Math.min(4, pick - 2) : Math.min(3, pick - 2),
    gamesClimb: (n) => clampGames(n + 3, 5, 10),
    gamesNear: (n) => clampGames(n + 3, 5, 10),
    gamesVolume: (n) => clampGames(n + 3, 5, 10),
    climbStrategies: ['pares', 'moldura', 'espalhar_dezenas', 'finais_variados'],
    preferSimpleVolume: false,
    tip: 'Faixas misturam dezenas + trevos. O refino mantém dezenas que bateram e os trevos do melhor jogo quando houver.',
    climbHint: (h, t, fixed, top) =>
      `${h} dezenas no melhor jogo. ${fixed} fixas + trevos reaproveitados para mirar ${t}+ (${top}).`,
    nearHint: (h, miss, minLabel) =>
      `${h} pts · ~${miss} p/ faixa útil (${minLabel}). Inclui trevos do lote quando existirem.`,
  },
}

export function getRefineProfile(lotteryId: LotteryId): RefineProfile {
  return REFINE_PROFILES[lotteryId]
}

/** Trava colunas do Super Sete que bateram (a partir do melhor jogo). */
export function lockSuperSeteColumns(numbers: number[], hitNumbers?: number[]): number[] {
  const budget = new Map<number, number>()
  for (const n of hitNumbers ?? []) {
    budget.set(n, (budget.get(n) ?? 0) + 1)
  }
  return numbers.map((n) => {
    const left = budget.get(n) ?? 0
    if (left > 0) {
      budget.set(n, left - 1)
      return n
    }
    return -1
  })
}
