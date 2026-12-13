import { LOTTERIES } from '../data/lotteries'
import { padNumber } from '../services/math'
import type { ContestResult, LotteryId } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  history: ContestResult[]
  limit?: number
}

export function RecentDrawsStrip({ lotteryId, history, limit = 10 }: Props) {
  const cfg = LOTTERIES[lotteryId]
  const rows = [...history]
    .sort((a, b) => b.concurso - a.concurso)
    .slice(0, limit)

  if (!rows.length) return null

  return (
    <div className="recent-draws-strip" aria-label="Últimos concursos">
      <div className="recent-draws-head">
        <strong>Últimos {rows.length}</strong>
        <span>{cfg.shortName} · histórico oficial</span>
      </div>
      <div className="recent-draws-scroll">
        {rows.map((c) => (
          <article key={c.concurso} className="recent-draw-card">
            <header>
              <em>#{c.concurso}</em>
              <span>{c.data}</span>
            </header>
            <div className="recent-draw-nums">
              {(c.dezenas ?? []).slice(0, cfg.drawnCount || 15).map((n) => (
                <i key={`${c.concurso}-${n}`}>{padNumber(n, cfg.zeroPad)}</i>
              ))}
            </div>
            {c.dezenas2?.length ? (
              <div className="recent-draw-nums is-second">
                {c.dezenas2.map((n) => (
                  <i key={`${c.concurso}-b-${n}`}>{padNumber(n, cfg.zeroPad)}</i>
                ))}
              </div>
            ) : null}
            {(c.timeCoracao || c.mesSorte || c.trevos?.length) && (
              <footer>
                {c.timeCoracao ? <span>{c.timeCoracao}</span> : null}
                {c.mesSorte ? <span>{c.mesSorte}</span> : null}
                {c.trevos?.length ? <span>♣ {c.trevos.join('-')}</span> : null}
              </footer>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
