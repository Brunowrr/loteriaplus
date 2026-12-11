# Deploy GitHub Pages (quando for publicar)

O app já está preparado com `base: './'`, login por hash e fallback de API pública (Heroku) — o proxy Vite `/api-caixa` **não existe** no Pages.

## Opção A — GitHub Actions (recomendado)

1. Suba o repositório no GitHub.
2. Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**.
3. Faça push na `main` (ou rode o workflow **Deploy GitHub Pages** manualmente em Actions).
4. A URL será `https://<user>.github.io/<repo>/`.

## Opção B — pasta `dist` via CLI

```bash
npm run build
npx --yes gh-pages -d dist
```

Ou: `npm run deploy:pages` (mesmo comando).

## Checklist pós-deploy

- [ ] Abrir a URL e passar pelo login
- [ ] Conferir se resultados da Caixa carregam (fallback Heroku)
- [ ] Testar Meus jogos / banca / copiar lote no celular
- [ ] Lembrar: login client-side é portão, não autenticação de servidor

## Ainda não publicar?

Pode ignorar este arquivo até o estágio final. Continue no `npm run dev` local.
