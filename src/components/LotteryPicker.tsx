import { LOTTERIES, LOTTERY_LIST } from '../data/lotteries'
import type { LotteryId } from '../types/lottery'
import { LotteryLogo } from './LotterySymbol'

type Props = {
  value: LotteryId
  onChange: (id: LotteryId) => void
}

export function LotteryPicker({ value, onChange }: Props) {
  const current = LOTTERIES[value]

  return (
    <div className="lottery-picker">
      {/* Mobile: atual + trilho compacto com logos */}
      <div className="lottery-mobile-head" style={{ ['--chip' as string]: current.color }}>
        <LotteryLogo id={current.id} name={current.name} />
        <span className="lottery-mobile-name">{current.shortName || current.name}</span>
      </div>

      <div className="lottery-rail" role="listbox" aria-label="Escolher loteria">
        {LOTTERY_LIST.map((l) => (
          <button
            key={l.id}
            type="button"
            role="option"
            aria-selected={value === l.id}
            className={`lottery-chip ${value === l.id ? 'active' : ''}`}
            style={{ ['--chip' as string]: l.color }}
            onClick={() => onChange(l.id)}
            aria-label={l.name}
            title={l.name}
          >
            <LotteryLogo id={l.id} name={l.name} />
            <span className="lottery-chip-label">{l.shortName || l.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
