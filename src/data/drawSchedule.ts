import type { LotteryId } from '../types/lottery'

/** 0=domingo … 6=sábado (Date.getDay) */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type DrawSchedule = {
  /** Dias oficiais de sorteio */
  weekdays: Weekday[]
  /** Resumo curto para UI */
  daysLabel: string
  /** Horário tipico dias úteis (Brasília) */
  eveningHour: number
  /** Horário tipico domingo, se houver */
  sundayHour?: number
  note?: string
}

/**
 * Grade regular Loterias Caixa (Brasília).
 * Fonte: regras dos sorteios / portal Caixa — feriados/especiais podem mudar.
 */
export const DRAW_SCHEDULE: Record<LotteryId, DrawSchedule> = {
  megasena: {
    weekdays: [2, 4, 0],
    daysLabel: 'Ter · Qui · Dom',
    eveningHour: 21,
    sundayHour: 11,
  },
  lotofacil: {
    weekdays: [1, 2, 3, 4, 5, 0],
    daysLabel: 'Seg–Sex · Dom',
    eveningHour: 21,
    sundayHour: 11,
  },
  quina: {
    weekdays: [1, 2, 3, 4, 5, 0],
    daysLabel: 'Seg–Sex · Dom',
    eveningHour: 21,
    sundayHour: 11,
  },
  lotomania: {
    weekdays: [1, 3, 5],
    daysLabel: 'Seg · Qua · Sex',
    eveningHour: 21,
  },
  timemania: {
    weekdays: [2, 4, 0],
    daysLabel: 'Ter · Qui · Dom',
    eveningHour: 21,
    sundayHour: 11,
  },
  diadesorte: {
    weekdays: [1, 2, 3, 4, 5, 0],
    daysLabel: 'Seg–Sex · Dom',
    eveningHour: 21,
    sundayHour: 11,
  },
  duplasena: {
    weekdays: [1, 3, 5],
    daysLabel: 'Seg · Qua · Sex',
    eveningHour: 21,
  },
  supersete: {
    weekdays: [1, 3, 5],
    daysLabel: 'Seg · Qua · Sex',
    eveningHour: 21,
  },
  maismilionaria: {
    weekdays: [3, 5],
    daysLabel: 'Qua · Sex',
    eveningHour: 21,
  },
}

const DAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

function hourFor(weekday: Weekday, schedule: DrawSchedule): number {
  if (weekday === 0 && schedule.sundayHour != null) return schedule.sundayHour
  return schedule.eveningHour
}

/** Próximo sorteio regular a partir de agora (fuso local ≈ Brasília no BR). */
export function nextDrawInfo(
  lotteryId: LotteryId,
  from: Date = new Date(),
): { at: Date; weekdayLabel: string; hourLabel: string; summary: string } {
  const schedule = DRAW_SCHEDULE[lotteryId]
  const days = [...schedule.weekdays].sort((a, b) => a - b)

  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(from)
    candidate.setHours(0, 0, 0, 0)
    candidate.setDate(candidate.getDate() + offset)
    const wd = candidate.getDay() as Weekday
    if (!days.includes(wd)) continue
    const hour = hourFor(wd, schedule)
    candidate.setHours(hour, 0, 0, 0)
    if (candidate.getTime() <= from.getTime()) continue
    const weekdayLabel = DAY_NAMES[wd]
    const hourLabel = `${String(hour).padStart(2, '0')}h`
    return {
      at: candidate,
      weekdayLabel,
      hourLabel,
      summary: `${weekdayLabel} · ${hourLabel}`,
    }
  }

  // fallback: primeiro dia da grade
  const wd = days[0]
  const hour = hourFor(wd, schedule)
  return {
    at: from,
    weekdayLabel: DAY_NAMES[wd],
    hourLabel: `${String(hour).padStart(2, '0')}h`,
    summary: `${DAY_NAMES[wd]} · ${String(hour).padStart(2, '0')}h`,
  }
}

export function scheduleLabel(lotteryId: LotteryId): string {
  return DRAW_SCHEDULE[lotteryId].daysLabel
}
