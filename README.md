# LoteriaPlus

Gerador web das loterias brasileiras com filtros por modalidade, números quentes, chance combinatória, premiação oficial da Caixa, conferidor, banca/ROI e fluxo até o volante.

Ferramenta de **organização + matemática** — sem garantia de lucro.

## Rodar

```bash
npm install
npm run dev
```

Abra `http://localhost:5173`. Login local protege o acesso (credenciais só em hash no código).

## O que tem

- Mega-Sena, Lotofácil, Quina, Lotomania, Timemania, Dia de Sorte, Dupla Sena, Super Sete e +Milionária
- Modos Manual / Automático / Avançado + agenda e orçamento
- Odds com correção de sobreposição; Subir faixa após premiação (ex.: 12 na Lotofácil)
- Meus jogos por concurso: comprado → conferido → copiar/imprimir
- Banca mensal, teto por concurso, extrato gasto × prêmio × saldo
- Export/import JSON; login com sessão local

## Build

```bash
npm run build
npm run preview
```

## Publicar no GitHub Pages

Ver [DEPLOY.md](./DEPLOY.md). Ainda não é obrigatório — o sistema já está no estágio de uso local.
