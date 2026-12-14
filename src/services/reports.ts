import type { ReportRow } from './dashboard'

/**
 * Escapa célula CSV (separador `;`, Excel BR).
 * Mitiga CSV Injection: valores que começam com = + - @ ou tab/CR
 * recebem prefixo `'` e aspas — o Excel trata como texto, sem fórmula.
 */
export function csvEscape(value: string | number): string {
  let s = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`
  }
  if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

/**
 * Gera CSV com BOM UTF-8 para Excel abrir acentos corretamente.
 * Separador `;` (padrão BR no Excel).
 */
export function rowsToCsv(
  rows: ReportRow[],
  opts?: { title?: string; periodLabel?: string; modalityLabel?: string },
): string {
  const headerLines: string[] = []
  if (opts?.title) headerLines.push(csvEscape(`# ${opts.title}`))
  if (opts?.periodLabel) headerLines.push(csvEscape(`# Período: ${opts.periodLabel}`))
  if (opts?.modalityLabel) headerLines.push(csvEscape(`# Modalidade: ${opts.modalityLabel}`))
  headerLines.push(csvEscape(`# Gerado em: ${new Date().toLocaleString('pt-BR')}`))
  headerLines.push(csvEscape('# Credenciais de acesso não entram neste arquivo'))

  if (!rows.length) {
    return `\uFEFF${headerLines.join('\n')}\n${csvEscape('(sem dados)')}\n`
  }

  const keys = Object.keys(rows[0]!)
  const head = keys.map(csvEscape).join(';')
  const body = rows.map((r) => keys.map((k) => csvEscape(r[k] ?? '')).join(';')).join('\n')
  return `\uFEFF${headerLines.join('\n')}\n${head}\n${body}\n`
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * "Excel": CSV com BOM — abre no Excel sem biblioteca xlsx.
 * PDF: use printReportHtml (impressão do navegador → Salvar como PDF).
 */
export function downloadExcelCompatibleCsv(filename: string, csv: string): void {
  const name = filename.replace(/\.xlsx$/i, '').replace(/\.csv$/i, '')
  downloadCsv(`${name}.csv`, csv)
}

export function printReportHtml(opts: {
  title: string
  subtitle?: string
  rows: ReportRow[]
}): void {
  const keys = opts.rows.length ? Object.keys(opts.rows[0]!) : []
  const thead = keys.map((k) => `<th>${escapeHtml(k)}</th>`).join('')
  const tbody = opts.rows
    .map(
      (r) =>
        `<tr>${keys.map((k) => `<td>${escapeHtml(String(r[k] ?? ''))}</td>`).join('')}</tr>`,
    )
    .join('')

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/>
<title>${escapeHtml(opts.title)}</title>
<style>
  body{font-family:system-ui,sans-serif;padding:24px;color:#111}
  h1{font-size:1.25rem;margin:0 0 4px}
  p{color:#444;margin:0 0 16px;font-size:0.9rem}
  table{border-collapse:collapse;width:100%;font-size:0.8rem}
  th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
  th{background:#f3f3f3}
  .note{margin-top:16px;font-size:0.75rem;color:#666}
  @media print{body{padding:0}}
</style></head><body>
<h1>${escapeHtml(opts.title)}</h1>
<p>${escapeHtml(opts.subtitle ?? '')} · ${escapeHtml(new Date().toLocaleString('pt-BR'))}</p>
${
  opts.rows.length
    ? `<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`
    : '<p>Sem dados para este relatório.</p>'
}
<p class="note">LoteriaPlus — dados locais. Auth não incluído. Use a impressão do navegador para PDF.</p>
<script>window.onload=()=>window.print()</script>
</body></html>`

  const w = window.open('', '_blank', 'noopener,noreferrer')
  if (!w) return
  w.document.open()
  w.document.write(html)
  w.document.close()
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
