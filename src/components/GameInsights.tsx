import { padNumber } from '../services/math'
import type { GeneratedGame, LotteryConfig } from '../types/lottery'

type Props = {
  game: GeneratedGame
  config: LotteryConfig
  compact?: boolean
}

export function GameInsights({ game, config, compact = false }: Props) {
  const analysis = game.analysis
  if (!analysis) return null

  const fmt = (nums: number[]) =>
    nums.length ? nums.map((n) => padNumber(n, config.zeroPad)).join(' · ') : '—'

  const hist = analysis.history

  return (
    <div className={`insights ${compact ? 'compact' : ''}`}>
      <div className="insights-summary">
        <span className={`badge ${analysis.allFiltersOk ? 'ok' : 'miss'}`}>
          {analysis.allFiltersOk ? 'Filtros cumpridos' : 'Filtro incompleto'}
        </span>
        <span className="muted" style={{ fontSize: '0.82rem' }}>
          {analysis.summary}
        </span>
      </div>

      {!!analysis.reasons?.length && (
        <div className="why-game">
          <strong>Por que este jogo</strong>
          <ul>
            {analysis.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="temp-legend">
        <div className="temp-block hot">
          <strong>Quentes</strong>
          <span>{fmt(analysis.hotNumbers)}</span>
        </div>
        <div className="temp-block cold">
          <strong>Frias</strong>
          <span>{fmt(analysis.coldNumbers)}</span>
        </div>
        <div className="temp-block neutral">
          <strong>Neutras</strong>
          <span>{fmt(analysis.neutralNumbers)}</span>
        </div>
      </div>

      {hist && (
        <div className="history-compare">
          <div className="history-compare-head">
            <strong>Comparação com concursos anteriores</strong>
            <span className="muted">
              {hist.contestsAnalyzed} concurso(s) analisado(s)
            </span>
          </div>

          {hist.lastContest && (
            <div className="history-last">
              <div>
                Último concurso <strong>{hist.lastContest.concurso}</strong>
                {hist.lastContest.data ? ` · ${hist.lastContest.data}` : ''}
              </div>
              <div className="muted">
                {hist.lastContest.count === 0
                  ? 'Nenhuma dezena repetida do último sorteio'
                  : `${hist.lastContest.count} dezena(s) já saíram no último: ${fmt(hist.lastContest.shared)}`}
              </div>
            </div>
          )}

          {!compact && hist.neverInWindow.length > 0 && (
            <div className="history-never">
              Ainda não saíram nesta janela: <strong>{fmt(hist.neverInWindow)}</strong>
            </div>
          )}

          <div className="history-numbers">
            {hist.perNumber.map((p) => (
              <div
                key={p.number}
                className={`history-number ${p.appearances ? 'seen' : 'unseen'}`}
              >
                <strong>{padNumber(p.number, config.zeroPad)}</strong>
                <span>
                  {p.appearances === 0
                    ? 'não saiu nos anteriores'
                    : p.appearances === 1
                      ? `saiu 1x · último: ${p.lastContest}`
                      : `saiu ${p.appearances}x · último: ${p.lastContest}`}
                </span>
              </div>
            ))}
          </div>

          {!compact && hist.overlaps.length > 0 && (
            <div className="history-overlaps">
              <p className="muted" style={{ margin: '0 0 8px', fontSize: '0.8rem' }}>
                Sobreposição com sorteios recentes
              </p>
              {hist.overlaps.slice(0, 5).map((o) => (
                <div key={o.concurso} className="history-overlap-row">
                  <span>
                    Conc. {o.concurso}
                    {o.data ? ` · ${o.data}` : ''}
                  </span>
                  <strong>
                    {o.count} em comum · {fmt(o.shared)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!compact && (
        <>
          <div className="insights-stats">
            <span>Soma {analysis.sum}</span>
            <span>
              {analysis.even} pares / {analysis.odd} ímpares
            </span>
            <span>Seq. {analysis.consecutive}</span>
          </div>

          <div className="filter-checks">
            {analysis.filterChecks.map((c) => (
              <div
                key={c.key}
                className={`filter-check ${c.active ? (c.ok ? 'ok' : 'fail') : 'idle'}`}
              >
                <div className="filter-check-top">
                  <strong>{c.label}</strong>
                  <span>{!c.active ? 'Off' : c.ok ? 'OK' : 'Falhou'}</span>
                </div>
                <p>{c.detail}</p>
              </div>
            ))}
          </div>

          <div className="ball-notes">
            {analysis.temperatures.map((t) => {
              const histInfo = hist?.perNumber.find((p) => p.number === t.number)
              return (
                <div key={t.number} className={`ball-note ${t.temperature}`}>
                  <strong>{padNumber(t.number, config.zeroPad)}</strong>
                  <span>
                    {t.temperature === 'hot'
                      ? 'Quente'
                      : t.temperature === 'cold'
                        ? 'Fria'
                        : 'Neutra'}
                    {t.count ? ` · ${t.count}x` : ''}
                    {histInfo?.lastContest ? ` · últ. conc. ${histInfo.lastContest}` : ''}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
