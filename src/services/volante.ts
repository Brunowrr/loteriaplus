import { LOTTERIES } from '../data/lotteries'
import { padNumber } from './math'
import type { GeneratedGame } from '../types/lottery'

export function formatGameLine(g: GeneratedGame, index?: number): string {
  const cfg = LOTTERIES[g.lotteryId]
  const nums = g.numbers.map((n) => padNumber(n, cfg.zeroPad)).join(' ')
  const prefix = index != null ? `J${index + 1}: ` : ''
  let extra = ''
  if (g.extra?.clovers?.length) extra += ` | Trevos ${g.extra.clovers.join('-')}`
  if (g.extra?.team) extra += ` | ${g.extra.team}`
  if (g.extra?.month) extra += ` | ${g.extra.month}`
  return `${prefix}${nums}${extra}`
}

export function formatGamesText(games: GeneratedGame[]): string {
  if (!games.length) return ''
  const cfg = LOTTERIES[games[0].lotteryId]
  const contest =
    games[0].targetContest != null ? `Concurso ${games[0].targetContest}` : 'Sem concurso'
  const header = `${cfg.name} · ${contest} · ${games.length} jogo(s)`
  const lines = games.map((g, i) => formatGameLine(g, i))
  return [header, ...lines].join('\n')
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

/** Abre janela de impressão / anotar volante. */
export function printGamesSheet(games: GeneratedGame[]): void {
  if (!games.length) return
  const cfg = LOTTERIES[games[0].lotteryId]
  const contest =
    games[0].targetContest != null ? `Concurso ${games[0].targetContest}` : 'Sem concurso'
  const rows = games
    .map((g, i) => {
      const balls = g.numbers
        .map((n) => `<span class="ball">${padNumber(n, cfg.zeroPad)}</span>`)
        .join('')
      let extra = ''
      if (g.extra?.clovers?.length) extra += ` Trevos: ${g.extra.clovers.join('-')}`
      if (g.extra?.team) extra += ` Time: ${g.extra.team}`
      if (g.extra?.month) extra += ` Mês: ${g.extra.month}`
      return `<div class="row"><strong>Jogo ${i + 1}</strong><div class="balls">${balls}</div>${
        extra ? `<div class="extra">${extra}</div>` : ''
      }</div>`
    })
    .join('')

  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/>
<title>${cfg.name} · ${contest}</title>
<style>
  body{font-family:system-ui,sans-serif;padding:24px;color:#111}
  h1{font-size:1.25rem;margin:0 0 4px}
  p{margin:0 0 16px;color:#444}
  .row{border:1px solid #ccc;border-radius:10px;padding:12px;margin-bottom:10px}
  .balls{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
  .ball{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;
    border-radius:50%;border:2px solid ${cfg.color};font-weight:700;font-size:0.95rem}
  .extra{margin-top:6px;font-size:0.85rem;color:#555}
  @media print{body{padding:8px}}
</style></head><body>
<h1>LoteriaPlus · ${cfg.name}</h1>
<p>${contest} · ${games.length} jogo(s) · anote no volante ou apresente na lotérica</p>
${rows}
<script>window.onload=()=>{window.print()}</script>
</body></html>`

  const w = window.open('', '_blank', 'noopener,noreferrer,width=720,height=900')
  if (!w) return
  w.document.write(html)
  w.document.close()
}
