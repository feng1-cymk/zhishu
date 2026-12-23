import { readFileSync, readdirSync, existsSync } from 'node:fs'
const read = (path) => readFileSync(path, 'utf8').trim()
const lock = JSON.parse(read('package-lock.json'))
const entries = []
for (const [dir, pkg] of Object.entries(lock.packages)) {
  if (!dir || pkg.dev || pkg.optional || !existsSync(dir)) continue
  const names = readdirSync(dir).filter((file) => /^(?:license|notice|copyright|copying)/i.test(file))
  const texts = names.map((file) => read(dir + '/' + file))
  const name = dir.split('node_modules/').at(-1)
  if (name === 'isarray')
    texts.push(
      read(dir + '/README.md')
        .split('## License')
        .at(-1),
    )
  entries.push([name + ' ' + pkg.version + ' (' + pkg.license + ')', ...texts].join('\n\n'))
}
for (const dir of ['cmaps', 'standard_fonts']) {
  for (const file of readdirSync('node_modules/pdfjs-dist/' + dir).filter((f) =>
    f.startsWith('LICENSE'),
  )) {
    const path = 'pdfjs-dist/' + dir + '/' + file
    entries.push(path + '\n\n' + read('node_modules/' + path))
  }
}
export const notices = entries.join('\n\n' + '-'.repeat(70) + '\n\n') + '\n'
