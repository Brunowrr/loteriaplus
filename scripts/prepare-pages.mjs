import { cpSync, copyFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const dist = join(root, 'dist')
const docs = join(root, 'docs')

copyFileSync(join(dist, 'index.html'), join(dist, '404.html'))

if (existsSync(docs)) rmSync(docs, { recursive: true, force: true })
mkdirSync(docs, { recursive: true })
cpSync(dist, docs, { recursive: true })
writeFileSync(join(docs, '.nojekyll'), '')

console.log('Pages ready → docs/ (use GitHub Pages: branch main, folder /docs)')
