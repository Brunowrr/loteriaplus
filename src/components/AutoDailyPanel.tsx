import { useEffect, useMemo, useState } from 'react'
import { BASE_TICKET_PRICE, formatBRL, ticketUnitPrice } from '../data/pricing'
import { LOTTERIES } from '../data/lotteries'
import { formatMoneyInput, parseMoneyBR, planPrizeBudget } from '../services/budget'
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
  /** Só aviso de banca — não limita o valor digitado */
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
  const defaultBudget = Math.max(Math.ceil(unitSimple * 5), unitSimple)
  const [budgetText, setBudgetText] = useState(formatMoneyInput(defaultBudget))
  const [focus, setFocus] = useState<PrizeFocus>(filters.prizeFocus ?? 'min')
  const [remindHour, setRemindHour] = useState(10)
  const [agenda, setAgenda] = useState<AgendaItem[]>(() => loadAgenda())

  const budget = parseMoneyBR(budgetText)

  useEffect(() => {
    const base = Math.max(Math.ceil(unitSimple * 5), unitSimple)
    setBudgetText(formatMoneyInput(base))
    setFocus(filters.prizeFocus ?? 'min')
  }, [lotteryId, unitSimple, filters.prizeFocus])

  useEffect(() => {
    const saved = agenda.find((a) => a.lotteryId === lotteryId)
    if (saved) {
      setBudgetText(formatMoneyInput(saved.budget))
      setFocus(saved.focus)
      setRemindHour(saved.remindHour)
    }
  }, [lotteryId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Valor digitado manda — banca só avisa
  const plan = useMemo(
    () => planPrizeBudget(lotteryId, budget, focus),
    [lotteryId, budget, focus],
  )

  const maxGamesSimple =
    unitSimple > 0 ? Math.max(0, Math.floor(budget / unitSimple)) : 0

  const item = agenda.find((a) => a.lotteryId === lotteryId)
  const dueSoon =
    item?.enabled &&
    nextContest != null &&
    item.targetContest != null &&
    item.targetContest <= nextContest
  const overCap = spendCap != null && spendCap >= 0 && budget > spendCap + 0.01

  const quickAmounts = useMemo(() => {
    const caps = [unitSimple, unitSimple * 5, 50, 100, 500, 1000]
    return [...new Set(caps.map((v) => Number(Math.max(unitSimple, v).toFixed(2))))].slice(0, 6)
  }, [unitSimple])

  function saveToAgenda() {
    const next = upsertAgendaItem({
      lotteryId,
      budget,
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
          Banca disponível neste concurso:{' '}
          <strong>{formatBRL(Math.max(0, spendCap))}</strong>
          <span className="bank-cap-hint"> (aviso — não trava o valor)</span>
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
            onChange={(e) => {
              // Permite dígitos, ponto e vírgula
              const next = e.target.value.replace(/[^\d.,]/g, '')
              setBudgetText(next)
            }}
            onBlur={() => {
              if (budget > 0) setBudgetText(formatMoneyInput(budget))
              else setBudgetText('')
            }}
            placeholder={formatMoneyInput(unitSimple) || '0,00'}
          />
        </div>
      </label>

      <div className="budget-quick-row" aria-label="Atalhos de valor">
        {quickAmounts.map((v) => (
          <button
            key={v}
            type="button"
            className={`budget-quick-chip ${Math.abs(budget - v) < 0.01 ? 'is-on' : ''}`}
            onClick={() => setBudgetText(formatMoneyInput(v))}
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
              Com {formatBRL(budget)} cabem {maxGamesSimple} jogo(s) simples · plano usa o melhor
              encaixe no valor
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
          Acima da banca deste concurso ({formatBRL(spendCap ?? 0)}) — mesmo assim gera com{' '}
          {formatBRL(budget)}.
        </p>
      )}

      <button
        type="button"
        className="btn btn-primary budget-generate-btn"
        disabled={!plan || busy}
        onClick={() =>
          plan &&
          onRun({
            pick: plan.pick,
            gamesCount: plan.gamesCount,
            budget,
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
            Agenda: {formatBRL(item.budget)} · {item.focus}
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
                  {LOTTERIES[a.lotteryId].shortName}: {formatBRL(a.budget)}
                  {a.targetContest != null ? ` · #${a.targetContest}` : ''}
                </li>
              ))}
          </ul>
        )}
      </details>
    </div>
  )
}
