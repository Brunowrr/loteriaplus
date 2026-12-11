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

function parseMoney(raw: string): number {
  const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '')
  if (!cleaned) return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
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
  const defaultBudget = Math.max(Math.ceil(unitSimple * 5), unitSimple)
  const [budgetText, setBudgetText] = useState(String(defaultBudget))
  const [focus, setFocus] = useState<PrizeFocus>(filters.prizeFocus ?? 'min')
  const [remindHour, setRemindHour] = useState(10)
  const [agenda, setAgenda] = useState<AgendaItem[]>(() => loadAgenda())

  const budget = parseMoney(budgetText)

  useEffect(() => {
    const base = Math.max(Math.ceil(unitSimple * 5), unitSimple)
    const capped =
      spendCap != null && Number.isFinite(spendCap) && spendCap > 0
        ? Math.min(base, spendCap)
        : base
    const start = Math.max(unitSimple, capped)
    setBudgetText(String(Number(start.toFixed(2))))
    setFocus(filters.prizeFocus ?? 'min')
  }, [lotteryId, unitSimple, filters.prizeFocus]) // spendCap não reseta enquanto digita

  useEffect(() => {
    const saved = agenda.find((a) => a.lotteryId === lotteryId)
    if (saved) {
      setBudgetText(String(saved.budget))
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

  const maxGamesSimple =
    unitSimple > 0 ? Math.max(0, Math.floor(effectiveBudget / unitSimple)) : 0

  const item = agenda.find((a) => a.lotteryId === lotteryId)
  const dueSoon =
    item?.enabled &&
    nextContest != null &&
    item.targetContest != null &&
    item.targetContest <= nextContest
  const overCap = spendCap != null && budget > spendCap + 0.01

  const quickAmounts = useMemo(() => {
    const caps =
      spendCap != null && spendCap > 0
        ? [unitSimple, unitSimple * 3, unitSimple * 5, unitSimple * 10, spendCap]
        : [unitSimple, unitSimple * 3, unitSimple * 5, unitSimple * 10, 50, 100]
    return [...new Set(caps.map((v) => Number(Math.max(unitSimple, v).toFixed(2))))]
      .filter((v) => spendCap == null || spendCap <= 0 || v <= spendCap + 0.01)
      .slice(0, 5)
  }, [unitSimple, spendCap])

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
        {nextContest != null ? ` · próximo concurso ${nextContest}` : ''}
      </p>
      <p className="auto-disclaimer">
        Digite o valor — a quantidade de jogos se ajusta na hora.
      </p>

      {spendCap != null && (
        <p className={`bank-cap-line ${spendCap < unitSimple ? 'is-bad' : ''}`}>
          Disponível: <strong>{formatBRL(Math.max(0, spendCap))}</strong>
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

      <label className="boost-budget-field">
        <span>Quanto quer gastar</span>
        <div className="boost-budget-input">
          <span className="boost-currency">R$</span>
          <input
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={budgetText}
            onChange={(e) => setBudgetText(e.target.value)}
            onBlur={() => {
              if (budget > 0) setBudgetText(String(Number(budget.toFixed(2))))
            }}
            placeholder={String(unitSimple)}
          />
        </div>
      </label>

      <div className="budget-quick-row" aria-label="Atalhos de valor">
        {quickAmounts.map((v) => (
          <button
            key={v}
            type="button"
            className={`budget-quick-chip ${Math.abs(budget - v) < 0.01 ? 'is-on' : ''}`}
            onClick={() => setBudgetText(String(v))}
          >
            {formatBRL(v)}
          </button>
        ))}
      </div>

      <div className="budget-live-card" aria-live="polite">
        {plan ? (
          <>
            <div className="budget-live-main">
              <strong>{plan.gamesCount}</strong>
              <span>jogo(s)</span>
            </div>
            <div className="budget-live-grid">
              <div>
                <span>Cartela</span>
                <em>
                  {plan.pick} dez. · {formatBRL(plan.unitPrice)}
                </em>
              </div>
              <div>
                <span>Total</span>
                <em>{formatBRL(plan.totalCost)}</em>
              </div>
              <div>
                <span>Sobra</span>
                <em>{formatBRL(plan.leftover)}</em>
              </div>
              <div>
                <span>Chance</span>
                <em>
                  ~{formatPercent(plan.anyPrize * 100)} ({formatOddsRatio(plan.anyPrize)})
                </em>
              </div>
            </div>
            <p className="budget-live-hint">
              Com {formatBRL(effectiveBudget)} cabem até {maxGamesSimple} jogo(s) simples · plano
              escolhe o melhor encaixe
            </p>
          </>
        ) : (
          <p className="boost-plan muted">
            Digite pelo menos {formatBRL(unitSimple)} (aposta mínima).
          </p>
        )}
      </div>

      {overCap && (
        <p className="bank-alert">
          Acima do disponível — calculando com {formatBRL(effectiveBudget)}.
        </p>
      )}

      <button
        type="button"
        className="btn btn-primary budget-generate-btn"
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
        Gerar {plan ? `${plan.gamesCount} jogo(s)` : 'lote'}
      </button>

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
