import JSZip from 'jszip'
import { splitPaper } from './core.js'
import { anchors } from './vision.js'
import { evidence, needsCrops, originalQuestion } from './proof.js'

export function download(body, name, type = 'application/json') {
  const url = URL.createObjectURL(body instanceof Blob ? body : new Blob([body], { type }))
  const el = document.createElement('a')
  el.href = url
  el.download = name.replace(/[\\/:*?"<>|]/g, '-')
  document.body.append(el)
  el.click()
  el.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function sizeCheck(f, max = 12) {
  if (!f || f.size > max * 1024 * 1024) throw new Error('请选择不超过 ' + max + ' MB 的文件。')
}
function wordText(node) {
  const children = [...node.children],
    child = (name) => wordText(children.find((n) => n.localName === name) || { children: [] })
  switch (node.localName) {
    case 't':
      return node.textContent
    case 'tab':
      return ' '
    case 'br':
      return '\n'
    case 'f':
      return '(' + child('num') + ')/(' + child('den') + ')'
    case 'rad':
      return (child('deg') || '') + '√(' + child('e') + ')'
    case 'sSup':
      return child('e') + '^(' + child('sup') + ')'
    case 'sSub':
      return child('e') + '_(' + child('sub') + ')'
    case 'd':
      return '(' + child('e') + ')'
    case 'del':
    case 'instrText':
      return ''
    default:
      return children.map(wordText).join('')
  }
}
async function word(file) {
  const zip = await JSZip.loadAsync(file)
  const doc = zip.file('word/document.xml')
  if (!doc) throw Error('找不到 Word 正文，请检查文件。')
  const xml = new DOMParser().parseFromString(await doc.async('string'), 'application/xml')
  if (xml.querySelector('parsererror')) throw Error('Word 正文解析失败。')
  const auto = xml.getElementsByTagNameNS('*', 'numPr').length
  const images = xml.getElementsByTagNameNS('*', 'drawing').length + zip.file(/^word\/media\/.+/).length
  const lines = [...xml.getElementsByTagNameNS('*', 'p')].filter((p) => p.prefix !== 'm').map(wordText)
  return {
    text: lines.join('\n'),
    warn: [
      images ? '检测到插图或嵌入对象，仅提取文本，请补全图示信息或删除相关题目。' : '',
      auto ? '自动编号可能未提取，请核对题号。' : '',
      '请核对公式、分式和上下标。',
    ]
      .filter(Boolean)
      .join(' '),
  }
}
async function openPDF(file) {
  const lib = await import('pdfjs-dist/build/pdf.mjs')
  const embedded = window.zhishuAssets
  if (embedded) {
    if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = embedded.worker
  } else
    lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const base = import.meta.env.DEV ? '/node_modules/pdfjs-dist/' : './'
  const resources = embedded
    ? {
        useWorkerFetch: false,
        BinaryDataFactory: class {
          async fetch({ kind, filename }) {
            const entry = embedded.fonts[kind + '/' + filename]
            if (!entry) throw new Error('未包含该字体')
            return Uint8Array.from(atob(entry), (x) => x.charCodeAt(0))
          }
        },
      }
    : { cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/' }
  return lib.getDocument({
    data: await file.arrayBuffer(),
    ...resources,
    isEvalSupported: false,
  }).promise
}
export async function renderPaperPage(file, number) {
  const doc = await openPDF(file)
  try {
    const page = await doc.getPage(number)
    return await renderPage(page)
  } finally {
    await doc.destroy()
  }
}
async function renderPage(page) {
  const unit = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: 1960 / Math.max(unit.width, unit.height) })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const ctx = canvas.getContext('2d', { alpha: false })
  await page.render({ canvasContext: ctx, viewport, background: 'white' }).promise
  const { items } = await page.getTextContent()
  const marks = anchors(items, unit)
  const clips = {}
  const height = canvas.height,
    width = canvas.width
  if (marks.length) {
    const bytes = ctx.getImageData(0, 0, width, height).data
    const ink = new Uint16Array(height)
    const rules = new Uint16Array(height)
    for (let y = 0; y < height; y++) {
      let run = 0
      for (let x = 0; x < width; x += 3) {
        if (bytes[(y * width + x) * 4] < 155) {
          ink[y]++
          run += 3
          if (run > rules[y]) rules[y] = run
        } else run = 0
      }
    }
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i],
        top = Math.max(0, Math.floor((m.y - 0.026) * height))
      let end = Math.min(height, Math.floor(((marks[i + 1]?.y ?? 1) - 0.026) * height))
      if (i === marks.length - 1 && top < height * 0.9) {
        const lastRow = Math.floor(height * 0.955)
        if (!ink.slice(lastRow - 10, lastRow + 10).some((v) => v > 2)) end = lastRow
      }
      while (end > top + 50 && ink[end - 1] < 2) end--
      end = Math.min(height, end + 9)
      const c = document.createElement('canvas')
      c.width = Math.round(width * 0.92)
      c.height = end - top
      c.getContext('2d').drawImage(
        canvas,
        Math.round(0.04 * width),
        top,
        c.width,
        c.height,
        0,
        0,
        c.width,
        c.height,
      )
      const src = c.toDataURL('image/jpeg', 0.9)
      if (src.length < 850000) {
        const section = items.filter((item) => {
          if (!item.str?.trim()) return false
          const y = (1 - item.transform[5] / unit.height) * height
          return y >= top && y < end
        })
        const longRule = rules.subarray(top, end).some((v) => v > width * 0.06)
        const words = section
          .map((i) => i.str)
          .join('')
          .replace(/[^\u4e00-\u9fff]/g, '')
        if (c.height / c.width < 8)
          clips[m.n] = { src, ratio: c.height / c.width, proof: evidence(section, m.n, longRule), words }
      }
    }
  }
  for (const quality of [0.94, 0.83, 0.7, 0.5]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality)
    if (jpeg.length < 1400000) return { jpeg, clips }
  }
  throw Error('这一页图像过大，请压缩后重试。')
}
async function pdf(file) {
  const doc = await openPDF(file)
  try {
    if (doc.numPages > 60) throw Error('一次最多处理 60 页，请拆分试卷。')
    let text = '',
      hasCrops = false,
      clipSize = 0
    const byPage = [],
      photos = {},
      previews = {},
      unreadable = []
    let extracted = 0
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n),
        content = await page.getTextContent()
      const start = text.length
      let y = null,
        lastX = 0
      for (const item of content.items) {
        if (item.str == null) continue
        const [, , , , x, h] = item.transform
        if (y != null && (Math.abs(y - h) > Math.max(6, item.height * 0.68) || x < lastX - 40))
          text += '\n'
        text += item.str.replace(/[\uf020-\uf07e]/g, (x) =>
          String.fromCharCode(x.charCodeAt(0) - 0xf000),
        )
        y = h
        lastX = x + item.width
        if (item.hasEOL) {
          text += '\n'
          y = null
        }
      }
      text += '\n'
      const block = text.slice(start)
      if (needsCrops(content.items, block)) {
        hasCrops = true
        const marks = anchors(content.items, page.getViewport({ scale: 1 }))
        if (!marks.length || clipSize > 4100000) {
          unreadable.push(n)
          continue
        }
        const rendered = await renderPage(page)
        if (n <= 6) previews[n] = rendered
        const parts = []
        for (const { n: id } of marks) {
          const clip = rendered.clips[id]
          if (!clip) continue
          clipSize += clip.src.length
          photos[n + '-' + id] = clip
          parts.push(originalQuestion(id, n, clip))
        }
        if (parts.length !== marks.length) unreadable.push(n)
        byPage.push(...parts)
        extracted += parts.length
      } else {
        byPage.push(...splitPaper(block).map((q) => ({ ...q, page: n })))
        if (!block.trim()) unreadable.push(n)
      }
      page.cleanup()
    }
    if (clipSize > 4100000) throw Error('原题图较多，请把 PDF 拆成较小的文件再导入，以便在本机保存。')
    const unparsed = unreadable.length
      ? '第 ' + unreadable.join('、') + ' 页未能完整分题，请用看图识题或手动补全。'
      : ''
    return {
      text,
      photos,
      previews,
      unparsed,
      extracted,
      qs: hasCrops ? byPage : splitPaper(text),
      pages: doc.numPages,
      warn: hasCrops
        ? extracted
          ? '已在本机按题号截取 ' +
            extracted +
            ' 道原题。公式按原图保留，考点为初步建议。请检查题图是否完整、是否含有答案。'
          : '未能按题号定位原图，已拦截错序文字。'
        : text.trim()
          ? '本地提取的文字可能丢失根号、分式和上下标，请对照原页检查。'
          : '扫描件没有可用的文字层，可在在线版用 AI 识题。',
    }
  } finally {
    await doc.destroy()
  }
}
export async function paperFile(file) {
  sizeCheck(file)
  const result = /\.docx$/i.test(file.name)
    ? await word(file)
    : /\.pdf$/i.test(file.name)
      ? await pdf(file)
      : /\.txt$/i.test(file.name)
        ? { text: await file.text(), warn: '' }
        : null
  if (!result) throw Error('支持 .docx、.pdf、.txt。旧版 .doc 请先另存为 .docx。')
  if (!result.text.trim() && !result.pages) throw Error('未发现文字，请粘贴带题号的文本。')
  if (result.text.length > 180000) throw Error('正文太长，请拆分后导入。')
  return { ...result, qs: result.qs ?? splitPaper(result.text) }
}
export function matrix(grid) {
  grid = grid.filter((row) => row.some((x) => x != null && String(x).trim() !== ''))
  const idx = grid
    .slice(0, 12)
    .findIndex((row) =>
      row.some((x) =>
        /^(学号|编号|考号|匿名编号|学生编号|学生ID|ID|student_?id)$/i.test(String(x).trim()),
      ),
    )
  if (idx < 0) throw Error('请包含「学号」或「匿名编号」列，使用稳定的匿名编号。')
  const header = grid[idx].map((x) => String(x ?? '').trim())
  const col = header.findIndex((x) =>
    /^(学号|编号|考号|匿名编号|学生编号|学生ID|ID|student_?id)$/i.test(x),
  )
  const cols = []
  header.forEach((name, k) => {
    if (k === col) return
    const m = name
      .replace(/\s/g, '')
      .match(
        /^(?:第|Q|题)?(\d{1,3})(?:题|小题)?(?:得分|分数)?(?:[（(\/](?:满分)?(\d+(?:\.\d+)?)分?[）)]?)?$/i,
      )
    if (m) cols.push({ k, n: String(+m[1]), max: m[2] ? +m[2] : null })
  })
  if (!cols.length) throw Error('没有找到逐题列。请使用「第1题」「第2题」或「Q1」等表头。')
  if (new Set(cols.map((q) => q.n)).size !== cols.length)
    throw Error('小分表中存在重复题号，请检查列名。')
  if (cols.length > 200 || grid.length > 1500)
    throw Error('请按班级拆分，每次最多 200 题、约 1,480 人。')
  const seen = new Set(),
    rows = []
  for (const [i, line] of grid.slice(idx + 1).entries()) {
    const id = String(line[col] ?? '').trim()
    if (/^(满分|分值|题分|各题满分)$/.test(id)) {
      cols.forEach((q) => (q.max = Number(line[q.k])))
      continue
    }
    if (/^(平均分?|最高分|最低分|合计|统计|标准差|得分率|总计)$/.test(id)) continue
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id))
      throw Error('数据行 ' + (i + 1) + ' 缺少匿名编号或包含姓名，请改用字母、数字、短横线或下划线。')
    if (seen.has(id)) throw Error('匿名编号 ' + id + ' 重复，无法匹配。')
    seen.add(id)
    const marks = cols.map((q) => {
      const v = String(line[q.k] ?? '').trim()
      if (['', '缺考', '缺交', '未交', '-', '—', 'NA'].includes(v)) return null
      if (!Number.isFinite(+v) || +v < 0) throw Error('编号 ' + id + ' 第 ' + q.n + ' 题不是有效分数。')
      return +v
    })
    rows.push({ id, marks })
  }
  if (!rows.length || !rows.some((r) => r.marks.some((x) => x != null)))
    throw Error('未找到有效的逐题得分。')
  return { cols, rows }
}
export async function scoresFile(file) {
  sizeCheck(file, 6)
  if (/\.xlsx$/i.test(file.name)) {
    const { default: read } = await import('read-excel-file')
    return matrix(await read(file))
  }
  if (!/\.(csv|tsv)$/i.test(file.name)) throw Error('支持 Excel .xlsx 或 UTF-8 CSV，请转换后重试。')
  const t = (await file.text()).replace(/^\ufeff/, '')
  return matrix(
    t
      .split(/\r?\n/)
      .map((l) => l.split(l.includes('\t') ? '\t' : ',').map((t) => t.replace(/^"|"$/g, ''))),
  )
}
export function matchScores(qs, input) {
  const missing = input.cols.filter((col) => !qs.some((q) => q.n === col.n))
  const full = [...qs, ...missing.map((col) => ({ text: '', n: col.n, topic: '未标注', max: 0 }))]
  return full.map((q) => {
    const k = input.cols.findIndex((c) => c.n === q.n)
    const mx = k >= 0 ? input.cols[k].max : null
    return { ...q, max: mx || Math.max(q.max || 0, ...input.rows.map((r) => r.marks[k] || 0), 1) }
  })
}
export function checkedRows(qs, input) {
  if (!input) return []
  const indices = qs.map((q) => input.cols.findIndex((c) => c.n === q.n))
  if (input.cols.some((c) => !qs.some((q) => q.n === c.n)))
    throw Error('成绩表有题号未匹配，请重新匹配后核对。')
  if (indices.includes(-1)) throw Error('有题目缺少相应得分列。请修正题号或移除不计分的题。')
  return input.rows.map((r) => ({
    id: r.id,
    marks: indices.map((k, j) => {
      const m = r.marks[k]
      if (m != null && m > qs[j].max)
        throw Error('编号 ' + r.id + ' 的第 ' + qs[j].n + ' 题超过满分，请修正满分值。')
      return m
    }),
  }))
}
export function csvFile(rows, name) {
  const data = rows
    .map((row) =>
      row
        .map((x) => {
          let s = String(x ?? '')
          if (/^\s*[=+@-]/.test(s)) s = "'" + s
          return '"' + s.replace(/"/g, '""') + '"'
        })
        .join(','),
    )
    .join('\r\n')
  download('\ufeff' + data, name + '.csv', 'text/csv;charset=utf-8')
}
