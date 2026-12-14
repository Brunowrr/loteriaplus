import { describe, expect, it } from 'vitest'
import type { ContestResult, GeneratedGame } from '../types/lottery'
import { checkGame, parseRateioFaixa, resolveRateioValue } from './checker'
import { evaluatePrize } from './prizeRules'

function contest(partial: Partial<ContestResult> & Pick<ContestResult, 'dezenas'>): ContestResult {
  return {
    concurso: 1,
    data: '01/01/2024',
    acumulado: false,
    valorEstimadoProximoConcurso: 0,
    valorArrecadado: 0,
    listaRateioPremio: [],
    ...partial,
  }
}

function game(
  lotteryId: GeneratedGame['lotteryId'],
  numbers: number[],
  extra?: GeneratedGame['extra'],
): GeneratedGame {
  return { id: 't', lotteryId, numbers, createdAt: 'x', extra }
}

describe('parseRateioFaixa (estruturado)', () => {
  it('parseia acertos exatos sem confusão parcial', () => {
    expect(parseRateioFaixa('15 acertos')).toEqual({ hits: 15 })
    expect(parseRateioFaixa('1 acerto')).toEqual({ hits: 1 })
    expect(parseRateioFaixa('0 acertos')).toEqual({ hits: 0 })
    expect(parseRateioFaixa('6 acertos')).toEqual({ hits: 6 })
  })

  it('parseia +Milionária 6 + 2', () => {
    expect(parseRateioFaixa('6 + 2 trevos')).toMatchObject({ hits: 6, clovers: 2 })
    expect(parseRateioFaixa('3+1')).toMatchObject({ hits: 3, clovers: 1 })
  })

  it('parseia nomes Sena/Quina/Quadra', () => {
    expect(parseRateioFaixa('Sena')).toMatchObject({ hits: 6, named: 'sena' })
    expect(parseRateioFaixa('Quina')).toMatchObject({ hits: 5, named: 'quina' })
  })
})

describe('resolveRateioValue', () => {
  it('não casa hits=1 com "15 acertos" (bug includes)', () => {
    const c = contest({
      dezenas: [1, 2, 3, 4, 5, 6],
      listaRateioPremio: [
        { faixa: 1, descricaoFaixa: '15 acertos', numeroDeGanhadores: 1, valorPremio: 500 },
        { faixa: 2, descricaoFaixa: '11 acertos', numeroDeGanhadores: 10, valorPremio: 10 },
      ],
    })
    const bad = resolveRateioValue(c, 'lotofacil', 1)
    expect(bad.matched).toBe(false)
    expect(bad.value).toBeUndefined()

    const ok = resolveRateioValue(c, 'lotofacil', 15)
    expect(ok.matched).toBe(true)
    expect(ok.value).toBe(500)
  })

  it('Lotomania 0 acertos não confunde com outras faixas', () => {
    const c = contest({
      dezenas: Array.from({ length: 20 }, (_, i) => i + 1),
      listaRateioPremio: [
        { faixa: 1, descricaoFaixa: '20 acertos', numeroDeGanhadores: 0, valorPremio: 1_000_000 },
        { faixa: 2, descricaoFaixa: '0 acertos', numeroDeGanhadores: 2, valorPremio: 50_000 },
      ],
    })
    const zero = resolveRateioValue(c, 'lotomania', 0)
    expect(zero.value).toBe(50_000)
    const twenty = resolveRateioValue(c, 'lotomania', 20)
    expect(twenty.value).toBe(1_000_000)
  })

  it('não inventa valor quando lista vazia', () => {
    const c = contest({ dezenas: [1, 2, 3, 4, 5, 6] })
    const r = resolveRateioValue(c, 'megasena', 6)
    expect(r.matched).toBe(false)
    expect(r.reason).toMatch(/sem listaRateioPremio/)
  })

  it('+Mil casa 6+2 e não 6+1', () => {
    const c = contest({
      dezenas: [1, 2, 3, 4, 5, 6],
      listaRateioPremio: [
        { faixa: 1, descricaoFaixa: '6 + 2', numeroDeGanhadores: 0, valorPremio: 90_000_000 },
        { faixa: 2, descricaoFaixa: '6 + 1', numeroDeGanhadores: 1, valorPremio: 200_000 },
      ],
    })
    expect(resolveRateioValue(c, 'maismilionaria', 6, { cloverHits: 2 }).value).toBe(90_000_000)
    expect(resolveRateioValue(c, 'maismilionaria', 6, { cloverHits: 1 }).value).toBe(200_000)
  })
})

describe('checkGame / Dupla / faixas', () => {
  it('Dupla com dois sorteios: melhor = 2º', () => {
    const g = game('duplasena', [1, 2, 3, 4, 5, 6])
    const c = contest({
      dezenas: [1, 2, 3, 10, 11, 12],
      dezenas2: [1, 2, 3, 4, 20, 21],
      listaRateioPremio: [
        { faixa: 1, descricaoFaixa: 'Sena', numeroDeGanhadores: 0, valorPremio: 1_000_000 },
        { faixa: 2, descricaoFaixa: 'Quina', numeroDeGanhadores: 0, valorPremio: 20_000 },
        { faixa: 3, descricaoFaixa: 'Quadra', numeroDeGanhadores: 5, valorPremio: 400 },
      ],
    })
    const checked = checkGame(g, c)
    expect(checked.hits).toBe(4)
    expect(checked.prized).toBe(true)
    expect(checked.prizeAmount).toBe(400)
    expect(checked.prizeLabel).toMatch(/R\$/)
  })

  it('Dupla sem 2º sorteio: não marca prêmio silencioso', () => {
    const g = game('duplasena', [1, 2, 3, 4, 5, 6])
    const c = contest({ dezenas: [1, 2, 3, 4, 5, 6] })
    const ev = evaluatePrize(g, c)
    expect(ev.drawDetail).toMatch(/ausente/)
    const checked = checkGame(g, c)
    expect(checked.prized).toBe(false)
    expect(checked.prizeLabel).toMatch(/incompleta/i)
    expect(checked.prizeAmount).toBeUndefined()
  })

  it('Mega 4 acertos não usa valor da Quina por includes parcial', () => {
    const g = game('megasena', [1, 2, 3, 4, 5, 6])
    const c = contest({
      dezenas: [1, 2, 3, 4, 10, 11],
      listaRateioPremio: [
        { faixa: 1, descricaoFaixa: 'Sena', numeroDeGanhadores: 0, valorPremio: 50_000_000 },
        { faixa: 2, descricaoFaixa: 'Quina', numeroDeGanhadores: 2, valorPremio: 40_000 },
        { faixa: 3, descricaoFaixa: 'Quadra', numeroDeGanhadores: 100, valorPremio: 800 },
      ],
    })
    const checked = checkGame(g, c)
    expect(checked.hits).toBe(4)
    expect(checked.prized).toBe(true)
    expect(checked.prizeAmount).toBe(800)
  })

  it('sem valor oficial: premiado mas sinaliza ausência', () => {
    const g = game('megasena', [1, 2, 3, 4, 5, 6])
    const c = contest({ dezenas: [1, 2, 3, 4, 5, 6] })
    const checked = checkGame(g, c)
    expect(checked.prized).toBe(true)
    expect(checked.prizeAmount).toBe(0)
    expect(checked.prizeLabel).toMatch(/não informado/)
  })
})
