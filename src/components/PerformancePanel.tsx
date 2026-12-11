import { LOTTERIES } from '../data/lotteries'
import { summarizePerformance, type PerformanceEntry } from '../services/storage'

type Props = {
  entries: PerformanceEntry[]
  onClear: () => void
}

export function PerformancePanel({ entries, onClear }: Props) {
  const summaries = summarizePerformance(entries)

  if (!entries.length) {
    return (
      <div className="perf-panel empty-soft">
        <p>Histórico vazio — aparece após conferir lotes. Use a Banca para gasto × prêmio.</p>
      </div>
    )
  }

  return (
    <div className="perf-panel">
      <div className="section-head" style={{ marginBottom: 8 }}>
        <div>
          <h4 style={{ margin: 0 }}>Desempenho</h4>
          <p style={{ margin: 0 }}>
            {entries.length} conferência(s) · faixas e estratégias (ROI na Banca)
          </p>
        </div>
        <button type="button" className="btn btn-danger btn-sm" onClick={onClear}>
          Limpar histórico
        </button>
      </div>

      <div className="perf-grid">
        {summaries.map((s) => {
          const cfg = LOTTERIES[s.lotteryId]
          return (
            <article
              key={s.lotteryId}
              className="perf-card"
              style={{ ['--lot' as string]: cfg.color }}
            >
              <header>
                <span className="perf-dot" aria-hidden />
                <strong>{cfg.shortName || cfg.name}</strong>
              </header>
              <ul>
                <li>
                  {s.checks} check(s) · {s.prizedBatches} lote(s) com prêmio
                </li>
                <li>Média melhor jogo: {s.avgBestHits.toFixed(1)} pts</li>
                <li>Quase-prêmio (≤2 pts): {s.nearMisses}</li>
              </ul>
              {s.topStrategies.length > 0 && (
                <div className="perf-tags">
                  {s.topStrategies.map((t) => (
                    <span key={t.tag} className="saved-lot-chip">
                      {t.tag} · {t.prized}/{t.count}
                    </span>
                  ))}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
