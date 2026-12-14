import { describe, expect, it } from 'vitest'
import type { ContestResult, GeneratedGame } from '../types/lottery'
import { checkGame } from './checker'
import { evaluatePrize, isOfficialPrize } from './prizeRules'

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

describe('evaluatePrize / checker alinhados', () => {
  it('Dupla Sena usa o melhor dos dois sorteios', () => {
    const g = game('duplasena', [1, 2, 3, 4, 5, 6])
    const c = contest({
      dezenas: [1, 2, 3, 10, 11, 12],
      dezenas2: [1, 2, 3, 4, 20, 21],
    })
    const ev = evaluatePrize(g, c)
    expect(ev.hits).toBe(4)
    expect(ev.prized).toBe(true)
    expect(ev.drawDetail).toMatch(/2º/)
    const checked = checkGame(g, c)
    expect(checked.prized).toBe(true)
    expect(checked.hits).toBe(4)
  })

  it('+Milionária 3+0 não premia; 3+1 premia', () => {
    const g = game('maismilionaria', [1, 2, 3, 10, 11, 12], { clovers: [1, 2] })
    const noPrize = evaluatePrize(
      g,
      contest({ dezenas: [1, 2, 3, 40, 41, 42], trevos: [5, 6] }),
    )
    expect(noPrize.hits).toBe(3)
    expect(noPrize.cloverHits).toBe(0)
    expect(noPrize.prized).toBe(false)

    const yes = evaluatePrize(
      g,
      contest({ dezenas: [1, 2, 3, 40, 41, 42], trevos: [1, 6] }),
    )
    expect(yes.cloverHits).toBe(1)
    expect(yes.prized).toBe(true)
    expect(yes.prizeLabel).toMatch(/3 \+ 1/)
  })

  it('Timemania premia só com Time do Coração', () => {
    const g = game('timemania', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { team: 'Flamengo' })
    const ev = evaluatePrize(
      g,
      contest({
        dezenas: [20, 21, 22, 23, 24, 25, 26],
        timeCoracao: 'Flamengo',
      }),
    )
    expect(ev.hits).toBe(0)
    expect(ev.teamHit).toBe(true)
    expect(ev.prized).toBe(true)
    expect(ev.prizeLabel).toMatch(/Time/i)
  })

  it('Dia de Sorte premia só com Mês da Sorte', () => {
    const g = game('diadesorte', [1, 2, 3, 4, 5, 6, 7], { month: 'Janeiro' })
    const ev = evaluatePrize(
      g,
      contest({
        dezenas: [10, 11, 12, 13, 14, 15, 16],
        mesSorte: 'Janeiro',
      }),
    )
    expect(ev.monthHit).toBe(true)
    expect(ev.prized).toBe(true)
  })

  it('Lotomania 0 acertos premia', () => {
    expect(isOfficialPrize('lotomania', 0)).toBe(true)
    const g = game(
      'lotomania',
      Array.from({ length: 50 }, (_, i) => i),
    )
    const ev = evaluatePrize(
      g,
      contest({ dezenas: Array.from({ length: 20 }, (_, i) => 50 + i) }),
    )
    expect(ev.hits).toBe(0)
    expect(ev.prized).toBe(true)
  })

  it('Super Sete confere por coluna', () => {
    const g = game('supersete', [1, 2, 3, 4, 5, 6, 7])
    const ev = evaluatePrize(g, contest({ dezenas: [1, 0, 3, 0, 5, 0, 7] }))
    expect(ev.hits).toBe(4)
    expect(ev.prized).toBe(true)
  })

  it('Dupla com 2º ausente: detalhe incompleto (não confere 2º como vazio premiável)', () => {
    const g = game('duplasena', [1, 2, 3, 4, 5, 6])
    const ev = evaluatePrize(g, contest({ dezenas: [1, 2, 3, 10, 11, 12] }))
    expect(ev.drawDetail).toMatch(/ausente/)
    expect(ev.hits).toBe(3)
  })

  it('regressão faixas mínimas das 9 modalidades', () => {
    expect(isOfficialPrize('megasena', 4)).toBe(true)
    expect(isOfficialPrize('megasena', 3)).toBe(false)
    expect(isOfficialPrize('lotofacil', 11)).toBe(true)
    expect(isOfficialPrize('lotofacil', 10)).toBe(false)
    expect(isOfficialPrize('quina', 2)).toBe(true)
    expect(isOfficialPrize('lotomania', 0)).toBe(true)
    expect(isOfficialPrize('timemania', 3)).toBe(true)
    expect(isOfficialPrize('diadesorte', 4)).toBe(true)
    expect(isOfficialPrize('duplasena', 4)).toBe(true)
    expect(isOfficialPrize('supersete', 3)).toBe(true)
    expect(isOfficialPrize('maismilionaria', 3, 0)).toBe(false)
    expect(isOfficialPrize('maismilionaria', 2, 1)).toBe(true)
  })
})
