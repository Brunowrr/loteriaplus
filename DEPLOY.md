# Deploy GitHub Pages (quando for publicar)

O app já está preparado com `base: './'` (caminhos relativos `./assets/...`), login por hash e fallback de API pública (Heroku) — o proxy Vite `/api-caixa` **não existe** no Pages.

## Tela branca?

Quase sempre é um destes:

1. **Publicou o código-fonte** em vez do `dist/` (Pages apontando para a pasta raiz do repo) — o HTML tenta carregar `/src/main.tsx` e falha.
2. **Build antigo** com caminhos `/assets/...` (absolutos) — no Pages o site fica em `/NOME_DO_REPO/` e os JS/CSS 404.

**Correção:** rode `npm run build` (gera `./assets/...`) e publique só o conteúdo de `dist/`, **ou** use o workflow Actions (Opção A).

## Correção rápida (seu caso: tela branca em brunowrr.github.io/loteriaplus)

O Pages estava servindo a **raiz** (`index.html` com `/src/main.tsx`). Tem que servir a pasta **`/docs`** (build com `./assets/...`).

1. No PC: `npm run build` (atualiza `docs/`)
2. Faça commit/push de `docs/`
3. GitHub → **Settings → Pages**:
   - Source: **Deploy from a branch**
   - Branch: **main**
   - Folder: **`/docs`** (não `/root`)
4. Espere 1–2 min e abra de novo: `https://brunowrr.github.io/loteriaplus/`

## Opção A — GitHub Actions

1. Suba o repositório no GitHub (com `.github/workflows/deploy-pages.yml`).
2. Em **Settings → Pages → Source**, escolha **GitHub Actions**.
3. Push na `main` ou rode o workflow manualmente.
4. URL: `https://<user>.github.io/<repo>/`.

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
