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
    <>
      {/* Mobile: seletor compacto */}
      <label className="lottery-select-wrap">
        <span className="sr-only">Loteria</span>
        <select
          className="lottery-select"
          value={value}
          onChange={(e) => onChange(e.target.value as LotteryId)}
          style={{ ['--chip' as string]: current.color }}
        >
          {LOTTERY_LIST.map((l) => (
            <option key={l.id} value={l.id}>
              {l.shortName || l.name}
            </option>
          ))}
        </select>
      </label>

      {/* Desktop: trilho de logos */}
      <div className="lottery-rail" aria-hidden={false}>
        {LOTTERY_LIST.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`lottery-chip ${value === l.id ? 'active' : ''}`}
            style={{ ['--chip' as string]: l.color }}
            onClick={() => onChange(l.id)}
            aria-label={l.name}
            title={l.name}
          >
            <LotteryLogo id={l.id} name={l.name} />
          </button>
        ))}
      </div>
    </>
  )
}
