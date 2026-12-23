import React, { useState, useEffect, useRef } from 'react'
import { Button, Modal } from './ui'
import { generate, provider, payloadBytes, maxInputBytes } from './ai'
import { solveText } from './vision'
import { readSuggestion } from './prompts'
import { Sparkles } from 'lucide-react'

export function Grade({ value, change, disabled }) {
  return (
    <label>
      解析适用年级
      <select disabled={disabled} value={value} onChange={(e) => change(e.target.value)}>
        <option>高一</option>
        <option>高二</option>
        <option>高三</option>
      </select>
    </label>
  )
}
export default function Solutions({ app, questions, save }) {
  const [open, show] = useState(false)
  const [grade, change] = useState('高一')
  const [selected, select] = useState([])
  const [answers, set] = useState({})
  const [busy, working] = useState(false)
  const [progress, info] = useState('')
  const [error, fail] = useState('')
  const controller = useRef()
  useEffect(() => () => controller.current?.abort(), [])
  function close() {
    controller.current?.abort()
    controller.current = null
    show(false)
    working(false)
  }
  function start() {
    set({})
    fail('')
    info('')
    select(questions.flatMap((q, i) => (!q.answer ? [i] : [])).slice(0, 5))
    show(true)
  }
  const pending = selected.filter((i) => !answers[i])
  const accepted = Object.keys(answers).filter((i) => selected.includes(+i))
  async function run() {
    if (busy || !pending.length) return
    working(true)
    fail('')
    const job = new AbortController()
    controller.current = job
    let timer
    try {
      for (const i of pending) {
        const material = solveText(questions[i], grade)
        if (payloadBytes(material) > maxInputBytes)
          throw Error('第 ' + (i + 1) + ' 题太长，请简化题干后再生成。')
        info('正在生成第 ' + (i + 1) + ' 题解析…')
        timer = setTimeout(() => job.abort('timeout'), 75000)
        const res = await generate('solve', material, job.signal, questions[i].clip?.src)
        clearTimeout(timer)
        if (job.signal.aborted) break
        const { answer, hint } = readSuggestion(res.answer)
        if (!answer?.trim() || !hint?.trim()) throw Error('解析不完整，请重试。')
        set((prev) => ({ ...prev, [i]: { answer, hint } }))
      }
      info('请逐题检查推导，取消勾选可舍弃对应解析。')
    } catch (e) {
      info('')
      fail(
        job.signal.aborted
          ? '已停止。可先采用已完成的题目。'
          : e instanceof TypeError
            ? '网络连接失败，已保留完成的题目。'
            : e.message,
      )
    } finally {
      clearTimeout(timer)
      working(false)
      controller.current = null
      app.refresh()
    }
  }
  return (
    <>
      <Button icon={Sparkles} kind="tint" onClick={start}>
        AI 批量生成分步解析
      </Button>
      {open && (
        <Modal title="分步解析与卷末提示" close={close} wide>
          <Grade
            value={grade}
            change={(v) => {
              change(v)
              set({})
              info('')
            }}
            disabled={busy}
          />
          <p className="small">
            每题计 1 次，每批最多 6 题。确认后会把年级与勾选题目的
            {pending.some((i) => questions[i].clip) ? '原图或题干文字' : '题干文字'}发送给 {provider}
            ，不含成绩。请检查所选内容无个人信息。采用后将替换对应解析。
          </p>
          <div className="row">
            <Button
              disabled={busy}
              onClick={() => select(questions.flatMap((q, i) => (!q.aiSolved ? [i] : [])).slice(0, 6))}
            >
              选取前 6 道未生成题
            </Button>
            <Button disabled={busy} onClick={() => select([])}>
              取消全选
            </Button>
          </div>
          {questions.map((q, i) => (
            <div key={i} className="solutionReview">
              <label className="inline">
                <input
                  type="checkbox"
                  disabled={busy || (!selected.includes(i) && selected.length >= 6)}
                  checked={selected.includes(i)}
                  onChange={(e) =>
                    select(e.target.checked ? [...selected, i] : selected.filter((n) => n !== i))
                  }
                />
                第 {i + 1} 题 · {q.answer ? '已有解析' : '待生成'}
              </label>
              {q.clip ? (
                <>
                  <p className="small">将直接读取这道题的原图</p>
                  <img src={q.clip.src} className="sourceClip" alt="原题截图" />
                </>
              ) : (
                <p>{q.text}</p>
              )}
              {answers[i] && (
                <div className="well">
                  <b>AI 初稿 · {grade} · 待核</b>
                  <p>提示　{answers[i].hint}</p>
                  <p>{answers[i].answer}</p>
                </div>
              )}
            </div>
          ))}
          <div className="modal-actions">
            {progress && <p role="status">{progress}</p>}
            {error && <p role="alert">{error}</p>}
            {busy ? (
              <Button onClick={() => controller.current?.abort()}>停止生成</Button>
            ) : (
              <>
                <Button kind="primary" disabled={!pending.length} onClick={run}>
                  确认发送并生成（{pending.length} 题）
                </Button>
                <Button
                  disabled={!accepted.length}
                  onClick={() => {
                    save(
                      questions.map((q, i) =>
                        accepted.includes(String(i)) ? { ...q, ...answers[i], aiSolved: true } : q,
                      ),
                    )
                    close()
                  }}
                >
                  采用已勾选的解析（{accepted.length} 题）
                </Button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
