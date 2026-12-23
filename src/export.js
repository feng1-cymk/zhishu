import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  HeadingLevel,
  Footer,
  PageNumber,
  AlignmentType,
} from 'docx'
import { download } from './files.js'
function line(text = '', size = 23, bold = false, color = '172841', spacing = 130) {
  return new Paragraph({
    spacing: { after: spacing, line: 365 },
    keepNext: bold,
    children: String(text)
      .split('\n')
      .map(
        (s, i) =>
          new TextRun({
            text: s,
            size,
            bold,
            color,
            font: { eastAsia: '微软雅黑', ascii: 'Cambria', hAnsi: 'Cambria' },
            break: i ? 1 : 0,
          }),
      ),
  })
}
function heading(t) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 210, after: 150 },
    keepNext: true,
    children: [new TextRun({ text: t, bold: true, size: 26, color: '255DDB', font: '微软雅黑' })],
  })
}
export async function writeDoc(name, children) {
  const doc = new Document({
    title: name,
    creator: '知数 · 高中数学',
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 1200, right: 1240, bottom: 1200, left: 1240 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    children: [
                      '知数   /   高中数学      ',
                      PageNumber.CURRENT,
                      ' / ',
                      PageNumber.TOTAL_PAGES,
                    ],
                    color: '65788E',
                    size: 18,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  })
  download(await Packer.toBlob(doc), name + '.docx')
}
export async function exportPaper({ name, cls, teacher, draft, source, why, minutes }) {
  const type = teacher ? '教师版' : '学生版'
  const parts = [
    line('知数    /    高中数学                                          ' + type, 20, true, '255DDB'),
    line(name, 35, true),
    line(
      cls +
        '     建议用时 ' +
        minutes +
        ' 分钟     ' +
        (teacher ? '共 ' + draft.length + ' 题' : '姓名 ____________________    日期 ______________'),
      21,
      false,
      '435570',
    ),
  ]
  if (teacher) parts.push(heading('选题依据'), line(why), line('原卷：' + source, 21, false, '536886'))
  for (const hard of [false, true]) {
    const group = draft.filter((x) => !!x.hard === hard)
    if (group.length) {
      parts.push(heading(hard ? '选做挑战' : '必做练习'))
      for (const q of group) {
        const i = draft.indexOf(q) + 1
        if (q.clip) {
          const data = Uint8Array.from(atob(q.clip.src.split(',')[1]), (c) => c.charCodeAt(0))
          const width = Math.min(585, Math.round(705 / q.clip.ratio))
          parts.push(
            line(i + '.  （原卷第 ' + q.n + ' 题）', 22, true),
            new Paragraph({
              children: [
                new ImageRun({
                  type: 'jpg',
                  data,
                  transformation: { width, height: Math.round(width * q.clip.ratio) },
                }),
              ],
            }),
          )
        } else parts.push(line(i + '.  ' + q.text, 24, true))
        if (teacher) {
          parts.push(
            line(
              q.origin +
                '  ' +
                (q.origin === '原卷' ? '第 ' + q.n + ' 题  ' : '') +
                ' · ' +
                q.topic +
                '    ' +
                q.reason,
              20,
              false,
              '255DDB',
            ),
            line('解答　' + (q.answer || '待教师补充核对')),
            line('提示　' + (q.hint || '先标记已知条件，再核对所用方法的适用范围。')),
          )
        } else parts.push(line(' ', 22, false, 'FFFFFF', hard ? 1020 : 610))
      }
    }
  }
  if (!teacher) {
    parts.push(heading('卷末提示 · 独立尝试后再看'))
    draft.forEach((q, i) =>
      parts.push(line(i + 1 + '.  ' + (q.hint || '写出已知条件，标出关键量，再检查结论是否满足原题。'))),
    )
  }
  await writeDoc(cls + '-' + name + '-' + type, parts)
}
export async function exportReport(name, lines) {
  await writeDoc(name, [
    line(name, 34, true),
    ...lines.map((x) => (typeof x === 'string' ? line(x) : heading(x.title))),
  ])
}
