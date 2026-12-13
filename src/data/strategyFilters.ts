import type { GameFilters, LotteryId, StrategyId } from '../types/lottery'
import { LOTTERIES } from './lotteries'

export type { StrategyId }

export interface StrategyDef {
  id: StrategyId
  label: string
  hint: string
  group: 'tipo' | 'faixa' | 'padrao' | 'historico' | 'especial'
}

export const STRATEGY_DEFS: Record<StrategyId, StrategyDef> = {
  pares: { id: 'pares', label: 'Pares', hint: 'Prioriza dezenas pares', group: 'tipo' },
  impares: { id: 'impares', label: 'Ímpares', hint: 'Prioriza dezenas ímpares', group: 'tipo' },
  primos: { id: 'primos', label: 'Primos', hint: 'Prioriza números primos', group: 'tipo' },
  nao_primos: { id: 'nao_primos', label: 'Não primos', hint: 'Prioriza compostos / 1', group: 'tipo' },
  fibonacci: { id: 'fibonacci', label: 'Fibonacci', hint: 'Usa sequência de Fibonacci', group: 'tipo' },
  multiplos_3: { id: 'multiplos_3', label: 'Múltiplos de 3', hint: 'Prioriza ÷3', group: 'tipo' },
  multiplos_5: { id: 'multiplos_5', label: 'Múltiplos de 5', hint: 'Prioriza ÷5', group: 'tipo' },
  baixos: { id: 'baixos', label: 'Baixos', hint: 'Metade inferior do volante', group: 'faixa' },
  altos: { id: 'altos', label: 'Altos', hint: 'Metade superior do volante', group: 'faixa' },
  moldura: { id: 'moldura', label: 'Moldura', hint: 'Dezenas da borda do volante', group: 'faixa' },
  miolo: { id: 'miolo', label: 'Miolo', hint: 'Dezenas do centro do volante', group: 'faixa' },
  sem_consecutivos: {
    id: 'sem_consecutivos',
    label: 'Sem consecutivos',
    hint: 'Evita números seguidos',
    group: 'padrao',
  },
  espalhar_dezenas: {
    id: 'espalhar_dezenas',
    label: 'Espalhar dezenas',
    hint: 'Distribui entre faixas 01-10, 11-20…',
    group: 'padrao',
  },
  finais_variados: {
    id: 'finais_variados',
    label: 'Finais variados',
    hint: 'Evita muitos números com o mesmo final',
    group: 'padrao',
  },
  repetir_ultimo: {
    id: 'repetir_ultimo',
    label: 'Repetir do último',
    hint: 'Inclui algumas do último concurso',
    group: 'historico',
  },
  evitar_ultimo: {
    id: 'evitar_ultimo',
    label: 'Evitar do último',
    hint: 'Evita as dezenas do último concurso',
    group: 'historico',
  },
  lotofacil_linhas: {
    id: 'lotofacil_linhas',
    label: 'Linhas equilibradas',
    hint: 'Lotofácil: cobre várias linhas do 5x5',
    group: 'especial',
  },
  lotofacil_colunas: {
    id: 'lotofacil_colunas',
    label: 'Colunas equilibradas',
    hint: 'Lotofácil: cobre várias colunas do 5x5',
    group: 'especial',
  },
  supersete_pares: {
    id: 'supersete_pares',
    label: 'Colunas pares',
    hint: 'Super Sete: prioriza dígitos pares',
    group: 'especial',
  },
  supersete_impares: {
    id: 'supersete_impares',
    label: 'Colunas ímpares',
    hint: 'Super Sete: prioriza dígitos ímpares',
    group: 'especial',
  },
  supersete_sem_rep: {
    id: 'supersete_sem_rep',
    label: 'Sem repetir dígito',
    hint: 'Super Sete: evita repetir o mesmo dígito',
    group: 'especial',
  },
  decades_balance: {
    id: 'decades_balance',
    label: 'Décadas equilibradas',
    hint: 'Evita 4+ dezenas na mesma faixa 10',
    group: 'padrao',
  },
  priorizar_atrasadas: {
    id: 'priorizar_atrasadas',
    label: 'Priorizar atrasadas',
    hint: 'Pesa dezenas que estão há mais concursos sem sair',
    group: 'historico',
  },
  evitar_atraso_extremo: {
    id: 'evitar_atraso_extremo',
    label: 'Evitar atraso extremo',
    hint: 'Reduz frias com atraso muito acima da média',
    group: 'historico',
  },
  anti_historico: {
    id: 'anti_historico',
    label: 'Anti combinação sorteada',
    hint: 'Rejeita cartela idêntica a um concurso do histórico',
    group: 'historico',
  },
}

