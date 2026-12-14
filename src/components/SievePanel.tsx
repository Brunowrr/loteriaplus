import { useMemo, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { padNumber } from '../services/math'
import {
  buildSieveReport,
  generateSieveGames,
  sieveWindow,
  type SieveReport,
} from '../services/sieve'
import type { ContestResult, GameFilters, LotteryId } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  filters: GameFilters
  history: ContestResult[]
  onGenerate: (games: number[][], report: SieveReport) => void
}

export function SievePanel({ lotteryId, filters, history, onGenerate }: Props) {
  const cfg = LOTTERIES[lotteryId]
  const defaultWin = sieveWindow(lotteryId)
  const [windowSize, setWindowSize] = useState(defaultWin)
  const [gamesCount, setGamesCount] = useState(Math.max(3, filters.gamesCount || 5))

  const pool = useMemo(() => {
    const set = new Set([...filters.fixed, ...filters.selected])
    return [...set]
      .filter((n) => n >= cfg.min && n <= cfg.max && !filters.excluded.includes(n))
      .sort((a, b) => a - b)
  }, [filters, cfg])

  const report = useMemo(
    () => buildSieveReport(lotteryId, pool, history, filters.quantity, windowSize),
    [lotteryId, pool, history, filters.quantity, windowSize],
  )

  const need = filters.quantity
  const ok = report && pool.length >= need

  return (
    <div className="section panel sieve-panel themed-side">
      <div className="odds-head-line">
        <h3>Peneira estatística</h3>
        <span className="odds-badge">pool fixa</span>
      </div>
      <p className="boost-honest">
        Usa <strong>só as bolas que você marcou</strong>. Olhamos os últimos concursos e mostramos
        quais delas saíram mais vezes — para montar o lote em cima da sua lista, sem inventar
        número de fora.
      </p>

      {pool.length < need ? (
        <p className="bank-alert">
          Selecione pelo menos {need} dezenas no volante (hoje: {pool.length}). A peneira não
          passa por cima da sua marcação.
        </p>
      ) : (
        <>
          <div className="sieve-controls">
            <label className="boost-budget-field">
              <span>Janela (últimos concursos)</span>
              <select
                value={windowSize}
                onChange={(e) => setWindowSize(Number(e.target.value))}
              >
                {[10, 12, 15, 20, 25, 30, 40].map((n) => (
                  <option key={n} value={n}>
                    {n} concursos {n === defaultWin ? '(sugerido)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="boost-budget-field">
              <span>Jogos a gerar</span>
              <input
                type="number"
                min={1}
                max={20}
                value={gamesCount}
                onChange={(e) =>
                  setGamesCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                }
              />
            </label>
          </div>

          {report && (
            <>
              <div
                className="sieve-veracity"
                data-level={
                  report.consistency >= 70 ? 'hi' : report.consistency >= 45 ? 'mid' : 'lo'
                }
              >
                <div className="sieve-veracity-main">
                  <strong>{report.consistency}</strong>
                  <span>consistência descritiva</span>
                </div>
                <p>{report.consistencyLabel}</p>
                <ul>
                  <li>Pool: {report.pool.length} bolas (sua seleção)</li>
                  <li>Janela: {report.window} concursos</li>
                  <li>
                    Encaixe: {Math.round(report.poolHitRate * 100)}% das dezenas sorteadas na
                    janela estavam na sua pool
                  </li>
                  <li>
                    Concursos que “tocaram” a pool: {report.contestsTouchingPool}/{report.window}
                  </li>
                </ul>
                <p className="sieve-disclaimer">{report.disclaimer}</p>
              </div>

              <div className="sieve-candidates">
                <span className="radar-label">Possíveis na sua pool (mais → menos frequente)</span>
                <div className="sieve-cand-list">
                  {report.candidates.map((c) => (
                    <div key={c.number} className={`sieve-cand tier-${c.tier}`}>
                      <em>{padNumber(c.number, cfg.zeroPad)}</em>
                      <span>
                        {c.hitsInWindow}× · {c.tier}
                      </span>
                      <i style={{ width: `${Math.max(8, c.score * 100)}%` }} />
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary budget-generate-btn"
                disabled={!ok}
                onClick={() => {
                  if (!report) return
                  const games = generateSieveGames(report, gamesCount, filters.fixed)
                  onGenerate(games, report)
                }}
              >
                Gerar {gamesCount} jogo(s) só com estas {pool.length} bolas
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}
