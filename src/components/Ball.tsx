import type { CSSProperties, ReactNode } from 'react'
import { padNumber } from '../services/math'

type BallProps = {
  number: number
  zeroPad?: boolean
  state?: 'default' | 'selected' | 'fixed' | 'excluded' | 'hit' | 'miss'
  hot?: boolean
  cold?: boolean
  temperature?: 'hot' | 'cold' | 'neutral'
  drawing?: boolean
  color?: string
  onClick?: () => void
  size?: 'sm' | 'md' | 'lg' | 'xl'
  showTempLabel?: boolean
  /** Bola rica com brilho, anel e sombra (Premiação / destaque) */
  variant?: 'plain' | 'premium'
  /** Índice para stagger de entrada */
  index?: number
  /** Força animação de entrada premium */
  enter?: boolean
}

export function Ball({
  number,
  zeroPad = true,
  state = 'default',
  hot = false,
  cold = false,
  temperature,
  drawing = false,
  color,
  onClick,
  size = 'md',
  showTempLabel = false,
  variant = 'plain',
  index = 0,
  enter = false,
}: BallProps) {
  const temp = temperature ?? (hot ? 'hot' : cold ? 'cold' : undefined)
  const premium = variant === 'premium'
  const className = [
    'ball',
    state !== 'default' ? state : '',
    temp === 'hot' ? 'hot' : '',
    temp === 'cold' ? 'cold' : '',
    drawing ? 'drawing' : '',
    premium ? 'premium' : '',
    premium && enter ? 'premium-enter' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const sizeStyle: CSSProperties =
    size === 'xl'
      ? { width: 68, height: 68, fontSize: '1.2rem' }
      : size === 'lg'
        ? { width: 56, height: 56, fontSize: '1.05rem' }
        : size === 'sm'
          ? { fontSize: '0.7rem' }
          : {}

  const style: CSSProperties = {
    ['--ball' as string]: color,
    ['--ball-i' as string]: index,
    ...sizeStyle,
  }

  const label = temp === 'hot' ? 'quente' : temp === 'cold' ? 'fria' : undefined
  const aria = `Número ${number}${label ? ` (${label})` : ''}`

  const inner: ReactNode = (
    <>
      {premium && (
        <>
          <span className="ball-gloss" aria-hidden />
          <span className="ball-shine" aria-hidden />
          <span className="ball-rim" aria-hidden />
        </>
      )}
      <span className="ball-num">{padNumber(number, zeroPad)}</span>
    </>
  )

  return (
    <span className={`ball-wrap ${premium ? 'ball-wrap-premium' : ''}`}>
      {onClick ? (
        <button type="button" className={className} style={style} onClick={onClick} aria-label={aria}>
          {inner}
        </button>
      ) : (
        <span className={className} style={style} role="img" aria-label={aria}>
          {inner}
        </span>
      )}
      {showTempLabel && label && <span className={`temp-label ${temp}`}>{label}</span>}
    </span>
  )
}
