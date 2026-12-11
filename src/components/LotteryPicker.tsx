import { LOTTERY_LIST } from '../data/lotteries'
import type { LotteryId } from '../types/lottery'
import { LotteryLogo } from './LotterySymbol'

type Props = {
  value: LotteryId
  onChange: (id: LotteryId) => void
}

export function LotteryPicker({ value, onChange }: Props) {
  return (
    <div className="lottery-rail">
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
  )
}
