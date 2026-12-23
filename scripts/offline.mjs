import { build } from 'vite'
import { notices } from './notices.mjs'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
const out = await build({
  configFile: false,
  base: './',
  build: {
    write: false,
    assetsInlineLimit: 1,
    chunkSizeWarningLimit: 2400,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const items = out.output
const js = items.find((x) => x.type === 'chunk' && x.isEntry).code
const css = items.find((x) => x.fileName.endsWith('.css')).source
const encode = (f) => readFileSync(f).toString('base64')
const pdf = 'node_modules/pdfjs-dist/'
const assets = { samples: {}, fonts: {} }
for (const [kind, dir] of [
  ['cMapUrl', 'cmaps'],
  ['standardFontDataUrl', 'standard_fonts'],
]) {
  for (const f of readdirSync(pdf + dir))
    if (!f.includes('LICENSE')) assets.fonts[kind + '/' + f] = encode(pdf + dir + '/' + f)
}
for (const f of readdirSync('public/samples')) assets.samples[f] = encode('public/samples/' + f)
const index = readFileSync('index.html', 'utf8')
const init = `window.zhishuAssets=${JSON.stringify(assets)};
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
window.zhishuAssets.worker=URL.createObjectURL(new Blob([decode('${encode(pdf + 'build/pdf.worker.min.mjs')}')],{type:'text/javascript'}));
document.addEventListener('click',function(e){
 const link=e.target.closest('a[download]');if(!link)return;
 const name=link.getAttribute('href')?.split('/').pop();
 if(!Object.hasOwn(window.zhishuAssets.samples,name))return;
 e.preventDefault();
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([decode(window.zhishuAssets.samples[name])]));
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
});`
const html = index
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="third-party-notices">' +
      notices.replace(/<\/script/gi, '<\\/script') +
      '</script></body>',
  )
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '<script type="module" src="/src/main.jsx"></script>',
    () =>
      '<script>' +
      init +
      '</script><script type="module">' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  )
writeFileSync('知数-离线工作台.html', html)
console.log('Offline HTML', Math.round(Buffer.byteLength(html) / 1024), 'KiB')
