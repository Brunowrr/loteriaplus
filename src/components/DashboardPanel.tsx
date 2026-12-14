import { useMemo, useState } from 'react'
import { LOTTERIES } from '../data/lotteries'
import { formatBRL } from '../data/pricing'
import { formatMoney } from '../services/math'
import {
  bankrollHistoryRows,
  buildDashboardSnapshot,
  contestReportRows,
  gamesReportRows,
  modalityReportRows,
  performanceReportRows,
  prizedReportRows,
  type DashboardPeriod,
} from '../services/dashboard'
import { downloadExcelCompatibleCsv, printReportHtml, rowsToCsv } from '../services/reports'
import type { ContestResult, GeneratedGame, LotteryId } from '../types/lottery'
import type { BankrollSettings, PerformanceEntry } from '../services/storage'

type Props = {
  games: GeneratedGame[]
  bankroll: BankrollSettings
  performance: PerformanceEntry[]
  contest: ContestResult | null
  lotteryId: LotteryId
  onOpenMeus: () => void
  onOpenPremios: () => void
  onOpenGerar?: () => void
}

const PERIODS: { id: DashboardPeriod; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: '90d', label: '90 dias' },
  { id: 'month', label: 'Mês atual' },
]

export function DashboardPanel({
  games,
  bankroll,
  performance,
  contest,
  lotteryId,
  onOpenMeus,
  onOpenPremios,
  onOpenGerar,
}: Props) {
  const [period, setPeriod] = useState<DashboardPeriod>('all')
  const [filterLot, setFilterLot] = useState<LotteryId | 'all'>('all')
  const [mobileMore, setMobileMore] = useState(false)
  const [report, setReport] = useState<
    'games' | 'modality' | 'contest' | 'perf' | 'prized' | 'bank'
  >('games')

  const contestByLottery = useMemo(() => {
    const map: Partial<Record<LotteryId, ContestResult | null>> = {}
    if (contest) map[lotteryId] = contest
    return map
  }, [contest, lotteryId])

  /** Resumo do app: sempre “tudo / todas” — filtros finos só em detalhes. */
  const homeSnap = useMemo(
    () =>
      buildDashboardSnapshot({
        games,
        bankroll,
        performance,
        contestByLottery,
        filters: { period: 'all', lotteryId: 'all' },
      }),
    [games, bankroll, performance, contestByLottery],
  )

  const snap = useMemo(
    () =>
      buildDashboardSnapshot({
        games,
        bankroll,
        performance,
        contestByLottery,
        filters: { period, lotteryId: filterLot },
      }),
    [games, bankroll, performance, contestByLottery, period, filterLot],
  )

  const periodLabel = PERIODS.find((p) => p.id === period)?.label ?? period
  const modalityLabel =
    filterLot === 'all' ? 'Todas' : LOTTERIES[filterLot]?.name ?? filterLot

  const filteredGames = useMemo(() => {
    return games.filter((g) => {
      if (filterLot !== 'all' && g.lotteryId !== filterLot) return false
      if (period === 'all') return true
      const t = Date.parse(g.createdAt)
      if (!Number.isFinite(t)) return false
      if (period === 'month') {
        const d = new Date()
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        return g.createdAt.slice(0, 7) === key
      }
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
      return Date.now() - t <= days * 864e5
    })
  }, [games, filterLot, period])

  const maxMod = Math.max(1, ...snap.byModality.map((m) => m.total))

  const prizeHint =
    contest && contest.valorEstimadoProximoConcurso > 0
      ? formatMoney(contest.valorEstimadoProximoConcurso)
      : null

  function exportCurrent(kind: 'csv' | 'excel' | 'print') {
    const rows =
      report === 'games'
        ? gamesReportRows(filteredGames)
        : report === 'modality'
          ? modalityReportRows(snap)
          : report === 'contest'
            ? contestReportRows(filteredGames)
            : report === 'prized'
              ? prizedReportRows(filteredGames)
              : report === 'bank'
                ? bankrollHistoryRows(filteredGames)
                : performanceReportRows(
                    filterLot === 'all'
                      ? performance
                      : performance.filter((p) => p.lotteryId === filterLot),
                  )
    const titles: Record<typeof report, string> = {
      games: 'Relatório — Meus jogos',
      modality: 'Relatório — Por modalidade',
      contest: 'Relatório — Por concurso',
      perf: 'Relatório — Conferências / desempenho',
      prized: 'Relatório — Premiações identificadas',
      bank: 'Relatório — Histórico da banca',
    }
    const title = titles[report]
    const csv = rowsToCsv(rows, {
      title,
      periodLabel,
      modalityLabel,
    })
    const stamp = new Date().toISOString().slice(0, 10)
    if (kind === 'print') {
      printReportHtml({
        title,
        subtitle: `${periodLabel} · ${modalityLabel}`,
        rows,
      })
      return
    }
    downloadExcelCompatibleCsv(`loteriaplus-${report}-${stamp}`, csv)
  }

  return (
    <div className="section panel dashboard-panel">
      {/* —— Home compacta (mobile / PWA) —— */}
      <div className="dash-app-home">
        <div className="dash-app-head">
          <h3>Início</h3>
          <p className="muted">Resumo local · sem previsão</p>
        </div>

        <div className="dash-home-stats">
          <article className="dash-stat">
            <span>Jogos</span>
            <strong>{homeSnap.totals.games}</strong>
          </article>
          <article className="dash-stat">
            <span>Pendentes</span>
            <strong>{homeSnap.totals.pending}</strong>
          </article>
          <article className="dash-stat">
            <span>Gastos</span>
            <strong>{homeSnap.labels.spent}</strong>
          </article>
          <article className="dash-stat">
            <span>Rateios</span>
            <strong>{homeSnap.labels.prizes}</strong>
          </article>
        </div>

        <p className="dash-home-contest">
          {contest ? (
            <>
              <strong>{LOTTERIES[lotteryId].shortName}</strong>
              {` · #${contest.concurso}`}
              {contest.data ? ` · ${contest.data}` : ''}
              {prizeHint ? ` · estimado ${prizeHint}` : ''}
            </>
          ) : (
            <>{LOTTERIES[lotteryId].shortName} · abra Resultados para atualizar o concurso</>
          )}
        </p>

        {homeSnap.empty && (
          <p className="dash-home-empty muted">
            Ainda sem jogos salvos. Gere um volante ou importe um backup.
          </p>
        )}

        <div className="dash-home-cta">
          {onOpenGerar && (
            <button type="button" className="btn btn-primary" onClick={onOpenGerar}>
              Gerar
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onOpenMeus}>
            Meus jogos
          </button>
        </div>

        <button
          type="button"
          className="dash-more-toggle"
          aria-expanded={mobileMore}
          onClick={() => setMobileMore((v) => !v)}
        >
          {mobileMore ? 'Ocultar detalhes' : 'Ver mais · filtros e relatórios'}
        </button>
      </div>

      {/* —— Detalhes: sempre no desktop; no mobile só com “Ver mais” —— */}
      <div className={`dash-details ${mobileMore ? 'is-open' : ''}`}>
        <div className="section-head dash-details-head">
          <div>
            <h3 className="dash-desktop-title">Início</h3>
            <p>Resumo com dados locais · prêmio identificado ≠ valor recebido</p>
          </div>
          <div className="actions" style={{ marginTop: 0 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenMeus}>
              Meus jogos
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenPremios}>
              Resultados
            </button>
          </div>
        </div>

        <div className="saved-lottery-filters" role="tablist" aria-label="Período">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`gerar-mode-chip ${period === p.id ? 'is-on' : ''}`}
              onClick={() => setPeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="saved-lottery-filters" role="tablist" aria-label="Modalidade">
          <button
            type="button"
            className={`gerar-mode-chip ${filterLot === 'all' ? 'is-on' : ''}`}
            onClick={() => setFilterLot('all')}
          >
            Todas
          </button>
          {(Object.keys(LOTTERIES) as LotteryId[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`gerar-mode-chip ${filterLot === id ? 'is-on' : ''}`}
              onClick={() => setFilterLot(id)}
            >
              {LOTTERIES[id].shortName}
            </button>
          ))}
        </div>

        {snap.empty ? (
          <div className="empty">
            Nenhum jogo neste filtro. Gere ou importe jogos para ver indicadores.
          </div>
        ) : (
          <>
            <div className="dash-stat-grid">
              <article className="dash-stat">
                <span>Jogos cadastrados</span>
                <strong>{snap.totals.games}</strong>
              </article>
              <article className="dash-stat">
                <span>Pendentes</span>
                <strong>{snap.totals.pending}</strong>
              </article>
              <article className="dash-stat">
                <span>Conferidos</span>
                <strong>{snap.totals.checked}</strong>
              </article>
              <article className="dash-stat">
                <span>Premiados (identificados)</span>
                <strong>{snap.totals.prizedIdentified}</strong>
                <small>regra oficial · ≠ recebimento</small>
              </article>
              <article className="dash-stat">
                <span>Gastos registrados</span>
                <strong>{snap.labels.spent}</strong>
                <small>só jogos marcados como comprados</small>
              </article>
              <article className="dash-stat">
                <span>Rateios registrados</span>
                <strong>{snap.labels.prizes}</strong>
                <small>valor da fonte quando houver</small>
              </article>
              <article className="dash-stat">
                <span>Saldo (registrado)</span>
                <strong>{snap.labels.balance}</strong>
                <small>
                  {snap.totals.balanceAvailable
                    ? 'rateio − gasto (dados locais)'
                    : 'sem gasto/prêmio registrados'}
                </small>
              </article>
              <article className="dash-stat">
                <span>Concursos acompanhados</span>
                <strong>{snap.totals.contestsTracked}</strong>
              </article>
            </div>

            <div className="dash-two">
              <section className="dash-block">
                <h4>Por modalidade</h4>
                {snap.byModality.length === 0 ? (
                  <p className="muted">Sem distribuição neste filtro.</p>
                ) : (
                  <ul className="dash-bars">
                    {snap.byModality.map((m) => (
                      <li key={m.lotteryId}>
                        <div className="dash-bar-label">
                          <span>{m.shortName}</span>
                          <strong>{m.total}</strong>
                        </div>
                        <div className="dash-bar-track" aria-hidden>
                          <div
                            className="dash-bar-fill"
                            style={{
                              width: `${(m.total / maxMod) * 100}%`,
                              background: LOTTERIES[m.lotteryId].color,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="dash-block">
                <h4>Banca do mês ({snap.bankroll.monthKey || '—'})</h4>
                <ul className="dash-kv">
                  <li>
                    <span>Orçamento</span>
                    <strong>{formatBRL(snap.bankroll.monthlyBudget)}</strong>
                  </li>
                  <li>
                    <span>Gasto no mês</span>
                    <strong>{formatBRL(snap.bankroll.spentMonth)}</strong>
                  </li>
                  <li>
                    <span>Rateio no mês</span>
                    <strong>{formatBRL(snap.bankroll.wonMonth)}</strong>
                  </li>
                  <li>
                    <span>Restante</span>
                    <strong>{formatBRL(snap.bankroll.remaining)}</strong>
                  </li>
                </ul>
                <h4 style={{ marginTop: 14 }}>Desempenho registrado</h4>
                <ul className="dash-kv">
                  <li>
                    <span>Conferências (lotes)</span>
                    <strong>{snap.performance.checks}</strong>
                  </li>
                  <li>
                    <span>Lotes com prêmio</span>
                    <strong>{snap.performance.prizedBatches}</strong>
                  </li>
                  <li>
                    <span>Quase-acertos</span>
                    <strong>{snap.performance.nearMisses}</strong>
                  </li>
                </ul>
              </section>
            </div>

            <div className="dash-two">
              <section className="dash-block">
                <h4>Distribuição de conferências</h4>
                {snap.totals.games === 0 ? (
                  <p className="muted">Sem jogos para distribuir.</p>
                ) : (
                  <ul className="dash-bars">
                    {(
                      [
                        ['Pendentes', snap.totals.pending, '#94a3b8'],
                        ['Conferidos', snap.totals.checked, '#38bdf8'],
                        ['Premiados (id.)', snap.totals.prizedIdentified, '#4ade80'],
                      ] as const
                    ).map(([label, value, color]) => (
                      <li key={label}>
                        <div className="dash-bar-label">
                          <span>{label}</span>
                          <strong>{value}</strong>
                        </div>
                        <div className="dash-bar-track" aria-hidden>
                          <div
                            className="dash-bar-fill"
                            style={{
                              width: `${(value / Math.max(1, snap.totals.games)) * 100}%`,
                              background: color,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="dash-block">
                <h4>Gastos × rateios (registrados)</h4>
                {!snap.totals.balanceAvailable ? (
                  <p className="muted">
                    Sem gasto comprado nem rateio com valor — gráfico omitido.
                  </p>
                ) : (
                  <ul className="dash-bars">
                    {(
                      [
                        ['Gastos', snap.totals.spentRegistered, '#f87171'],
                        ['Rateios', snap.totals.prizeAmountRegistered, '#4ade80'],
                      ] as const
                    ).map(([label, value, color]) => {
                      const maxV = Math.max(
                        snap.totals.spentRegistered,
                        snap.totals.prizeAmountRegistered,
                        1,
                      )
                      return (
                        <li key={label}>
                          <div className="dash-bar-label">
                            <span>{label}</span>
                            <strong>{formatBRL(value)}</strong>
                          </div>
                          <div className="dash-bar-track" aria-hidden>
                            <div
                              className="dash-bar-fill"
                              style={{
                                width: `${(value / maxV) * 100}%`,
                                background: color,
                              }}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>

            <section className="dash-block">
              <h4>Último concurso carregado (aba Resultados)</h4>
              {contest ? (
                <p className="dash-contest-line">
                  {LOTTERIES[lotteryId].name} · #{contest.concurso}
                  {contest.data ? ` · sorteio ${contest.data}` : ''}
                  {contest.meta
                    ? ` · ${contest.meta.freshness ?? '—'} · ${
                        contest.meta.networkSource ?? contest.meta.source
                      }`
                    : ' · abra Resultados para atualizar'}
                </p>
              ) : (
                <p className="muted">Nenhum resultado em memória nesta sessão.</p>
              )}
            </section>
          </>
        )}

        <section className="dash-block dash-reports">
          <h4>Relatórios e exportação</h4>
          <p className="muted">
            CSV abre no Excel (BOM UTF-8). PDF: use Imprimir → Salvar como PDF. Sem auth.
          </p>
          <div className="saved-lottery-filters" role="tablist" aria-label="Tipo de relatório">
            {(
              [
                ['games', 'Meus jogos'],
                ['modality', 'Por modalidade'],
                ['contest', 'Por concurso'],
                ['perf', 'Conferências'],
                ['prized', 'Premiações'],
                ['bank', 'Banca'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`gerar-mode-chip ${report === id ? 'is-on' : ''}`}
                onClick={() => setReport(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => exportCurrent('csv')}
            >
              CSV / Excel
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => exportCurrent('print')}
            >
              Imprimir / PDF
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
