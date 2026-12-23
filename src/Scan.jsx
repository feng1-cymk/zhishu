import React, { useState, useRef, useEffect } from 'react'
import { Button } from './ui'
import { renderPaperPage } from './files'
import { generate, provider } from './ai'
import { parseScan, pickPages, combinePages, scanGuide } from './vision'
import { ScanLine, Check } from 'lucide-react'

export default function Scan({ source, app, accept, lock, busy }) {
  const { file, pages } = source
  const [range, setRange] = useState(pages === 1 ? '1' : '1-' + Math.min(6, pages))
  const [previews, setPreviews] = useState({})
  const [found, setFound] = useState({})
  const [feedback, report] = useState('')
  const [failure, fail] = useState('')
  const controller = useRef()
  const originals = useRef({})
  const [ready, prepare] = useState(false)
  const [approved, approve] = useState(false)
  const [sub, setSub] = useState('')
  useEffect(
    () => () => {
      controller.current?.abort()
    },
    [],
  )
  let chosen = [],
    rangeError = ''
  try {
    chosen = pickPages(range, pages)
  } catch (e) {
    rangeError = e.message
  }
  useEffect(() => {
    let stale = false
    prepare(false)
    approve(false)
    fail('')
    report('')
    setSub('')
    async function display() {
      try {
        const ps = pickPages(range, pages),
          result = {}
        for (const n of ps) {
          if (stale) return
          result[n] = source.previews?.[n] || (await renderPaperPage(file, n))
        }
        if (!stale) {
          setPreviews(result)
          prepare(true)
        }
      } catch (e) {
        if (!stale) fail(e.message)
      }
    }
    const t = setTimeout(display, 220)
    return () => {
      clearTimeout(t)
      stale = true
    }
  }, [range, file])
  const clips = ready && chosen.length === 1 ? previews[chosen[0]]?.clips : {}
  const pending = chosen.filter((p) => !(p in found))
  async function run(numbers) {
    if (!numbers.length || busy || !approved || !ready) return
    lock(true)
    fail('')
    report('')
    const job = new AbortController()
    controller.current = job
    const updated = { ...found }
    let timer,
      completed = 0
    try {
      for (const p of numbers) {
        if (job.signal.aborted) break
        const { jpeg, clips } = previews[p]
        const clip = clips[sub]
        report(
          'AI 正在识别第 ' +
            p +
            ' 页' +
            (clip ? '第 ' + sub + ' 题' : '') +
            ' · ' +
            (completed + 1) +
            ' / ' +
            numbers.length,
        )
        timer = setTimeout(() => job.abort('timeout'), 85000)
        const guidance = clip ? '请放大阅读这道题并转录，编号为 ' + sub + '。' : ''
        const { answer } = await generate('scan', scanGuide + guidance, job.signal, clip?.src || jpeg)
        clearTimeout(timer)
        const items = parseScan(answer, p)
        if (!items.length) throw Error('第 ' + p + ' 页未读到题目，请检查所选页面。')
        if (clip) {
          if (items.length !== 1 || items[0].n !== sub) throw Error('题号与截图不符，请检查裁切范围。')
          updated[p] = [...(updated[p] || []).filter((x) => x.n !== sub), items[0]].sort(
            (a, b) => +a.n - +b.n,
          )
        } else updated[p] = items
        originals.current[p] = clips
        setFound({ ...updated })
        completed++
      }
      apply(updated)
    } catch (e) {
      report('')
      fail(
        job.signal.aborted
          ? job.signal.reason === 'timeout'
            ? '本页生成超时，已保留之前的结果。'
            : '已停止，已完成的页面仍可使用。'
          : e instanceof TypeError
            ? '模型连接失败，请稍后再试。'
            : e.message,
      )
    } finally {
      clearTimeout(timer)
      controller.current = null
      lock(false)
      app.refresh()
    }
  }
  const rows = Object.values(found).flat()
  const missing = Object.keys(found).flatMap((p) =>
    Object.keys(originals.current[p] || {}).filter((n) => !found[p].some((q) => q.n === n)),
  )
  function apply(records) {
    try {
      const data = combinePages(records)
      if (!data.length) throw Error('没有可用的试题。')
      const images = {}
      for (const q of data) {
        const clip = originals.current[q.page]?.[q.n]
        if (clip && !q.continued) images[q.page + '-' + q.n] = clip
      }
      accept(data, images)
      report('已自动填入校对区。请核对转录内容，原图题仍按原图出卷。')
    } catch (e) {
      fail(e.message)
    }
  }
  return (
    <section className="scanBox stack compact">
      <div className="row spread">
        <h3>AI 看图识题 · 共 {pages} 页</h3>
        <label className="scanPages">
          识别页码
          <input
            value={range}
            disabled={busy}
            onChange={(e) => setRange(e.target.value)}
            placeholder="1-3,5"
          />
        </label>
      </div>
      <p className="small">
        每次最多选 6 页，每页计 1 次。点缩略图可放大核对。仅把选中的图像发给 {provider}
        ，整页包含页眉和手写批注。
      </p>
      {ready && !rangeError ? (
        <>
          <div className="scanThumbs">
            {chosen.map((n) => (
              <a
                href={previews[n].jpeg}
                key={n}
                onClick={(e) => {
                  e.preventDefault()
                  e.currentTarget.classList.toggle('zoomed')
                }}
              >
                <img src={previews[n].jpeg} alt={'原卷第 ' + n + ' 页'} />第 {n} 页{' '}
                {found[n] ? ' · 已识别 ' + found[n].length + ' 题' : ''}
              </a>
            ))}
          </div>
          {Object.keys(clips || {}).length > 0 && (
            <label>
              识别范围
              <select
                value={sub}
                disabled={busy}
                onChange={(e) => {
                  setSub(e.target.value)
                  approve(false)
                }}
              >
                <option value="">整页</option>
                {Object.keys(clips).map((n) => (
                  <option key={n} value={n}>
                    仅第 {n} 题 · 放大重读
                  </option>
                ))}
              </select>
            </label>
          )}
          {sub && clips?.[sub] && (
            <img className="sourceClip" src={clips[sub].src} alt="本次只发送此区域" />
          )}
          <label className="inline">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => approve(e.target.checked)}
              disabled={busy}
            />
            已确认所选图像没有个人信息，同意发送给模型识题
          </label>
          <div className="row">
            <Button
              icon={ScanLine}
              kind="primary"
              disabled={!approved || busy || app.status.remaining === 0}
              onClick={() => run(sub || !pending.length ? chosen : pending)}
            >
              {sub
                ? 'AI 重新识别本题'
                : pending.length
                  ? 'AI 识别 ' + pending.length + ' 页并标注考点'
                  : '重新识别所选页'}
            </Button>
            {busy && controller.current && (
              <Button onClick={() => controller.current.abort()}>停止</Button>
            )}
          </div>
        </>
      ) : (
        !failure && !rangeError && <p className="small">正在本机准备原图…</p>
      )}
      {app.status.remaining === 0 && (
        <p className="warmText">今天的在线额度已用完，可继续核对本地文字。</p>
      )}
      {feedback && (
        <p className="small" role="status">
          {feedback}
        </p>
      )}
      {(rangeError || failure) && <p role="alert">{rangeError || failure}</p>}
      {rows.length > 0 && (
        <div className="stack compact">
          <details>
            <summary>查看识别结果 · 共 {rows.length} 段</summary>
            {rows.map((q, i) => (
              <p key={i} className="small">
                第 {q.page} 页 · {q.n}　{q.text}
              </p>
            ))}
          </details>
          {missing.length > 0 && (
            <p className="warmText">对照文字层，可能漏了第 {missing.join('、')} 题。请核对。</p>
          )}
          <Button
            disabled={busy}
            icon={Check}
            onClick={() => {
              if (confirm('将覆盖相同题号的手动修改，继续吗？')) apply(found)
            }}
          >
            重新填入识别结果（{rows.length} 段）
          </Button>
        </div>
      )}
    </section>
  )
}
