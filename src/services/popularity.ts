/**
 * Penaliza padrões “bonitos” / populares (sequências, aniversários, progressões).
 * Não muda a chance de acertar — só reduz chance de dividir o prêmio se ganhar.
 */

export function popularityScore(nums: number[]): number {
  if (nums.length < 2) return 0
  const sorted = [...nums].sort((a, b) => a - b)
  let score = 0

  // Sequências consecutivas
  let run = 1
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      run++
      if (run >= 3) score += 2.5
      if (run >= 4) score += 3
    } else {
      run = 1
    }
  }

  // Muitos “aniversário” (1–31)
  const birthday = sorted.filter((n) => n >= 1 && n <= 31).length
  if (birthday / sorted.length >= 0.85 && sorted[sorted.length - 1] <= 31) {
    score += 4
  }

  // Progressão aritmética (ex.: 5,10,15,20…)
  if (sorted.length >= 4) {
    const gaps = sorted.slice(1).map((n, i) => n - sorted[i])
    const sameGap = gaps.every((g) => g === gaps[0] && g > 0)
    if (sameGap) score += 5
  }

  // Todos pares ou todos ímpares
  const even = sorted.filter((n) => n % 2 === 0).length
  if (even === 0 || even === sorted.length) score += 2.2

  // Finais repetidos demais (…7,17,27,37)
  const ends = new Map<number, number>()
  for (const n of sorted) {
    const e = Math.abs(n) % 10
    ends.set(e, (ends.get(e) ?? 0) + 1)
  }
  for (const c of ends.values()) {
    if (c >= 3) score += 1.8
    if (c >= 4) score += 2.5
  }

  // Faixa muito estreita (números colados no volante)
  const span = sorted[sorted.length - 1] - sorted[0]
  const expected = Math.max(10, sorted.length * 3)
  if (span < expected) score += 1.5

  return score
}

/** true se o jogo parece “padrão de volante popular” */
export function isPopularPattern(nums: number[], threshold = 5): boolean {
  return popularityScore(nums) >= threshold
}
