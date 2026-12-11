import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' funciona no dev e no GitHub Pages (projeto ou user site) sem path fixo.
// Quando for publicar: npm run build → pasta dist/ no branch gh-pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api-caixa': {
        target: 'https://servicebus2.caixa.gov.br',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-caixa/, '/portaldeloterias/api'),
        secure: false,
      },
    },
  },
})
