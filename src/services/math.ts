export function combinations(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  if (k === 0 || k === n) return 1
  let result = 1
  const kk = Math.min(k, n - k)
  for (let i = 1; i <= kk; i++) {
    result = (result * (n - kk + i)) / i
  }
  return Math.round(result)
}

export function formatBigNumber(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} bi`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)} mi`
  if (n >= 1_000) return `${(n / 1_000).toFixed(2)} mil`
  return n.toLocaleString('pt-BR')
}

export function formatMoney(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatPercent(p: number): string {
  if (p === 0) return '0%'
  if (p < 0.000001) return `${p.toExponential(2)}%`
  if (p < 0.01) return `${p.toFixed(6)}%`
  if (p < 1) return `${p.toFixed(4)}%`
  return `${p.toFixed(2)}%`
}

export function padNumber(n: number, zeroPad: boolean): string {
  if (!zeroPad) return String(n)
  return n < 10 ? `0${n}` : String(n)
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function maxConsecutiveRun(nums: number[]): number {
  if (nums.length === 0) return 0
  const sorted = [...nums].sort((a, b) => a - b)
  let max = 1
  let cur = 1
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      cur++
      max = Math.max(max, cur)
    } else {
      cur = 1
    }
  }
  return max
}
