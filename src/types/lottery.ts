export type LotteryId =
  | 'megasena'
  | 'lotofacil'
  | 'quina'
  | 'lotomania'
  | 'timemania'
  | 'diadesorte'
  | 'duplasena'
  | 'supersete'
  | 'maismilionaria'

export type FilterMode = 'select' | 'fix' | 'exclude'

export interface LotteryFilterSupport {
  fix: boolean
  exclude: boolean
  evenOdd: boolean
  sumRange: boolean
  consecutive: boolean
  hotBias: boolean
  teams?: boolean
  months?: boolean
  clovers?: boolean
  columns?: boolean
}

export interface LotteryConfig {
  id: LotteryId
  name: string
  shortName: string
  color: string
  colorSoft: string
  apiSlug: string
  min: number
  max: number
  pick: number
  pickMin?: number
  pickMax?: number
  /** Quantidade sorteada no concurso (pode diferir do pick do volante) */
  drawnCount: number
  /** Alvo típico de cobertura condicional (fechamento) */
  coverHitsDefault?: number
  zeroPad: boolean
  filters: LotteryFilterSupport
  /**
   * Faixas oficiais. Para +Milionária use cloverMin/cloverMax
   * (ex.: 6+2 → hits:6, cloverMin:2, cloverMax:2).
   */
  prizeTiers: {
    hits: number
    label: string
    cloverMin?: number
    cloverMax?: number
  }[]
  description: string
}

export type StrategyId =
  | 'pares'
  | 'impares'
  | 'primos'
  | 'nao_primos'
  | 'fibonacci'
  | 'multiplos_3'
  | 'multiplos_5'
  | 'baixos'
  | 'altos'
  | 'moldura'
  | 'miolo'
  | 'sem_consecutivos'
  | 'espalhar_dezenas'
  | 'repetir_ultimo'
  | 'evitar_ultimo'
  | 'finais_variados'
  | 'lotofacil_linhas'
  | 'lotofacil_colunas'
  | 'supersete_pares'
  | 'supersete_impares'
  | 'supersete_sem_rep'
  | 'decades_balance'
  | 'priorizar_atrasadas'
  | 'evitar_atraso_extremo'
  | 'anti_historico'

export type PrizeFocus = 'min' | 'balanced' | 'jackpot'

export interface GameFilters {
  fixed: number[]
  excluded: number[]
  selected: number[]
  strategies: StrategyId[]
  evenOdd: 'any' | 'balanced' | 'moreEven' | 'moreOdd'
  sumMin: number
  sumMax: number
  /** Se true, não sobrescreve a soma automática do histórico */
  sumUserOverride?: boolean
  maxConsecutive: number
  hotBias: number
  team?: string
  month?: string
  clovers?: number[]
  /** Super Sete legado: 1 dígito travado por coluna (−1 = livre). */
  columns?: number[]
  /**
   * Super Sete volante: dígitos marcados por coluna (0–9, até 3).
   * Fonte da UI; `columns` espelha quando há exatamente 1 dígito.
   */
  columnPicks?: number[][]
  quantity: number
  gamesCount: number
  /** Mira faixa mínima, equilíbrio ou jackpot na montagem do lote */
  prizeFocus?: PrizeFocus
  /** Minimiza overlap entre jogos do lote */
  coverage?: boolean
  /** Roda/cobertura a partir do pool (ainda respeita filtros) */
  useWheel?: boolean
  /** Evita padrões populares (sequência, aniversário…) */
  avoidPopular?: boolean
}

export interface FrequencyStat {
  number: number
  count: number
  percent: number
}

/** Estado honesto dos dados oficiais (≠ data do sorteio). */
export type DataFreshness = 'updated' | 'stale' | 'unavailable' | 'incomplete'

/** Meta de origem/frescor — preenchida pelo cliente API (opcional em fixtures). */
export type ContestFetchMeta = {
  source: 'dev-proxy' | 'caixa' | 'mirror' | 'cache' | 'bff'
  /** Fonte de rede original quando `source === 'cache'`. */
  networkSource?: 'dev-proxy' | 'caixa' | 'mirror' | 'bff'
  /** Quando o payload foi obtido da rede (não confundir com data do sorteio). */
  fetchedAt: number
  /** Quando a app consultou/serviu este dado. */
  queriedAt?: number
  fromCache: boolean
  freshness?: DataFreshness
}

