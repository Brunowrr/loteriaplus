import { LOTTERY_LIST } from '../data/lotteries'
import type { LotteryId } from '../types/lottery'
import { LotteryLogo, LotterySymbol } from './LotterySymbol'

type Props = {
  value: LotteryId
  onChange: (id: LotteryId) => void
}

/**
 * Desktop: logos oficiais no trilho.
 * Mobile: ícone + nome curto (uma vez — sem cabeçalho duplicado).
 */
export function LotteryPicker({ value, onChange }: Props) {
  return (
    <div className="lottery-picker">
      <div className="lottery-rail" role="listbox" aria-label="Escolher loteria">
        {LOTTERY_LIST.map((l) => {
          const selected = value === l.id
          const short = l.shortName || l.name
          return (
            <button
              key={l.id}
              type="button"
              role="option"
              aria-selected={selected}
              className={`lottery-chip ${selected ? 'active' : ''}`}
              style={{ ['--chip' as string]: l.color }}
              onClick={() => onChange(l.id)}
              aria-label={l.name}
              title={l.name}
            >
              <span className="lottery-chip-desktop">
                <LotteryLogo id={l.id} name={l.name} />
              </span>
              <span className="lottery-chip-mobile">
                <LotterySymbol id={l.id} size={22} />
                <span className="lottery-chip-label">{short}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
