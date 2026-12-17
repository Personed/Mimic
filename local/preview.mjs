import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { notices } from './notices.mjs'

// A separate, entirely offline demo. The real server never serves this entry.
const { output } = await build({
  configFile:'local/vite.config.mjs',
  build:{
    write:false, cssCodeSplit:false, assetsInlineLimit:1024 * 1024,
    rollupOptions:{input:'local/ui/preview.js',output:{format:'iife',inlineDynamicImports:true}}
  }
})
const code = output.find(o => o.type === 'chunk').code
const css = output.find(o => o.fileName.endsWith('.css')).source
const notice = (await readFile('LICENSE', 'utf8') + '\n' + notices).replaceAll('-->', '-- >')
await mkdir('portable', { recursive:true })
await writeFile('portable/Mimic-previa.html', `<!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:; media-src data:">
<title>Mimic · Prévia interativa</title>
<style>${css}</style></head>
<body><div id="app"></div><script>${code.replaceAll('</script', '<\\/script')}</script>
<!--${notice}--></body></html>`)
