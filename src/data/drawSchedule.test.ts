import { describe, expect, it } from 'vitest'
import { DRAW_SCHEDULE, nextDrawInfo, scheduleLabel } from './drawSchedule'

describe('drawSchedule', () => {
  it('Mega sorteia terça, quinta e domingo', () => {
    expect(DRAW_SCHEDULE.megasena.weekdays).toEqual([2, 4, 0])
    expect(scheduleLabel('megasena')).toMatch(/Ter/)
  })

  it('próximo sorteio Mega é no futuro e num dia válido', () => {
    const from = new Date('2026-12-14T10:00:00') // segunda
    const next = nextDrawInfo('megasena', from)
    expect(next.at.getTime()).toBeGreaterThan(from.getTime())
    expect([0, 2, 4]).toContain(next.at.getDay())
  })

  it('+Milionária só qua e sex', () => {
    expect(DRAW_SCHEDULE.maismilionaria.weekdays).toEqual([3, 5])
  })
})
