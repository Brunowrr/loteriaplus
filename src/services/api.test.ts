import { describe, expect, it } from 'vitest'
import { ApiDataError, assertValidContest, normalizeContest } from './api'
import type { ContestResult } from '../types/lottery'
import { LOTTERIES } from '../data/lotteries'
import type { LotteryId } from '../types/lottery'

function base(partial: Partial<ContestResult> = {}): ContestResult {
  return {
    concurso: 100,
    data: '01/01/2024',
    dezenas: [1, 2, 3, 4, 5, 6],
    acumulado: false,
    valorEstimadoProximoConcurso: 0,
    valorArrecadado: 0,
    listaRateioPremio: [],
    ...partial,
  }
}

function sequential(min: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => min + i)
}

describe('normalizeContest + assertValidContest', () => {
  it('rejeita concurso 0 e dezenas vazias', () => {
    const empty = normalizeContest({ numero: 0, listaDezenas: [] }, 'megasena')
    expect(empty.concurso).toBe(0)
    expect(empty.dezenas).toEqual([])
    expect(() => assertValidContest('megasena', empty)).toThrow(ApiDataError)

    const zero = normalizeContest(
      { concurso: 0, dezenas: ['01', '02', '03', '04', '05', '06'] },
      'megasena',
    )
    expect(() => assertValidContest('megasena', zero)).toThrow(/inválido/i)
  })

  it('aceita payload Caixa válido da Mega', () => {
    const c = normalizeContest(
      {
        numero: 2940,
        listaDezenas: ['05', '12', '23', '34', '45', '56'],
        dataApuracao: '10/01/2026',
        acumulado: true,
      },
      'megasena',
    )
    expect(c.concurso).toBe(2940)
    expect(c.dezenas).toEqual([5, 12, 23, 34, 45, 56])
    expect(() => assertValidContest('megasena', c)).not.toThrow()
  })

  it('não troca [] por outro campo via || (firstNumbers)', () => {
    const c = normalizeContest(
      {
        numero: 10,
        listaDezenas: [],
        dezenas: [1, 2, 3, 4, 5, 6],
      },
      'megasena',
    )
    expect(c.dezenas).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('rejeita Lotofácil com poucas dezenas', () => {
    expect(() =>
      assertValidContest('lotofacil', base({ dezenas: [1, 2, 3, 4, 5] })),
    ).toThrow(/esperava 15/)
  })

  it('Dupla Sena rejeita 2º sorteio ausente', () => {
    expect(() => assertValidContest('duplasena', base({ dezenas: sequential(1, 6) }))).toThrow(
      /2º sorteio ausente/,
    )
  })

  it('Dupla Sena rejeita 2º sorteio incompleto', () => {
    expect(() =>
      assertValidContest(
        'duplasena',
        base({ dezenas: sequential(1, 6), dezenas2: [1, 2, 3] }),
      ),
    ).toThrow(/2º sorteio/)
  })

  it('Dupla Sena aceita dois sorteios completos válidos', () => {
    expect(() =>
      assertValidContest(
        'duplasena',
        base({
          dezenas: [1, 2, 3, 4, 5, 6],
          dezenas2: [7, 8, 9, 10, 11, 12],
        }),
      ),
    ).not.toThrow()
  })

  it('rejeita dezenas duplicadas (Mega)', () => {
    expect(() =>
      assertValidContest('megasena', base({ dezenas: [1, 2, 3, 4, 5, 5] })),
    ).toThrow(/duplicada/)
  })

  it('rejeita dezenas fora do intervalo', () => {
    expect(() =>
      assertValidContest('megasena', base({ dezenas: [1, 2, 3, 4, 5, 99] })),
    ).toThrow(/intervalo/)
  })

  it('Dupla rejeita 2º sorteio com número fora de 1–50', () => {
    expect(() =>
      assertValidContest(
        'duplasena',
        base({
          dezenas: [1, 2, 3, 4, 5, 6],
          dezenas2: [1, 2, 3, 4, 5, 60],
        }),
      ),
    ).toThrow(/intervalo/)
  })

  it('Super Sete permite dígitos repetidos entre colunas', () => {
    expect(() =>
      assertValidContest('supersete', base({ dezenas: [1, 1, 1, 1, 1, 1, 1] })),
    ).not.toThrow()
  })

  it('regressão: 9 modalidades com sorteio mínimo válido', () => {
    const ids = Object.keys(LOTTERIES) as LotteryId[]
    expect(ids).toHaveLength(9)
    for (const id of ids) {
      const cfg = LOTTERIES[id]
      const dezenas =
        id === 'supersete'
          ? sequential(0, cfg.drawnCount)
          : sequential(cfg.min, cfg.drawnCount)
      const c = base({
        dezenas,
        dezenas2:
          id === 'duplasena'
            ? sequential(cfg.min + cfg.drawnCount, cfg.drawnCount)
            : undefined,
        trevos: id === 'maismilionaria' ? [1, 2] : undefined,
      })
      expect(() => assertValidContest(id, c), id).not.toThrow()
    }
  })

  it('+Milionária rejeita trevos ausentes (incompleto)', () => {
    expect(() =>
      assertValidContest(
        'maismilionaria',
        base({ dezenas: sequential(1, 6) }),
      ),
    ).toThrow(/trevos ausentes/)
  })
})
