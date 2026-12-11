async function main() {
  for (const url of [
    'https://loteriascaixa-api.herokuapp.com/api/lotofacil/latest',
    'https://servicebus2.caixa.gov.br/portaldeloterias/api/lotofacil',
  ]) {
    try {
      const r = await fetch(url)
      console.log('\nURL', url, 'status', r.status)
      const j = (await r.json()) as Record<string, unknown>
      console.log('keys', Object.keys(j).slice(0, 40))
      console.log('listaDezenas', j.listaDezenas)
      console.log('dezenas', j.dezenas)
      console.log('numero', j.numero ?? j.concurso)
      console.log('sample', JSON.stringify(j).slice(0, 400))
    } catch (e) {
      console.log('fail', url, e)
    }
  }
}

main()
