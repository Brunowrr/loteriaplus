import { useEffect, useMemo, useState } from 'react'
import { BASE_TICKET_PRICE, formatBRL, ticketUnitPrice } from '../data/pricing'
import { LOTTERIES } from '../data/lotteries'
import { planPrizeBudget } from '../services/budget'
import { formatPercent } from '../services/math'
import { formatOddsRatio } from '../services/probability'
import {
  loadAgenda,
  removeAgendaItem,
  upsertAgendaItem,
  type AgendaItem,
} from '../services/storage'
import type { GameFilters, LotteryId, PrizeFocus } from '../types/lottery'

type Props = {
  lotteryId: LotteryId
  filters: GameFilters
  nextContest?: number
  /** Quanto ainda pode gastar (min da banca restante e teto do concurso) */
  spendCap?: number
  onRun: (plan: {
    pick: number
    gamesCount: number
    budget: number
    focus: PrizeFocus
  }) => void
  busy?: boolean
  embedded?: boolean
}

export function AutoDailyPanel({
  lotteryId,
  filters,
  nextContest,
  spendCap,
  onRun,
  busy,
  embedded,
}: Props) {
  const cfg = LOTTERIES[lotteryId]
  const basePrice = BASE_TICKET_PRICE[lotteryId]
  const unitSimple = ticketUnitPrice(lotteryId, cfg.pick)
  const defaultBudget = Math.max(35, Math.ceil(unitSimple * 5))
  const [budget, setBudget] = useState(defaultBudget)
  const [focus, setFocus] = useState<PrizeFocus>(filters.prizeFocus ?? 'min')
  const [remindHour, setRemindHour] = useState(10)
  const [agenda, setAgenda] = useState<AgendaItem[]>(() => loadAgenda())

  useEffect(() => {
    const base = Math.max(Math.ceil(unitSimple * 5), unitSimple)
    const capped =
      spendCap != null && Number.isFinite(spendCap) && spendCap > 0
        ? Math.min(base, spendCap)
        : base
    setBudget(Math.max(unitSimple, capped))
    setFocus(filters.prizeFocus ?? 'min')
  }, [lotteryId, unitSimple, filters.prizeFocus, spendCap])

  useEffect(() => {
    const saved = agenda.find((a) => a.lotteryId === lotteryId)
    if (saved) {
      const capped =
        spendCap != null && spendCap > 0 ? Math.min(saved.budget, spendCap) : saved.budget
      setBudget(Math.max(unitSimple, capped))
      setFocus(saved.focus)
      setRemindHour(saved.remindHour)
    }
  }, [lotteryId]) // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveBudget =
    spendCap != null && spendCap > 0 ? Math.min(budget, spendCap) : budget

  const plan = useMemo(
    () => planPrizeBudget(lotteryId, effectiveBudget, focus),
    [lotteryId, effectiveBudget, focus],
  )
  const item = agenda.find((a) => a.lotteryId === lotteryId)
  const dueSoon =
    item?.enabled &&
    nextContest != null &&
    item.targetContest != null &&
    item.targetContest <= nextContest
  const overCap = spendCap != null && budget > spendCap + 0.01

  function saveToAgenda() {
    const next = upsertAgendaItem({
      lotteryId,
      budget: effectiveBudget,
      focus,
      targetContest: nextContest,
      enabled: true,
      remindHour,
      note: plan
        ? `${plan.gamesCount}×${plan.pick} dez. · ${formatBRL(plan.totalCost)}`
        : undefined,
      updatedAt: new Date().toISOString(),
    })
    setAgenda(next)
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission()
    }
  }

  function clearAgenda() {
    setAgenda(removeAgendaItem(lotteryId))
  }

  return (
    <div
      className={`${embedded ? 'auto-daily embedded' : 'section panel auto-daily themed-side'}`}
      style={{ ['--lot' as string]: cfg.color, ['--filter-accent' as string]: cfg.color }}
    >
      <div className="odds-head-line">
        <h3>Lote do dia</h3>
        <span className="odds-badge">Caixa</span>
      </div>
      <p className="boost-honest">
        Simples ({cfg.pick} dez.): <strong>{formatBRL(basePrice)}</strong>
        {plan && plan.pick !== cfg.pick ? ` · plano: ${formatBRL(plan.unitPrice)}` : ''}
        {' · '}histórico + filtros recomendados
        {nextContest != null ? ` · próximo concurso ${nextContest}` : ''}
      </p>
      <p className="auto-disclaimer">
        Organização + matemática combinatória — sem garantia de lucro. Prefira vários jogos
        simples dentro da banca.
      </p>

      {spendCap != null && (
        <p className={`bank-cap-line ${spendCap < unitSimple ? 'is-bad' : ''}`}>
          Disponível agora: <strong>{formatBRL(Math.max(0, spendCap))}</strong>
          {spendCap < unitSimple ? ' · banca/teto esgotado' : ' (banca restante ∩ teto do concurso)'}
        </p>
      )}

      <div className="boost-chips" style={{ marginBottom: 8 }}>
        {(
          [
            ['min', 'Faixa mínima'],
            ['balanced', 'Equilíbrio'],
            ['jackpot', 'Jackpot'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`filter-chip ${focus === id ? 'is-on' : ''}`}
            onClick={() => setFocus(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="boost-budget-row">
        <label className="boost-budget-input">
          R$
          <input
            type="number"
            min={unitSimple}
            step={0.5}
            value={budget}
            onChange={(e) => setBudget(Number(e.target.value) || 0)}
          />
        </label>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!plan || busy || (spendCap != null && spendCap < unitSimple)}
          onClick={() =>
            plan &&
            onRun({
              pick: plan.pick,
              gamesCount: plan.gamesCount,
              budget: effectiveBudget,
              focus,
            })
          }
        >
          Gerar lote do dia
        </button>
      </div>

      {overCap && (
        <p className="bank-alert">Orçamento acima do disponível — usando {formatBRL(effectiveBudget)}.</p>
      )}

      {plan ? (
        <div className="boost-plan auto-price-breakdown">
          <p>
            Conta: <strong>{plan.gamesCount}</strong> jogo(s) ×{' '}
            <strong>{formatBRL(plan.unitPrice)}</strong> ({plan.pick} dez.) ={' '}
            <strong>{formatBRL(plan.totalCost)}</strong>
            {plan.leftover > 0.05 ? ` · sobra ${formatBRL(plan.leftover)}` : ''}
          </p>
          <p>
            Chance math ~{formatPercent(plan.anyPrize * 100)} ({formatOddsRatio(plan.anyPrize)})
          </p>
        </div>
      ) : (
        <p className="boost-plan muted">
          Orçamento abaixo da aposta mínima ({formatBRL(unitSimple)}).
        </p>
      )}

      <details className="agenda-box">
        <summary className="agenda-summary">Agenda e lembrete</summary>
        <div className="agenda-row">
          <label>
            Lembrete
            <select
              value={remindHour}
              onChange={(e) => setRemindHour(Number(e.target.value))}
            >
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-secondary btn-sm" onClick={saveToAgenda}>
            Salvar na agenda
          </button>
          {item && (
            <button type="button" className="btn btn-danger btn-sm" onClick={clearAgenda}>
              Remover
            </button>
          )}
        </div>
        {item?.enabled && (
          <p className={`agenda-status ${dueSoon ? 'is-due' : ''}`}>
            Agenda: R$ {item.budget.toFixed(2)} · {item.focus}
            {item.targetContest != null ? ` · concurso ${item.targetContest}` : ''}
            {' · '}~{String(item.remindHour).padStart(2, '0')}:00
            {item.note ? ` · ${item.note}` : ''}
            {dueSoon ? ' · gerar agora' : ''}
          </p>
        )}
        {agenda.filter((a) => a.enabled && a.lotteryId !== lotteryId).length > 0 && (
          <ul className="agenda-list">
            {agenda
              .filter((a) => a.enabled && a.lotteryId !== lotteryId)
              .map((a) => (
                <li key={a.lotteryId}>
                  {LOTTERIES[a.lotteryId].shortName}: R$ {a.budget.toFixed(0)}
                  {a.targetContest != null ? ` · #${a.targetContest}` : ''}
                </li>
              ))}
          </ul>
        )}
      </details>
    </div>
  )
}
