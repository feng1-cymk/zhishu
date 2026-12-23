import { createServer } from 'node:http'
import {
  readFileSync,
  existsSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  statSync,
  createReadStream,
} from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runModel } from './service.mjs'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
if (existsSync('.env')) process.loadEnvFile('.env')
const port = Number(process.env.PORT || 4178)
const root = resolve('dist')
const active = !!(process.env.AI_API_KEY && process.env.AI_MODEL && process.env.AI_BASE_URL)
const limit = Math.min(1000, Math.max(0, Math.floor(Number(process.env.AI_DAILY_LIMIT) || 0)))
const apiBase = process.env.AI_BASE_URL || ''
const repo = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(process.env.PROJECT_REPO)
  ? process.env.PROJECT_REPO
  : ''
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pdf': 'application/pdf',
}
const day = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10)
function used() {
  if (!existsSync('.runtime/usage.json')) return 0
  const x = JSON.parse(readFileSync('.runtime/usage.json', 'utf8'))
  return x.date === day() ? x.used : 0
}
const left = () => (active ? Math.max(0, limit - used()) : 0)
function debit() {
  mkdirSync('.runtime', { recursive: true })
  writeFileSync('.runtime/usage.tmp', JSON.stringify({ date: day(), used: used() + 1 }))
  renameSync('.runtime/usage.tmp', '.runtime/usage.json')
}
createServer(async (req, res) => {
  const send = (code, x) => {
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(x))
  }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (path === '/api/status')
      return send(200, {
        active,
        remaining: left(),
        repo,
        provider: active ? new URL(apiBase).hostname : '',
      })
    if (path === '/api/advice' && req.method === 'POST') {
      if (
        !req.headers['content-type']?.startsWith('application/json') ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return send(403, { error: '请从工作台提交。' })
      if (!active || !left())
        return send(429, { error: '在线模型未配置或今日额度已用完，仍可使用本地分析。' })
      let body = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        body += part
        if (body.length > 48000) return send(413, { error: '题目或统计内容过长。' })
      }
      const data = JSON.parse(body)
      if (
        !['coach', 'question', 'solve', 'tag'].includes(data.task) ||
        typeof data.summary !== 'string' ||
        !data.summary.trim() ||
        data.summary.length > 32000
      )
        return send(400, { error: '输入内容无效。' })
      if (!left()) return send(429, { error: '今日额度已用完。' })
      debit()
      const answer = await runModel(data.task, data.summary)
      return send(200, { answer, remaining: left() })
    }
    if (!['GET', 'HEAD'].includes(req.method)) return send(405, { error: '请求不支持。' })
    const file = resolve(root, '.' + (path === '/' ? '/index.html' : path))
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile())
      return send(404, { error: '没有该文件，请先完成构建。' })
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    })
    if (req.method === 'HEAD') res.end()
    else createReadStream(file).pipe(res)
  } catch {
    send(502, { error: '模型或数据服务暂时不可用，请核对配置后重试。' })
  }
}).listen(port, '127.0.0.1', () => console.log('知数工作台  http://127.0.0.1:' + port))