export interface ContestResult {
  concurso: number
  data: string
  dezenas: number[]
  dezenas2?: number[]
  trevos?: number[]
  timeCoracao?: string
  mesSorte?: string
  acumulado: boolean
  valorEstimadoProximoConcurso: number
  valorArrecadado: number
  listaRateioPremio: {
    faixa: number
    descricaoFaixa: string
    numeroDeGanhadores: number
    valorPremio: number
  }[]
  dataProximoConcurso?: string
  numeroConcursoProximo?: number
  /** Origem e horário da busca (API) */
  meta?: ContestFetchMeta
}

export type NumberTemperature = 'hot' | 'cold' | 'neutral'

export interface FilterCheck {
  key: string
  label: string
  detail: string
  ok: boolean
  active: boolean
}

export interface NumberHistoryInfo {
  number: number
  appearances: number
  lastContest?: number
  lastDate?: string
  contests: number[]
}

export interface ContestOverlap {
  concurso: number
  data: string
  shared: number[]
  count: number
}

export interface HistoryCompare {
  contestsAnalyzed: number
  lastContest?: ContestOverlap
  overlaps: ContestOverlap[]
  perNumber: NumberHistoryInfo[]
  repeatedFromLast: number[]
  neverInWindow: number[]
}

export interface GameAnalysis {
  temperatures: {
    number: number
    temperature: NumberTemperature
    count: number
    percent: number
  }[]
  hotNumbers: number[]
  coldNumbers: number[]
  neutralNumbers: number[]
  sum: number
  even: number
  odd: number
  consecutive: number
  filterChecks: FilterCheck[]
  allFiltersOk: boolean
  summary: string
  history?: HistoryCompare
  /** Por que estas dezenas (histórico, soma, pool, estratégias…) */
  reasons?: string[]
}

export interface BatchPrizeOdds {
  gamesCount: number
  pick: number
  /** Probabilidade de pelo menos 1 premiação neste lote */
  anyPrize: number
  /** Estimativa sob independência (otimista se houver sobreposição) */
  anyPrizeIndependent?: number
  jackpot: number
  jackpotLabel: string
  minLabel: string
  tiers: { hits: number; label: string; chance: number }[]
  /** Sobreposição média (Jaccard) entre cartelas do lote */
  avgOverlap?: number
  /** N efetivo após correção de correlação */
  effectiveGames?: number
  summary: string
}

export interface GeneratedGame {
  id: string
  lotteryId: LotteryId
  numbers: number[]
  extra?: {
    team?: string
    month?: string
    clovers?: number[]
    columns?: number[]
  }
  analysis?: GameAnalysis
  /** Chance real do lote em que este jogo foi gerado */
  batchOdds?: BatchPrizeOdds
  /** Jogos gerados juntos compartilham o mesmo lote */
  batchId?: string
  createdAt: string
  targetContest?: number
  checked?: boolean
  hits?: number
  hitNumbers?: number[]
  prizeLabel?: string
  matchedContest?: number
  /** true só se bateu faixa oficial de premiação */
  prized?: boolean
  /** Quantos pontos faltaram para a faixa mínima (se não premiou) */
  missedBy?: number
  /** Detalhe extra (ex.: 1º/2º sorteio Dupla, trevos) */
  drawDetail?: string
  /** Estratégias ativas na geração (p/ histórico de desempenho) */
  strategyTags?: string[]
  /** Marcado como comprado na lotérica */
  purchased?: boolean
  purchasedAt?: string
  /** Valor do prêmio (rateio) quando conferido e premiado */
  prizeAmount?: number
}

export interface OddsInfo {
  totalCombinations: number
  /** Universo do bilhete (dezenas × mês/time quando aplicável) */
  ticketSpace?: number
  chanceOneGame: string
  chancePercent: string
  chanceNGames: string
  chanceNPercent: string
  gamesCount: number
}
