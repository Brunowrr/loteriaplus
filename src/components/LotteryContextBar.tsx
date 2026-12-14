import { useMemo } from 'react'
import { DRAW_SCHEDULE, nextDrawInfo } from '../data/drawSchedule'
import { formatMoney } from '../services/math'
import type { ContestResult, LotteryId } from '../types/lottery'
import { LOTTERIES } from '../data/lotteries'

type Props = {
  lotteryId: LotteryId
  contest: ContestResult | null
  loading?: boolean
}

/**
 * Faixa sob o seletor: dias de sorteio + prêmio estimado ao trocar a loteria.
 */
export function LotteryContextBar({ lotteryId, contest, loading }: Props) {
  const cfg = LOTTERIES[lotteryId]
  const schedule = DRAW_SCHEDULE[lotteryId]
  const next = useMemo(() => nextDrawInfo(lotteryId), [lotteryId])

  const prize =
    contest && contest.valorEstimadoProximoConcurso > 0
      ? contest.valorEstimadoProximoConcurso
      : null
  const apiNext = contest?.dataProximoConcurso?.trim() || null
  const contestLabel = contest?.concurso ? `#${contest.concurso}` : null

  return (
    <div
      className="lottery-context-bar"
      style={{ ['--lot' as string]: cfg.color }}
      aria-live="polite"
    >
      <div className="lottery-context-main">
        <strong className="lottery-context-name">{cfg.shortName}</strong>
        <span className="lottery-context-days" title="Grade regular Caixa (Brasília)">
          Sorteio: {schedule.daysLabel}
        </span>
        <span className="lottery-context-next">
          Próximo: {apiNext ? apiNext : next.summary}
          {!apiNext ? ' (grade)' : ''}
        </span>
      </div>
      <div className="lottery-context-prize">
        {loading && !contest ? (
          <em>Carregando prêmio…</em>
        ) : prize != null ? (
          <>
            <span>Prêmio estimado{contestLabel ? ` · ${contestLabel}` : ''}</span>
            <strong>{formatMoney(prize)}</strong>
          </>
        ) : (
          <em>Prêmio sob consulta na API</em>
        )}
      </div>
    </div>
  )
}
