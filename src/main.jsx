import React, { useState, useMemo, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  ChartNoAxesColumn,
  ContactRound,
  GitCompareArrows,
  FileText,
  Database,
  BookOpen,
  ArrowRight,
  ChevronRight,
  Check,
  Plus,
  FileUp,
  Sparkles,
  UsersRound,
  UserRound,
  Layers,
  Download,
  Trash2,
  Pencil,
  LockKeyhole,
  Settings2,
  RefreshCw,
  Lightbulb,
  Menu,
  X,
  CheckCheck,
} from 'lucide-react'
import { Button, Modal, Card, Wave, FilePick, Tag, Note, Empty, Formula, Heading, Online } from './ui'
import { demo, blank } from './demo'
import { cloud, provider, maxInputBytes } from './ai'
import {
  history,
  validStore,
  report,
  mastery,
  weakList,
  action,
  fmt,
  pct,
  repeatMiss,
  uid,
} from './core'
import { download, sizeCheck } from './files'
import Import, { TopicsList } from './Import'
import { Analysis, Students, Compare } from './Analysis'
import Paper from './Paper'
import './style.css'

const nav = [
  ['home', '今日建议', LayoutDashboard],
  ['analysis', '学情分析', ChartNoAxesColumn],
  ['students', '学生档案', ContactRound],
  ['compare', '平行班对比', GitCompareArrows],
  ['paper', '个性化组卷', FileText],
]
const logo = (
  <svg viewBox="0 0 32 32" width="35" height="35" aria-hidden="true">
    <path d="M1 6L14 10V29L1 24ZM17 10L30 6V24L17 29Z" fill="#245cdb" />
    <path d="M6 2L16 6L26 2V5L16 9L6 5Z" fill="#81a6ff" />
    <path
      d="M5 17L10 14L16 20L25 11"
      stroke="white"
      fill="none"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="25" cy="11" r="1.7" fill="white" />
  </svg>
)
const pages = import.meta.env.MODE === 'pages'
const publishedRepo = 'https://github.com/feng1-cymk/zhishu'
const path = 'zhishu-v1-'
const fixedExamples = new Map(demo().classes.map((c) => [c.id, JSON.stringify(c.works)]))
const initialStatus = cloud
  ? { active: true, repo: publishedRepo, provider, remaining: null, maxInputBytes }
  : { active: false, repo: pages ? publishedRepo : '' }
