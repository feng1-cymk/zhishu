// Minimal, formula-free OOXML interchange template. No external resources.
import JSZip from 'jszip'
import { demo } from './demo'
import { download } from './files'
export async function template() {
  const w = demo().classes[0].works.at(-1)
  const rows = [
    ['学号', ...w.qs.map((q) => '第' + q.n + '题')],
    ['满分', ...w.qs.map((q) => q.max)],
    ...w.rows.map((row) => [row.id, ...row.marks]),
  ]
  const doc = new JSZip()
  const ns = 'http://schemas.openxmlformats.org/',
    sheet = ns + 'spreadsheetml/2006/main',
    rel = ns + 'officeDocument/2006/relationships',
    pkg = ns + 'package/2006/relationships'
  const write = (file, txt) =>
    doc.file(file, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + txt)
  write(
    '[Content_Types].xml',
    `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
  )
  write(
    '_rels/.rels',
    `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  )
  write(
    'xl/_rels/workbook.xml.rels',
    `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
  )
  write(
    'xl/workbook.xml',
    `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="模拟小分表" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  )
  write(
    'xl/styles.xml',
    `<styleSheet xmlns="${sheet}"><fonts count="2"><font><sz val="11"/><color rgb="FF183350"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF255DDB"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7F1FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3">${[0, 1, 2].map((i) => `<xf numFmtId="0" fontId="${i === 1 ? 1 : 0}" fillId="${i === 1 ? 2 : i === 2 ? 3 : 0}" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1"><alignment horizontal="center" vertical="center"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  )
  const grid = rows
    .map(
      (r, i) =>
        `<row r="${i + 1}" ht="${i ? 22 : 30}" customHeight="1">${r.map((v, j) => `<c r="${String.fromCharCode(65 + j)}${i + 1}" s="${i === 0 ? 1 : i === 1 ? 2 : 0}" ${typeof v === 'string' ? 't="inlineStr"><is><t>' + v + '</t></is>' : 't="n"><v>' + v + '</v>'}</c>`).join('')}</row>`,
    )
    .join('')
  write(
    'xl/worksheets/sheet1.xml',
    `<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="7" width="15" customWidth="1"/></cols><sheetData>${grid}</sheetData></worksheet>`,
  )
  download(
    await doc.generateAsync({ type: 'blob', compression: 'DEFLATE' }),
    '匿名小分模板-模拟数据.xlsx',
  )
}
