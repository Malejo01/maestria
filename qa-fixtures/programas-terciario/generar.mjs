/**
 * BI0 · Genera los programas FICTICIOS de un profesorado de primaria (ver `programas.mjs`):
 *   - Didáctica de la Matemática: .pdf y .docx
 *   - Psicología Educacional: .docx
 *   - Alfabetización Inicial: .pdf
 * y, junto a cada uno, su texto fuente en .md (las unidades y los temas que tiene que encontrar la lectura).
 * Sin dependencias nuevas: el PDF se arma a mano (fuente estándar con capa de texto, WinAnsi) y el DOCX
 * con jszip (que ya trae mammoth) sobre el OOXML mínimo.
 *   node qa-fixtures/programas-terciario/generar.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { PROGRAMAS } from './programas.mjs'

const aqui = dirname(fileURLToPath(import.meta.url))

/** Bloques neutros: { t: 'h1'|'h2'|'p'|'li', texto } */
function bloques(p) {
  const b = [
    { t: 'h1', texto: p.materia },
    { t: 'p', texto: p.instituto },
    { t: 'p', texto: `Carrera: ${p.carrera}` },
    { t: 'p', texto: `Curso y carga horaria: ${p.curso}` },
    { t: 'p', texto: `Docente: ${p.docente}` },
    { t: 'h2', texto: 'Fundamentación' },
    ...p.fundamentacion.map((texto) => ({ t: 'p', texto })),
    { t: 'h2', texto: 'Objetivos' },
    ...p.objetivos.map((texto) => ({ t: 'li', texto })),
    { t: 'h2', texto: 'Contenidos' },
  ]
  p.unidades.forEach((u, i) => {
    b.push({ t: 'h3', texto: `Unidad ${i + 1}: ${u.titulo}` })
    u.temas.forEach((texto) => b.push({ t: 'li', texto }))
    b.push({ t: 'p', texto: 'Bibliografía de la unidad:' })
    u.bibliografia.forEach((texto) => b.push({ t: 'li', texto }))
  })
  b.push({ t: 'h2', texto: 'Criterios y modalidad de evaluación' })
  p.evaluacion.forEach((texto) => b.push({ t: 'li', texto }))
  return b
}

function markdown(p) {
  const marca = { h1: '# ', h2: '## ', h3: '### ', p: '', li: '- ' }
  let salida = ''
  let previo = null
  for (const x of bloques(p)) {
    salida += (previo === 'li' && x.t === 'li' ? '\n' : salida ? '\n\n' : '') + marca[x.t] + x.texto
    previo = x.t
  }
  return salida + '\n'
}

/* ---------- PDF ---------- */
const ESTILO = { h1: { f: 'F2', tam: 16, lh: 24 }, h2: { f: 'F2', tam: 13, lh: 20 }, h3: { f: 'F2', tam: 12, lh: 18 }, p: { f: 'F1', tam: 11, lh: 15 }, li: { f: 'F1', tam: 11, lh: 15 } }

const escapar = (s) => s.replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, (c) => {
  const n = c.charCodeAt(0)
  if (n > 255) throw new Error(`Carácter fuera de WinAnsi: ${c}`)
  return '\\' + n.toString(8).padStart(3, '0')
})

function envolver(texto, max) {
  const lineas = []
  let actual = ''
  for (const palabra of texto.split(/\s+/)) {
    if ((actual + ' ' + palabra).trim().length > max) { lineas.push(actual); actual = palabra } else actual = (actual + ' ' + palabra).trim()
  }
  if (actual) lineas.push(actual)
  return lineas
}

function paginar(bl) {
  const paginas = [[]]
  let y = 800
  const nueva = () => { paginas.push([]); y = 800 }
  for (const x of bl) {
    const e = ESTILO[x.t]
    const max = Math.floor((x.t === 'li' ? 85 : 92) * (11 / e.tam))
    const lineas = envolver(x.t === 'li' ? x.texto : x.texto, max)
    const espacioAntes = x.t === 'h2' || x.t === 'h3' ? 8 : 0
    const alto = espacioAntes + lineas.length * e.lh + 4
    if (y - alto < 50) nueva()
    y -= espacioAntes
    lineas.forEach((l, i) => {
      y -= e.lh
      const sangria = x.t === 'li' ? 62 : 50
      const txt = x.t === 'li' ? (i === 0 ? '- ' + l : '  ' + l) : l
      paginas.at(-1).push({ f: e.f, tam: e.tam, x: sangria, y, txt })
    })
    y -= 4
  }
  return paginas
}

function pdf(bl) {
  const paginas = paginar(bl)
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>']
  objetos.push(`<< /Type /Pages /Kids [${paginas.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${paginas.length} >>`)
  const fuente1 = 3 + paginas.length * 2
  paginas.forEach((ops, i) => {
    const flujo = ops.map((o) => `BT /${o.f} ${o.tam} Tf ${o.x} ${o.y} Td (${escapar(o.txt)}) Tj ET`).join('\n')
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${fuente1} 0 R /F2 ${fuente1 + 1} 0 R >> >> >>`)
    objetos.push(`<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`)
  })
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  let salida = '%PDF-1.4\n'
  const pos = []
  objetos.forEach((o, i) => { pos.push(Buffer.byteLength(salida, 'latin1')); salida += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = Buffer.byteLength(salida, 'latin1')
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return { buffer: Buffer.from(salida, 'latin1'), paginas: paginas.length }
}

/* ---------- DOCX ---------- */
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const ESTILOS_DOCX = { h1: 'Heading1', h2: 'Heading2', h3: 'Heading3' }

async function docx(bl) {
  const cuerpo = bl.map((x) => {
    const estilo = ESTILOS_DOCX[x.t]
    const ppr = estilo ? `<w:pPr><w:pStyle w:val="${estilo}"/></w:pPr>` : x.t === 'li' ? '<w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr>' : ''
    const texto = x.t === 'li' ? `- ${x.texto}` : x.texto
    return `<w:p>${ppr}<w:r><w:t xml:space="preserve">${xml(texto)}</w:t></w:r></w:p>`
  }).join('')
  const estilo = (id, nombre, tam) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${id.at(-1) - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${tam}"/></w:rPr></w:style>`
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${estilo('Heading1', 'heading 1', 32)}${estilo('Heading2', 'heading 2', 28)}${estilo('Heading3', 'heading 3', 24)}</w:styles>`)
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`)
  // Fecha fija en las entradas: el archivo sale byte a byte igual en cada corrida.
  const fecha = new Date('2026-01-01T00:00:00Z')
  zip.forEach((_, f) => { f.date = fecha })
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

for (const p of PROGRAMAS) {
  const bl = bloques(p)
  writeFileSync(join(aqui, `${p.archivo}.md`), markdown(p))
  if (p.formatos.includes('pdf')) {
    const { buffer, paginas } = pdf(bl)
    writeFileSync(join(aqui, `${p.archivo}.pdf`), buffer)
    console.log(`${p.archivo}.pdf (${paginas} páginas)`)
  }
  if (p.formatos.includes('docx')) {
    writeFileSync(join(aqui, `${p.archivo}.docx`), await docx(bl))
    console.log(`${p.archivo}.docx`)
  }
}