function aiState(s) {
  if (s.active && s.remaining == null) return '在线 AI · ' + s.provider
  if (s.active) return '在线 AI · 今日余 ' + s.remaining + ' 次'
  return '本地分析 · 在线 AI 未配置'
}
function initial() {
  const result = { demo: demo(), private: blank(), drafts: {}, mode: 'demo', ids: {}, warning: '' }
  for (const key of ['private', 'demo', 'drafts', 'ids', 'mode']) {
    try {
      const raw = localStorage.getItem(path + key)
      if (!raw) continue
      const val = JSON.parse(raw)
      if (['demo', 'private'].includes(key) && !validStore(val)) throw Error()
      if (key === 'mode' && !['demo', 'private'].includes(val)) continue
      result[key] = val
    } catch {
      result.warning = '本机记录读取失败，请检查浏览器存储或恢复备份。'
    }
  }
  return result
}
function NumberSlide({ value }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current,
      start = performance.now(),
      from = Number(el.textContent)
    if (!Number.isFinite(from) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.textContent = value
      return
    }
    let request
    function tick(t) {
      const f = Math.max(0, Math.min((t - start) / 400, 1))
      el.textContent = Math.round(from + (value - from) * (1 - (1 - f) ** 2))
      if (f < 1) request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [value])
  return <strong ref={ref} />
}
function Home({ app }) {
  const { c, reports, stats } = app
  const [task, setTask] = useState(0)
  const r = reports.at(-1)
  if (!r)
    return (
      <Empty
        title="从一份作业开始"
        action={
          <div className="row">
            <Button icon={Plus} kind="primary" onClick={() => app.importWork()}>
              新增作业
            </Button>
            <Button onClick={() => app.analysis('overview')}>查看待处理</Button>
          </div>
        }
      >
        导入匿名 Excel 小分表，配合原卷核对知识点。积累多次记录后，可以按本班的实际表现选题。
      </Empty>
    )
  const weakest = r.topics.filter((x) => x.rate != null && x.topic !== '未标注')[0]
  const q =
    weakest?.items.slice().sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2))[0] ||
    r.qs.filter((x) => x.count).at(-1)
  if (!q)
    return (
      <Empty
        title="当前作业还没有有效小分"
        action={<Button onClick={() => app.importWork(r.w)}>补录分数</Button>}
      >
        请核对成绩表。
      </Empty>
    )
  const friend = { 取值范围与取等: '常规求最值', 带系数配凑: '定积求和' }[q.topic]
  const other =
    r.qs.find((x) => x.topic === friend && x.count) ||
    r.qs.filter((x) => x !== q && x.count).sort((a, b) => b.rate - a.rate)[0]
  const pair = [other, q].filter(Boolean)
  const list = repeatMiss(reports, q.topic)
  const done = list.length > 0 && list.every((x) => c.tasks.includes(x.id))
  const show = task === 1
  const priority =
    q.topic === '取值范围与取等'
      ? '补练等号成立的条件'
      : q.topic === '带系数配凑'
        ? '练习带系数配凑'
        : q.topic === '未标注'
          ? '校对原卷知识点'
          : (q.rate < 0.8 ? '补练' : '回顾') + q.topic
  const tip = stats.find((t) => t.topic === q.topic)
  const sample = cloud && app.demo && fixedExamples.get(c.id) === JSON.stringify(c.works) ? c.id : ''
  const ask = (
    <Online
      key={c.id + r.w.id}
      app={app}
      sample={sample}
      label={app.status.active ? 'AI 生成课堂追问' : '查看 AI 追问提示词'}
      summary={[
        '请给高中数学教师设计两句课堂追问，分别检验学生对关键条件和解题依据的理解。只根据下列数据提出假设，不要把假设当作已证实的错因。',
        ...pair.map(
          (x) =>
            '第 ' +
            x.n +
            ' 题　' +
            (x.text || '仅有题图，本次仅参考考点和得分数据') +
            '　满分人数 ' +
            x.correct +
            ' / ' +
            x.count +
            '，得分率 ' +
            pct(x.rate),
        ),
        tip
          ? '考点「' + q.topic + '」有 ' + tip.points.length + ' 次记录，加权得分率 ' + pct(tip.rate)
          : '',
      ].join('\n')}
    />
  )
  return (
    <div className="stack home">
      {cloud && (
        <div className="aiLaunch">
          <div>
            <b>AI 备课助手</b>
            <p>
              {sample
                ? '用本班模拟数据，现场生成两句追问和一道复测题。'
                : '核对原题和班级统计，确认后再发送给模型。'}
            </p>
          </div>
          {ask}
        </div>
      )}
      <div className="cols tasks">
        {[false, true].map((one, i) => (
          <button
            key={i}
            className={'task' + (task === i ? ' active' : '')}
            aria-pressed={task === i}
            onClick={() => setTask(i)}
          >
            <div className="row spread">
              <span className="row">
                {one ? <UserRound size={17} /> : <UsersRound size={18} />}
                {one ? '个别面批' : '全班补练'}
              </span>
              {task === i ? <ArrowRight size={18} /> : <ChevronRight size={18} />}
            </div>
            <h2>
              {one
                ? list.length
                  ? '复核 ' + list.length + ' 份连续失分的作业'
                  : '查看本次失分情况'
                : priority}
            </h2>
            <p>
              {one
                ? list.length
                  ? '这些同学连续两次在「' + q.topic + '」相关题得分不足一半。'
                  : '暂未发现连续两次低于一半的记录，结合本次作答核对。'
                : pair.map((x) => '第 ' + x.n + ' 题有 ' + x.correct + ' 人满分').join('，') + '。'}
            </p>
          </button>
        ))}
      </div>
      <Card className="evidence">
        <Heading
          title={
            <>
              <Layers size={19} />
              {show ? '面批候选名单' : '对照原题'}
            </>
          }
          sub={show ? '点击编号查看学生档案' : '满分人数 / 有效作答人数'}
        />
        {!show ? (
          <div className="stack proof">
            {pair.map((x, i) => (
              <button
                className="proofRow"
                key={i}
                onClick={() => app.analysis('questions', r.w.id, undefined, x.n)}
              >
                <div className="qtext">
                  <span>{x.n.padStart(2, '0')}</span>
                  <Formula value={x.text || x.topic} clip={x.clip} number={x.n} />
                  <span className="counter">
                    <NumberSlide value={x.correct} /> / {x.count}
                  </span>
                </div>
                <div className="meter">
                  <div
                    className={i ? 'violet' : ''}
                    style={{ width: (x.correct / x.count) * 100 + '%' }}
                  />
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="row chips">
            {(list.length ? list : q.miss).map((x) => (
              <button onClick={() => app.person(x.id)} key={x.id}>
                学号 {x.id}
                {x.now != null ? ' · ' + pct(x.before) + ' → ' + pct(x.now) : ''}
              </button>
            ))}
            {!q.miss.length && !list.length && '本题暂无失分记录'}
          </div>
        )}
        <div className="pulse" key={c.id + '-' + task}>
          <Note title="教学建议 · 待确认">
            {show
              ? '面批时先让学生复述第一步，再对照原作答区分概念、运算和表达问题。仅凭得分不能确定错因。'
              : action(q.topic)}
            <p className="small">
              {tip ? '历史 ' + tip.points.length + ' 次 · 加权得分率 ' + pct(tip.rate) : '考点待核对'}
              　·　本地分析
            </p>
          </Note>
        </div>
        <div className="row spread foot">
          <Button
            kind="text"
            onClick={() => app.analysis(show ? 'rank' : 'questions', r.w.id, undefined, q.n)}
          >
            {show ? '查看排名' : '查看逐题分析'}
            <ChevronRight size={16} />
          </Button>
          {show ? (
            <Button
              kind="primary"
              icon={done ? Check : Plus}
              disabled={!list.length && !q.miss.length}
              onClick={() => {
                if (done) {
                  app.person(list[0].id)
                  return
                }
                const ids = (list.length ? list : q.miss).map((x) => x.id)
                app.editClass((c) => ({ ...c, tasks: [...new Set([...c.tasks, ...ids])] }))
                app.notify('已加入面批清单')
                app.person(ids[0])
              }}
            >
              {done ? '查看面批清单' : '加入面批清单'}
            </Button>
          ) : (
            <Button
              kind="primary"
              icon={Plus}
              onClick={() => (weakest ? app.openPaper(q.topic) : app.importWork(r.w))}
            >
              {weakest ? '加入班级组卷' : '补充考点'}
            </Button>
          )}
        </div>
      </Card>
      <div className="row spread quick">
        {cloud ? (
          <button className="btn text" onClick={() => app.manage()}>
            {aiState(app.status)}
          </button>
        ) : (
          ask
        )}
        <div className="row">
          <Button icon={FileUp} onClick={() => app.importWork()}>
            导入作业
          </Button>
          <Button icon={ArrowRight} kind="text" onClick={() => app.analysis('report', r.w.id)}>
            完整分析报告
          </Button>
        </div>
      </div>
    </div>
  )
}
function About({ app, close }) {
  return (
    <Modal title="我的设计思路" close={close} wide>
      <h2>同一张练习卷，两个班为什么要做不同的题？</h2>
      <p>
        我从一道数学题的取等条件出发，把判断拆成三步。先核对原题和班级表现，再用历史记录判断是否需要复练，最后把统一练习改成可直接发下去的作业。
      </p>
      <div className="cols">
        <div className="well">
          <h3>高一（3）班</h3>
          <p>常规最值题有 42 人满分，加上取值范围后只有 19 人满分。把两道题并排，检查等号能否成立。</p>
        </div>
        <div className="well">
          <h3>高一（4）班</h3>
          <p>
            43 人能完成定积求和，带系数后只有 18 人满分。保留一个简单例题，再练习把带系数的项看成整体。
          </p>
        </div>
      </div>
      <Note title="我怎样核验 AI 给出的解答">
        <p>以 3 班为例，我会让 AI 拟两句追问，再选用能让学生说出依据的问法。</p>
        <p>① 要让 x + 4/x 取到 4，x 应该是多少？这个值在两题中都允许吗？</p>
        <p>② 试算 x = 4 得到 5，怎样证明所有允许的 x 都不会给出更小的值？</p>当 x ≥ 4 时，x + 4/x ≥ 4
        依然成立，但等号要求 x = 2。用 (x − 1)(x − 4)/x ≥ 0 核验可知最小值为 5，在 x = 4 时取到。
      </Note>
      <h3>计算、AI 和教师各自做什么</h3>
      <p>
        浏览器计算得分、排名和历史权重，按教师确认的考点先找原卷题。在线模型可辅助标注、拟写追问和解答。新增题只针对原卷没有覆盖的考点，教师核对后才能加入。
      </p>
      <p>
        代码与界面由我借助 AI 工具共同开发。模拟班级只用于展示设计与验证流程，没有用于证明真实教学效果。
      </p>
      <div className="row spread">
        <Tag>{aiState(app.status)}</Tag>
        {app.status.repo ? (
          <a target="_blank" rel="noreferrer" href={app.status.repo}>
            GitHub 源码 ↗
          </a>
        ) : (
          <span className="muted small">GitHub 源码 · 尚未发布</span>
        )}
      </div>
    </Modal>
  )
}
function Manage({ app, close }) {
  const { c, db } = app
  const [name, setName] = useState(''),
    [error, setError] = useState('')
  function cls(rename) {
    const next = name.trim()
    if (!next || db.classes.some((x) => x.name === next)) {
      setError('请输入未使用的班级名称。')
      return
    }
    if (rename) app.editClass((c) => ({ ...c, name: next }))
    else {
      const id = uid()
      app.update((x) => ({ ...x, classes: [...x.classes, { id, name: next, tasks: [], works: [] }] }))
      app.switchClass(id)
    }
    close()
  }
  async function restore(f) {
    try {
      sizeCheck(f, 6)
      const val = JSON.parse(await f.text())
      if (!validStore(val)) throw Error('备份结构无效。')
      if (confirm('将覆盖当前区域的班级及原卷记录并清除相关草稿，继续吗？')) {
        app.replace(val)
        close()
      }
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Modal title="班级与数据" close={close}>
      <div className="row">
        {['demo', 'private'].map((k) => (
          <Button
            key={k}
            kind={app.mode === k ? 'primary' : ''}
            onClick={() => {
              app.changeMode(k)
              close()
            }}
          >
            {k === 'demo' ? '模拟演示' : '我的班级'}
          </Button>
        ))}
      </div>
      <p className="small muted">
        模拟数据与个人记录分开。记录只存在当前浏览器、当前网址，清除浏览数据会丢失。备份包含所有班级、面批清单及原卷，不含临时组卷草稿。
      </p>
      <div className="row">
        <input
          placeholder="填写班级名称"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
        />
        <Button icon={Plus} onClick={() => cls(false)}>
          新增
        </Button>
        <Button icon={Pencil} onClick={() => cls(true)}>
          重命名当前班
        </Button>
      </div>
      <div className="well stack compact">
        <b>
          {c.name} · {c.works.length} 次作业
        </b>
        {c.works.map((w) => (
          <div key={w.id} className="row spread">
            <span>{w.name}</span>
            <div className="row">
              <Button kind="text" onClick={() => app.importWork(w)}>
                修改
              </Button>
              <Button
                kind="icon"
                aria-label="移除记录"
                icon={Trash2}
                onClick={() => {
                  if (confirm('确定删除本次作业和成绩？')) {
                    app.editClass((c) => ({ ...c, works: c.works.filter((x) => x.id !== w.id) }))
                    app.resetDrafts()
                  }
                }}
              />
            </div>
          </div>
        ))}
        {db.classes.length > 1 && (
          <Button
            kind="text danger"
            onClick={() => {
              if (confirm('确定移除当前班及其记录？')) {
                app.update((x) => ({ ...x, classes: x.classes.filter((y) => y.id !== c.id) }))
                app.switchClass(db.classes.find((x) => x.id !== c.id).id)
                close()
              }
            }}
          >
            移除当前班级
          </Button>
        )}
      </div>
      <div className="row">
        <Button
          icon={Download}
          onClick={() =>
            download(JSON.stringify(db), '知数-' + (app.demo ? '模拟' : '个人') + '-备份.json')
          }
        >
          备份到本机
        </Button>
        <FilePick label="恢复备份" accept=".json" load={restore} />
        {app.demo && (
          <Button
            icon={RefreshCw}
            onClick={() => {
              if (confirm('重置模拟区？个人记录不受影响。')) {
                app.replace(demo())
                close()
              }
            }}
          >
            重置演示
          </Button>
        )}
      </div>
      <p className="small muted">
        {aiState(app.status)}
        。仅内置模拟题支持一键生成。看图识题、按图解题会在确认后发送所选页面或题图。其他任务发送前可核对文字。原始文件与逐人小分保留在本机。
        {cloud &&
          '服务由 Cloudflare Workers AI 提供。全站每日最多 80 次，同一网络每日最多 24 次，每分钟 8 次。北京时间早上 8 点重置。'}
      </p>
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
function App() {
  const [store, setStore] = useState(initial),
    { mode, drafts } = store,
    db = store[mode]
  const [current, setCurrent] = useState('home'),
    [tab, setTab] = useState('overview'),
    [work, setWork] = useState(''),
    [focus, setFocus] = useState(''),
    [student, setStudent] = useState(''),
    [question, setQuestion] = useState(''),
    [seed, setSeed] = useState(null)
  const [modal, setModal] = useState(null),
    [status, setStatus] = useState(initialStatus),
    [toast, setToast] = useState(''),
    [warning, warn] = useState(store.warning)
  const c = db.classes.find((x) => x.id === store.ids[mode]) || db.classes[0]
  const reports = useMemo(() => history(c).map(report), [c.works])
  const stats = useMemo(() => mastery(reports), [reports])
  const r = reports.find((x) => x.w.id === work) || reports.at(-1)
  const timer = useRef(),
    main = useRef()
  function notify(x) {
    setToast(x)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 3100)
  }
  function refresh() {
    if (window.zhishuAssets) return
    fetch(cloud + '/api/status', {
      signal: AbortSignal.timeout(8000),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
      .then((x) => {
        if (!x.ok) throw Error()
        return x.json()
      })
      .then((data) => setStatus(cloud ? { ...initialStatus, remaining: data.remaining } : data))
      .catch(() => setStatus(initialStatus))
  }
  useEffect(refresh, [])
  useEffect(() => {
    try {
      for (const key of ['private', 'demo', 'drafts', 'ids', 'mode'])
        if (!store.warning) localStorage.setItem(path + key, JSON.stringify(store[key]))
    } catch {
      warn('浏览器存储空间不足，当前更改只在本页有效，请立即备份。')
    }
  }, [store])
  function update(fn) {
    setStore((s) => ({ ...s, [mode]: fn(s[mode]) }))
  }
  function editClass(fn) {
    update((x) => ({ ...x, classes: x.classes.map((y) => (y.id === c.id ? fn(y) : y)) }))
  }
  function saveDraft(key, val) {
    setStore((s) => ({ ...s, drafts: { ...s.drafts, [key]: val } }))
  }
  function resetDrafts(all = true) {
    setStore((s) => ({
      ...s,
      drafts: Object.fromEntries(
        Object.entries(s.drafts).filter(([k]) =>
          all ? !k.endsWith('|' + mode) : k !== c.id + '|' + mode,
        ),
      ),
    }))
  }
  function switchClass(id) {
    setStore((s) => ({ ...s, ids: { ...s.ids, [mode]: id } }))
    setFocus('')
    setWork('')
    setStudent('')
    setQuestion('')
    setSeed(null)
    if (main.current) {
      const box = main.current.querySelector('.pulse')
      if (box && !matchMedia('(prefers-reduced-motion:reduce)').matches)
        box.animate(
          [
            { opacity: 0.5, transform: 'translateY(3px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 400 },
        )
    }
  }
  function goto(page) {
    setSeed(null)
    setCurrent(page)
    setModal(null)
    if (page === 'analysis') {
      setTab('overview')
      setWork('')
    }
    window.scrollTo(0, 0)
  }
  function changeMode(v) {
    setStore((x) => ({ ...x, mode: v }))
    setWork('')
    setStudent('')
    goto('home')
  }
  function replace(val) {
    update(() => val)
    resetDrafts()
    switchClass(val.classes[0].id)
    goto('home')
  }
  function analysis(view, id, topic, n) {
    goto('analysis')
    setTab(view)
    setWork(id || '')
    setFocus(topic || '')
    setQuestion(n || '')
  }
  function person(id) {
    goto('students')
    setStudent(id)
  }
  function openPaper(topic, id) {
    if (id) switchClass(id)
    goto('paper')
    if (topic && topic !== '未标注') setSeed({ id: id || c.id, topic })
  }
  function toggleTask(id) {
    editClass((c) => ({
      ...c,
      tasks: c.tasks.includes(id) ? c.tasks.filter((x) => x !== id) : [...c.tasks, id],
    }))
  }
  const app = {
    db,
    c,
    reports,
    stats,
    demo: mode === 'demo',
    mode,
    tab,
    r,
    focus,
    setFocus,
    student,
    setStudent,
    question,
    seed,
    drafts,
    status,
    refresh,
    update,
    editClass,
    saveDraft,
    resetDrafts,
    switchClass,
    replace,
    changeMode,
    analysis,
    person,
    openPaper,
    toggleTask,
    notify,
    manage: () => setModal({ type: 'data' }),
    importWork: (w) => setModal({ type: 'import', work: w }),
    importBank: (w) => setModal({ type: 'import', bank: true, work: w }),
  }
  const latest = reports.at(-1),
    label = nav.find((n) => n[0] === current)[1]
  const heading = current === 'home' ? latest?.w.unit || latest?.w.name || '开启学情分析' : label
  const sub =
    current === 'home' && latest
      ? latest.students.length + ' 份作业  ·  已匹配 ' + latest.qs.length + ' 道题'
      : c.name + '   ·   ' + reports.length + ' 次作业   ·   ' + (app.demo ? '模拟数据' : '仅本机保存')
  const View = { home: Home, students: Students, analysis: Analysis, compare: Compare, paper: Paper }[
    current
  ]
  return (
    <div className="shell">
      <aside className="side">
        <button className="brand" onClick={() => goto('home')}>
          {logo}知数
        </button>
        <nav>
          {nav.map(([p, name, I]) => (
            <button key={p} className={current === p ? 'active' : ''} onClick={() => goto(p)}>
              <I size={18} />
              {name}
            </button>
          ))}
        </nav>
        <div className="sideEnd">
          <button onClick={() => setModal({ type: 'about' })}>
            <Sparkles size={17} />
            我的设计思路
          </button>
          <button onClick={app.manage}>
            <Database size={17} />
            班级与数据
          </button>
          <select aria-label="切换班级" value={c.id} onChange={(e) => switchClass(e.target.value)}>
            {db.classes.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button className="mode" onClick={app.manage}>
            <i />
            {app.demo ? '模拟数据' : '本机记录'}
          </button>
        </div>
      </aside>
      <main ref={main}>
        <header className="hero">
          <div>
            <div className="crumb">
              {current === 'home' ? label : '高一数学'}　/　
              {current === 'home' ? '作业 ' + String(reports.length).padStart(2, '0') : label}
              <span className="mobileOnly">{app.demo ? ' · 模拟数据' : ' · 本机'}</span>
            </div>
            <h1>{heading}</h1>
            <p>{sub}</p>
          </div>
          <Wave />
        </header>
        {warning && <p role="alert">{warning}</p>}
        <View
          key={
            current === 'home'
              ? 'today'
              : c.id + mode + (current === 'paper' ? db.paper?.version || '' : '')
          }
          app={app}
        />
        <footer>
          <span>知数　/　高中数学教师工作台</span>
          <button onClick={() => setModal({ type: 'about' })}>我的设计思路</button>
          <button onClick={app.manage}>{cloud ? 'Gemma 4 · 查看试用额度' : aiState(status)}</button>
        </footer>
      </main>
      <TopicsList app={app} />
      {modal?.type === 'data' && <Manage app={app} close={() => setModal(null)} />}
      {modal?.type === 'about' && <About app={app} close={() => setModal(null)} />}
      {modal?.type === 'import' && (
        <Import
          config={modal}
          app={{
            ...app,
            update: (fn) => {
              update(fn)
              resetDrafts()
            },
            editClass: (fn) => {
              editClass(fn)
              resetDrafts(false)
            },
          }}
          close={() => setModal(null)}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
