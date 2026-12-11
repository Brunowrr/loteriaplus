import type { LotteryId } from '../types/lottery'

type Props = {
  id: LotteryId
  size?: number
}

/** Cores oficiais da marca (manual visual Loterias Caixa). */
const BRAND: Record<
  LotteryId,
  { bg: string; dark: string; light: string; accent?: string }
> = {
  megasena: { bg: '#009640', dark: '#008c3b', light: '#8ec899' },
  lotofacil: { bg: '#951b81', dark: '#8a1878', light: '#c692c1' },
  quina: { bg: '#312783', dark: '#2e247a', light: '#9184be' },
  lotomania: { bg: '#f39200', dark: '#e08800', light: '#fccb8d' },
  timemania: { bg: '#ffed00', dark: '#009640', light: '#8ec899', accent: '#fff59b' },
  diadesorte: { bg: '#00aca8', dark: '#01a09c', light: '#a5d7d5' },
  duplasena: { bg: '#a61324', dark: '#8f1020', light: '#e38a94' },
  supersete: { bg: '#c7d300', dark: '#afca09', light: '#e5e99b' },
  maismilionaria: { bg: '#2e3078', dark: '#1f2160', light: '#9aa0d8' },
}

/**
 * Símbolo oficial das Loterias Caixa (marca das 4 pétalas),
 * igual ao bloco à esquerda dos logos oficiais de cada modalidade.
 */
export function LotterySymbol({ id, size = 28 }: Props) {
  const c = BRAND[id]

  // +Milionária: trevos oficiais da modalidade
  if (id === 'maismilionaria') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <rect width="40" height="40" rx="10" fill={c.bg} />
        <g fill="#fff">
          <circle cx="20" cy="12" r="5" />
          <circle cx="13" cy="20" r="5" />
          <circle cx="27" cy="20" r="5" />
        </g>
        <path d="M20 20v12" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        <g fill={c.light} opacity="0.9">
          <circle cx="30" cy="30" r="3.2" />
          <circle cx="26" cy="33" r="3.2" />
          <circle cx="34" cy="33" r="3.2" />
        </g>
      </svg>
    )
  }

  // Timemania: marca amarela + pétalas verdes (logo oficial)
  if (id === 'timemania') {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
        <rect width="40" height="40" rx="10" fill={c.bg} />
        <path d="M0 0h18l22 40H0V0z" fill={c.dark} />
        <circle cx="14" cy="12" r="4.2" fill="#fff" />
        <circle cx="24" cy="12" r="4.2" fill={c.light} />
        <circle cx="14" cy="22" r="4.2" fill={c.light} />
        <circle cx="24" cy="22" r="4.2" fill="#fff" />
      </svg>
    )
  }

  // Marca padrão das Loterias Caixa (4 pétalas)
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect width="40" height="40" rx="10" fill={c.bg} />
      <path d="M0 0h18l22 40H0V0z" fill={c.dark} />
      {/* pétalas — mesma geometria dos logos oficiais */}
      <circle cx="14" cy="12" r="4.4" fill="#fff" />
      <circle cx="24.5" cy="12" r="4.4" fill={c.light} />
      <circle cx="14" cy="22.5" r="4.4" fill={c.light} />
      <circle cx="24.5" cy="22.5" r="4.4" fill="#fff" />
    </svg>
  )
}

export function LotteryLogo({ id, name }: { id: LotteryId; name: string }) {
  return (
    <img
      className="lottery-logo-img"
      src={`${import.meta.env.BASE_URL}logos/${id}.svg`}
      alt={name}
      draggable={false}
    />
  )
}