const COMMON: StrategyId[] = [
  'pares',
  'impares',
  'primos',
  'nao_primos',
  'fibonacci',
  'multiplos_3',
  'multiplos_5',
  'baixos',
  'altos',
  'moldura',
  'miolo',
  'espalhar_dezenas',
  'finais_variados',
  'decades_balance',
  'repetir_ultimo',
  'evitar_ultimo',
  'priorizar_atrasadas',
  'evitar_atraso_extremo',
  'anti_historico',
]

export const STRATEGIES_BY_LOTTERY: Record<LotteryId, StrategyId[]> = {
  megasena: COMMON,
  lotofacil: [...COMMON, 'lotofacil_linhas', 'lotofacil_colunas'],
  quina: COMMON,
  lotomania: [
    'pares',
    'impares',
    'primos',
    'nao_primos',
    'baixos',
    'altos',
    'espalhar_dezenas',
    'finais_variados',
    'repetir_ultimo',
    'evitar_ultimo',
  ],
  timemania: COMMON,
  diadesorte: [
    'pares',
    'impares',
    'primos',
    'nao_primos',
    'fibonacci',
    'multiplos_3',
    'baixos',
    'altos',
    'espalhar_dezenas',
    'finais_variados',
    'repetir_ultimo',
    'evitar_ultimo',
  ],
  duplasena: COMMON,
  supersete: ['supersete_pares', 'supersete_impares', 'supersete_sem_rep', 'repetir_ultimo', 'evitar_ultimo'],
  maismilionaria: COMMON,
}

/** Presets “Recomendado” por modalidade — cada loteria tem comportamento distinto. */
export const RECOMMENDED_HINTS: Record<LotteryId, string> = {
  megasena: 'Pares, espalhar, finais variados e eco do último',
  lotofacil: 'Pares, moldura, linhas/colunas do 5x5 e distribuição',
  quina: 'Pares, espalhar, finais variados e eco do último',
  lotomania: 'Pares, espalhar faixas/finais e equilíbrio no volante cheio',
  timemania: 'Pares, espalhar, finais e eco do último (universo 80)',
  diadesorte: 'Pares, espalhar, finais e eco no 1–31',
  duplasena: 'Pares, espalhar, finais e eco do último',
  supersete: 'Dígitos sem repetição nas colunas — padrão mais sólido no Super Sete',
  maismilionaria: 'Pares, espalhar, finais e eco do último',
}

type RecommendedPatch = Pick<
  GameFilters,
  'strategies' | 'evenOdd' | 'sumMin' | 'sumMax' | 'maxConsecutive' | 'hotBias'
>

