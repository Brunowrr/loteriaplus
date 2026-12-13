import { useMemo, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { backtestGames } from '../services/backtest'
import { padNumber } from '../services/math'
import {
  applyRecommendedSelection,
  buildLotteryRecommend,
} from '../services/recommend'
import { buildDrawRadar } from '../services/drawStats'
import {
  buildSieveReport,
  generateSieveGames,
  sieveWindow,
} from '../services/sieve'
import type {
  ContestResult,
  FrequencyStat,
  GameFilters,
  GeneratedGame,
  LotteryId,
} from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  filters: GameFilters
  history: ContestResult[]
  frequencies: FrequencyStat[]
  pendingGames: GeneratedGame[]
  onApplyFilters: (next: GameFilters, summary: string) => void
  onGenerate: (games: number[][], tag: string) => void
  onPatchPool?: (selected: number[]) => void
}

/**
 * Quatro coisas que a estatística pode fazer — juntas, com linguagem honesta.
 */
export function StatsProjectionPanel({
  lotteryId,
  filters,
  history,
  frequencies,
  pendingGames,
  onApplyFilters,
  onGenerate,
  onPatchPool,
}: Props) {
  const cfg = LOTTERIES[lotteryId]
  const defaultWin = sieveWindow(lotteryId)
  const [windowSize, setWindowSize] = useState(defaultWin)
  const [gamesCount, setGamesCount] = useState(Math.max(3, filters.gamesCount || 5))
  const [simN, setSimN] = useState(30)

  const pool = useMemo(() => {
    const set = new Set([...filters.fixed, ...filters.selected])
    const list = [...set].filter(
      (n) => n >= cfg.min && n <= cfg.max && !filters.excluded.includes(n),
    )
    return list.sort((a, b) => a - b)
  }, [filters, cfg])

  const usePoolOnly = pool.length >= filters.quantity

  const forecast = useMemo(
    () => buildLotteryRecommend(lotteryId, history, frequencies, filters.quantity),
    [lotteryId, history, frequencies, filters.quantity],
  )

  const sieve = useMemo(() => {
    if (!usePoolOnly) return null
    return buildSieveReport(lotteryId, pool, history, filters.quantity, windowSize)
  }, [lotteryId, pool, history, filters.quantity, windowSize, usePoolOnly])

  const ranking = useMemo(() => {
    if (sieve) {
      return sieve.candidates.map((c) => ({
        number: c.number,
        hits: c.hitsInWindow,
        tier: c.tier,
        score: c.score,
      }))
    }
    return forecast.likelyNumbers.slice(0, 24).map((n) => {
      const freq = frequencies.find((f) => f.number === n)
      const hits = freq?.count ?? 0
      const max = Math.max(1, frequencies[0]?.count ?? 1)
      const score = hits / max
      return {
        number: n,
        hits,
        tier: (score >= 0.7 ? 'alta' : score >= 0.35 ? 'media' : 'baixa') as
          | 'alta'
          | 'media'
          | 'baixa',
        score,
      }
    })
  }, [sieve, forecast, frequencies])

  const radar = useMemo(
    () => buildDrawRadar(lotteryId, history, frequencies),
    [lotteryId, history, frequencies],
  )

  const delayRows = useMemo(() => {
    const list = radar.delays
    if (usePoolOnly) {
      const set = new Set(pool)
      return list.filter((d) => set.has(d.number)).slice(0, 12)
    }
    return list.slice(0, 12)
  }, [radar.delays, usePoolOnly, pool])

  const avgDelay = useMemo(() => {
    if (!delayRows.length) return 0
    return delayRows.reduce((s, d) => s + d.delay, 0) / delayRows.length
  }, [delayRows])

  const sim = useMemo(() => {
    const games = pendingGames.filter((g) => g.lotteryId === lotteryId)
    if (!games.length) return null
    const slice = [...history].sort((a, b) => b.concurso - a.concurso).slice(0, simN)
    return backtestGames(lotteryId, games, slice)
  }, [pendingGames, lotteryId, history, simN])

  const simExtra = useMemo(() => {
    if (!sim) return null
    const min = sim.minHitsNeeded
    const zeros = sim.hits.filter((h) => h.bestHits === 0).length
    const near = sim.hits.filter((h) => !h.prized && h.bestHits >= Math.max(0, min - 2)).length
    const best = sim.hits.reduce((m, h) => Math.max(m, h.bestHits), 0)
    const bestContest = sim.hits.find((h) => h.bestHits === best)
    return { zeros, near, best, bestContest }
  }, [sim])

  function applyFilters() {
    const { filters: next, summary } = applyRecommendedSelection(
      lotteryId,
      filters,
      frequencies,
      history,
    )
    onApplyFilters(next, summary)
  }

  function generateLot() {
    if (sieve) {
      const games = generateSieveGames(sieve, gamesCount, filters.fixed)
      onGenerate(games, `estatística-pool-${sieve.window}`)
      return
    }
    // Sem pool suficiente: gera a partir do ranking do recommend (marca selected)
    const selected = forecast.likelyNumbers.slice(
      0,
      Math.max(filters.quantity + 4, Math.min(forecast.likelyNumbers.length, filters.quantity * 3)),
    )
    const report = buildSieveReport(lotteryId, selected, history, filters.quantity, windowSize)
    if (!report) return
    const games = generateSieveGames(report, gamesCount, filters.fixed)
    onGenerate(games, `estatística-board-${report.window}`)
  }

  return (
    <div className="section panel stats-proj themed-side">
      <div className="odds-head-line">
        <h3>O que a estatística faz</h3>
        <span className="odds-badge">{cfg.shortName}</span>
      </div>
      <p className="boost-honest">
        Quatro passos honestos: ranquear · sugerir filtros · montar lote · simular no passado.
        <strong> Mais possível relativo</strong> — não é certeza do próximo concurso.
      </p>

      {/* 1 Ranking */}
      <section className="stats-block">
        <h4>1. Ranking (o que mais apareceu)</h4>
        <p className="stats-hint">
          {usePoolOnly
            ? `Só nas ${pool.length} bolas que você marcou · janela ${windowSize} concursos`
            : `Histórico geral (${forecast.window} concursos) — marque ≥${filters.quantity} bolas para travar na sua seleção`}
        </p>
        {usePoolOnly && (
          <label className="boost-budget-field">
            <span>Janela</span>
            <select value={windowSize} onChange={(e) => setWindowSize(Number(e.target.value))}>
              {[10, 12, 15, 20, 25, 30, 40].map((n) => (
                <option key={n} value={n}>
                  Últimos {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="sieve-cand-list">
          {ranking.slice(0, 16).map((c) => (
            <div key={c.number} className={`sieve-cand tier-${c.tier}`}>
              <em>{padNumber(c.number, cfg.zeroPad)}</em>
              <span>
                {c.hits}× · {c.tier}
              </span>
              <i style={{ width: `${Math.max(8, c.score * 100)}%` }} />
            </div>
          ))}
        </div>
      </section>

      {/* 1b Atraso */}
      <section className="stats-block">
        <h4>1b. Atraso (concursos sem sair)</h4>
        <p className="stats-hint">
          Descreve há quantos concursos cada dezena não aparece. Útil para montar a lista —{' '}
          <strong>não significa que “está devendo” no próximo</strong>.
        </p>
        <div className="delay-list">
          {delayRows.map((d) => (
            <div key={d.number} className="delay-row">
              <em>{padNumber(d.number, cfg.zeroPad)}</em>
              <span>{d.delay} concurso(s)</span>
              <i
                style={{
                  width: `${Math.min(100, (d.delay / Math.max(1, avgDelay * 2)) * 100)}%`,
                }}
              />
            </div>
          ))}
        </div>
        {onPatchPool && delayRows.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const top = delayRows.slice(0, Math.min(8, delayRows.length)).map((d) => d.number)
              onPatchPool(top)
            }}
          >
            Incluir as 8 mais atrasadas no pool
          </button>
        )}
      </section>

      {/* 2 Filters */}
      <section className="stats-block">
        <h4>2. Sugerir filtros</h4>
        <p className="stats-hint">
          {forecast.reasons.slice(0, 2).join(' · ') || 'Paridade, eco e soma pelo histórico'}
        </p>
        <div className="radar-chips" style={{ marginBottom: 8 }}>
          <em>{forecast.evenOdd}</em>
          {forecast.strategies.slice(0, 5).map((s) => (
            <em key={s}>{s.replace(/_/g, ' ')}</em>
          ))}
        </div>
        <button type="button" className="btn btn-recommend" onClick={applyFilters}>
          Aplicar filtros sugeridos
        </button>
      </section>

      {/* 3 Generate */}
      <section className="stats-block">
        <h4>3. Montar lote</h4>
        <label className="boost-budget-field">
          <span>Quantidade de jogos</span>
          <input
            type="number"
            min={1}
            max={20}
            value={gamesCount}
            onChange={(e) => setGamesCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          />
        </label>
        <button type="button" className="btn btn-primary budget-generate-btn" onClick={generateLot}>
          Gerar {gamesCount} jogo(s) pelo ranking
        </button>
      </section>

      {/* 4 Simulate */}
      <section className="stats-block">
        <h4>4. Simular nos concursos passados</h4>
        <label className="boost-budget-field">
          <span>Olhar últimos</span>
          <select value={simN} onChange={(e) => setSimN(Number(e.target.value))}>
            {[15, 20, 30, 40].map((n) => (
              <option key={n} value={n}>
                {n} concursos
              </option>
            ))}
          </select>
        </label>
        {!pendingGames.filter((g) => g.lotteryId === lotteryId).length ? (
          <p className="stats-hint">Gere o lote no passo 3 para ver o % de faixa mínima no passado.</p>
        ) : sim && simExtra ? (
          <>
            <div className="sim-score-main">
              <strong>{(sim.rate * 100).toFixed(1)}%</strong>
              <span>
                {sim.prizedContests}/{sim.contests} com {sim.minLabel} · média{' '}
                {sim.avgBestHits.toFixed(1)} pts
              </span>
            </div>
            <div className="budget-live-grid">
              <div>
                <span>Quase-prêmio</span>
                <em>{simExtra.near}</em>
              </div>
              <div>
                <span>Zero acerto</span>
                <em>{simExtra.zeros}</em>
              </div>
              <div>
                <span>Melhor no período</span>
                <em>
                  {simExtra.best} pts
                  {simExtra.bestContest ? ` (#${simExtra.bestContest.concurso})` : ''}
                </em>
              </div>
              <div>
                <span>Jogos testados</span>
                <em>{pendingGames.filter((g) => g.lotteryId === lotteryId).length}</em>
              </div>
            </div>
          </>
        ) : (
          <p className="stats-hint">Sem dados suficientes para simular.</p>
        )}
      </section>

      <p className="sieve-disclaimer">
        “Mais possível relativo” = saiu mais vezes no recorte analisado. Cada sorteio continua
        independente — use para organizar o jogo, não como garantia.
      </p>
    </div>
  )
}
