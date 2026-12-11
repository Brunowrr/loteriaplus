import { useMemo, useState } from 'react'
import { formatBRL } from '../data/pricing'
import { calcRoi, currentMonthKey, ensureBankrollMonth } from '../services/bankroll'
import { saveBankroll, type BankrollSettings } from '../services/storage'
import type { GeneratedGame } from '../types/lottery'

type Props = {
  games: GeneratedGame[]
  bankroll: BankrollSettings
  onChange: (next: BankrollSettings) => void
}

export function BankrollPanel({ games, bankroll, onChange }: Props) {
  const roi = useMemo(() => calcRoi(games, bankroll), [games, bankroll])
  const [budget, setBudget] = useState(String(bankroll.monthlyBudget))
  const [cap, setCap] = useState(String(bankroll.perContestCap))

  function apply() {
    const next = ensureBankrollMonth({
      monthKey: bankroll.monthKey || currentMonthKey(),
      monthlyBudget: Math.max(0, Number(budget) || 0),
      perContestCap: Math.max(0, Number(cap) || 0),
    })
    saveBankroll(next)
    onChange(next)
  }

  return (
    <div className={`bank-panel ${roi.overBudget ? 'is-over' : ''}`}>
      <div className="section-head" style={{ marginBottom: 8 }}>
        <div>
          <h4 style={{ margin: 0 }}>Banca · {roi.monthKey || currentMonthKey()}</h4>
          <p style={{ margin: 0 }}>Controle de gasto — sem ilusão de lucro garantido</p>
        </div>
      </div>

      <div className="bank-stats">
        <div>
          <span>Gasto</span>
          <strong>{formatBRL(roi.spent)}</strong>
        </div>
        <div>
          <span>Prêmios</span>
          <strong>{formatBRL(roi.won)}</strong>
        </div>
        <div>
          <span>Saldo</span>
          <strong className={roi.balance >= 0 ? 'is-ok' : 'is-bad'}>{formatBRL(roi.balance)}</strong>
        </div>
        <div>
          <span>Resta na banca</span>
          <strong>{formatBRL(roi.remaining)}</strong>
        </div>
      </div>

      {roi.overBudget && (
        <p className="bank-alert">Atenção: gasto do mês passou da banca definida.</p>
      )}

      <div className="bank-edit">
        <label>
          Banca mensal (R$)
          <input
            type="number"
            min={0}
            step={5}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </label>
        <label>
          Teto por concurso (R$)
          <input
            type="number"
            min={0}
            step={1}
            value={cap}
            onChange={(e) => setCap(e.target.value)}
          />
        </label>
        <button type="button" className="btn btn-secondary btn-sm" onClick={apply}>
          Salvar banca
        </button>
      </div>

      <p className="bank-foot">
        {roi.purchasedCount} jogo(s) comprado(s) este mês · marque “Comprado” nos lotes após jogar na
        Caixa
      </p>
    </div>
  )
}
