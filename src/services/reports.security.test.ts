import { describe, expect, it } from 'vitest'
import { csvEscape, rowsToCsv } from './reports'

describe('FASE 8 — CSV injection', () => {
  it('neutraliza fórmulas = + - @', () => {
    expect(csvEscape('=CMD()')).toBe(`'=CMD()`)
    expect(csvEscape('+1234')).toBe(`'+1234`)
    expect(csvEscape('-2+3')).toBe(`'-2+3`)
    expect(csvEscape('@sum')).toBe(`'@sum`)
    expect(csvEscape('=a;b')).toBe(`"'=a;b"`)
  })

  it('mantém células normais legíveis no Excel BR', () => {
    expect(csvEscape('Mega-Sena')).toBe('Mega-Sena')
    expect(csvEscape('1-2-3-4-5-6')).toBe('1-2-3-4-5-6')
    expect(csvEscape('a;b')).toBe('"a;b"')
  })

  it('CSV gerado não deixa fórmula crua na 1ª coluna', () => {
    const csv = rowsToCsv([{ id: '=1+1', modalidade: 'Mega-Sena', nota: '+lucro' }], {
      title: 't',
    })
    expect(csv).toContain(`'=1+1`)
    expect(csv).toContain(`'+lucro`)
    expect(csv).not.toMatch(/\n=1\+1;/)
  })
})

