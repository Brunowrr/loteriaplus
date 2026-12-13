import { useMemo, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { backtestGames } from '../services/backtest'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  games: GeneratedGame[]
  history: ContestResult[]
}

export function LotSimulator({ lotteryId, games, history }: Props) {
  const cfg = LOTTERIES[lotteryId]
  const [windowN, setWindowN] = useState(30)
  const active = useMemo(
    () => games.filter((g) => g.lotteryId === lotteryId),
    [games, lotteryId],
  )

  const result = useMemo(() => {
    if (!active.length) return null
    const slice = [...history]
      .sort((a, b) => b.concurso - a.concurso)
      .slice(0, windowN)
    return backtestGames(lotteryId, active, slice)
  }, [active, history, lotteryId, windowN])

  const breakdown = useMemo(() => {
    if (!result) return null
    const min = result.minHitsNeeded
    const zeros = result.hits.filter((h) => h.bestHits === 0).length
    const near = result.hits.filter((h) => !h.prized && h.bestHits >= Math.max(0, min - 2)).length
    const wins = result.prizedContests
    const best = result.hits.reduce((m, h) => Math.max(m, h.bestHits), 0)
    const bestHit = result.hits.find((h) => h.bestHits === best)
    const hist: Record<number, number> = {}
    for (const h of result.hits) {
      hist[h.bestHits] = (hist[h.bestHits] ?? 0) + 1
    }
    return { zeros, near, wins, best, bestHit, hist }
  }, [result])

  return (
    <div className="section panel lot-simulator themed-side">
      <div className="odds-head-line">
        <h3>Simulador</h3>
        <span className="odds-badge">últimos {windowN}</span>
      </div>
      <p className="boost-honest">
        Testa <strong>este lote</strong> nos resultados oficiais já saídos. Mostra faixa mínima,
        quase-prêmio, zeros e o melhor concurso do período — calibra expectativa, não prevê o
        próximo.
      </p>

      {!active.length ? (
        <p className="bank-alert">Gere ou selecione jogos desta loteria para simular.</p>
      ) : (
        <>
          <label className="boost-budget-field">
            <span>Quantos concursos olhar</span>
            <select value={windowN} onChange={(e) => setWindowN(Number(e.target.value))}>
              {[15, 20, 30, 40, 50].map((n) => (
                <option key={n} value={n}>
                  Últimos {n}
                </option>
              ))}
            </select>
          </label>

          {result && breakdown && (
            <div className="sim-scorecard">
              <div className="sim-score-main">
                <strong>{(result.rate * 100).toFixed(1)}%</strong>
                <span>
                  faixa mínima ({result.minLabel}) em {breakdown.wins}/{result.contests}
                </span>
              </div>
              <div className="budget-live-grid">
                <div>
                  <span>Média de acertos</span>
                  <em>{result.avgBestHits.toFixed(2)}</em>
                </div>
                <div>
                  <span>Quase-prêmio</span>
                  <em>{breakdown.near}</em>
                </div>
                <div>
                  <span>Zero acerto</span>
                  <em>{breakdown.zeros}</em>
                </div>
                <div>
                  <span>Melhor no período</span>
                  <em>
                    {breakdown.best} pts
                    {breakdown.bestHit ? ` (#${breakdown.bestHit.concurso})` : ''}
                  </em>
                </div>
                <div>
                  <span>Jogos no lote</span>
                  <em>{active.length}</em>
                </div>
                <div>
                  <span>Modalidade</span>
                  <em>{cfg.shortName}</em>
                </div>
              </div>

              <div className="sim-hist">
                <span className="radar-label">Distribuição de acertos (melhor jogo do lote)</span>
                <div className="sim-hist-bars">
                  {Object.keys(breakdown.hist)
                    .map(Number)
                    .sort((a, b) => a - b)
                    .map((hits) => (
                      <div key={hits} className="sim-hist-bar">
                        <em>{hits}</em>
                        <i
                          style={{
                            height: `${Math.max(
                              8,
                              (breakdown.hist[hits] / result.contests) * 72,
                            )}px`,
                          }}
                        />
                        <span>{breakdown.hist[hits]}</span>
                      </div>
                    ))}
                </div>
              </div>

              <ul className="sim-hits">
                {result.hits.slice(0, 10).map((h) => (
                  <li
                    key={h.concurso}
                    className={
                      h.prized ? 'is-win' : h.bestHits === 0 ? 'is-zero' : h.bestHits >= result.minHitsNeeded - 2 ? 'is-near' : ''
                    }
                  >
                    <strong>#{h.concurso}</strong>
                    <span>
                      {h.bestHits} pts
                      {h.prizeLabel ? ` · ${h.prizeLabel}` : ''}
                      {!h.prized && h.bestHits >= Math.max(0, result.minHitsNeeded - 2)
                        ? ' · quase'
                        : ''}
                      {h.bestHits === 0 ? ' · zero' : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="sieve-disclaimer">{result.summary}</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