export function recommendedFiltersFor(lotteryId: LotteryId): RecommendedPatch {
  const cfg = LOTTERIES[lotteryId]
  const mid = Math.round(((cfg.min + cfg.max) * cfg.pick) / 2)
  const sumPad = Math.round(mid * (lotteryId === 'lotomania' ? 0.22 : 0.28))

  const baseSum = {
    sumMin: Math.max(cfg.min * cfg.pick, mid - sumPad),
    sumMax: Math.min(cfg.max * cfg.pick, mid + sumPad),
  }

  const presets: Record<LotteryId, RecommendedPatch> = {
    megasena: {
      // Sem moldura: borda 15% forçava cartela barra e matava o miolo
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.62,
      ...baseSum,
    },
    lotofacil: {
      strategies: [
        'pares',
        'moldura',
        'lotofacil_linhas',
        'lotofacil_colunas',
        'espalhar_dezenas',
        'finais_variados',
      ],
      evenOdd: 'balanced',
      maxConsecutive: 4,
      hotBias: 0.5,
      ...baseSum,
    },
    quina: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.6,
      ...baseSum,
    },
    lotomania: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados'],
      evenOdd: 'balanced',
      maxConsecutive: 8,
      hotBias: 0.42,
      ...baseSum,
    },
    timemania: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.65,
      ...baseSum,
    },
    diadesorte: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.55,
      ...baseSum,
    },
    duplasena: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.6,
      ...baseSum,
    },
    supersete: {
      strategies: ['supersete_sem_rep'],
      evenOdd: 'any',
      maxConsecutive: 8,
      hotBias: 0.35,
      sumMin: 0,
      sumMax: 63,
    },
    maismilionaria: {
      strategies: ['pares', 'espalhar_dezenas', 'finais_variados', 'repetir_ultimo'],
      evenOdd: 'balanced',
      maxConsecutive: 3,
      hotBias: 0.58,
      ...baseSum,
    },
  }

  const allowed = new Set(STRATEGIES_BY_LOTTERY[lotteryId])
  const patch = presets[lotteryId]
  return {
    ...patch,
    strategies: patch.strategies.filter((s) => allowed.has(s)),
  }
}

const PRIMES = new Set([
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
])

const FIB = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89])

export function isPrime(n: number): boolean {
  return PRIMES.has(n)
}

export function isFibonacci(n: number): boolean {
  return FIB.has(n)
}

export function midPoint(min: number, max: number): number {
  return Math.floor((min + max) / 2)
}

/** Moldura aproximada do volante (bordas). */
export function isMoldura(n: number, min: number, max: number, lotteryId: LotteryId): boolean {
  if (lotteryId === 'lotofacil') {
    // 5x5: borda = linha 1/5 ou coluna 1/5
    const row = Math.ceil(n / 5)
    const col = ((n - 1) % 5) + 1
    return row === 1 || row === 5 || col === 1 || col === 5
  }
  if (lotteryId === 'diadesorte') {
    return n <= 7 || n >= 25 || n % 7 === 1 || n % 7 === 0
  }
  const lowBand = min + Math.ceil((max - min) * 0.15)
  const highBand = max - Math.ceil((max - min) * 0.15)
  return n <= lowBand || n >= highBand
}

export function isMiolo(n: number, min: number, max: number, lotteryId: LotteryId): boolean {
  return !isMoldura(n, min, max, lotteryId)
}

export function decadeBucket(n: number): number {
  if (n === 0) return 0
  return Math.ceil(n / 10)
}

export function lotofacilLine(n: number): number {
  return Math.ceil(n / 5)
}

export function lotofacilCol(n: number): number {
  return ((n - 1) % 5) + 1
}

export function numberMatchesStrategy(
  n: number,
  strategy: StrategyId,
  min: number,
  max: number,
  lotteryId: LotteryId,
  lastDraw?: number[],
): boolean {
  const mid = midPoint(min, max)
  switch (strategy) {
    case 'pares':
      return n % 2 === 0
    case 'impares':
      return n % 2 !== 0
    case 'primos':
      return isPrime(n)
    case 'nao_primos':
      return !isPrime(n)
    case 'fibonacci':
      return isFibonacci(n)
    case 'multiplos_3':
      return n % 3 === 0
    case 'multiplos_5':
      return n % 5 === 0
    case 'baixos':
      return n <= mid
    case 'altos':
      return n > mid
    case 'moldura':
      return isMoldura(n, min, max, lotteryId)
    case 'miolo':
      return isMiolo(n, min, max, lotteryId)
    case 'repetir_ultimo':
      return !!lastDraw?.includes(n)
    case 'evitar_ultimo':
      return !lastDraw?.includes(n)
    default:
      return true
  }
}

export const GROUP_LABELS: Record<StrategyDef['group'], string> = {
  tipo: 'Tipo de número',
  faixa: 'Faixa do volante',
  padrao: 'Padrão do jogo',
  historico: 'Histórico',
  especial: 'Especiais da modalidade',
}
