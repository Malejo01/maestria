/**
 * BB1 · Genera los 3 exámenes ficticios (PDF, Word y foto) y `esperadas.json` con lo que
 * tendría que extraer la IA. Datos inventados: no hay alumnos ni docentes reales.
 *   node qa-fixtures/bb1/generar.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import sharp from 'sharp'

const aqui = dirname(fileURLToPath(import.meta.url))

const MATEMATICA = {
  archivo: 'examen-matematica.pdf',
  titulo: 'Matemática 3.º año · Evaluación de ecuaciones',
  lineas: [
    '1) Resolvé: 2x + 6 = 14. ¿Cuánto vale x?',
    '   a) 2     b) 4     c) 8     d) 10',
    '2) Si f(x) = 3x - 2, ¿cuánto es f(4)?',
    '   a) 10    b) 12    c) 14    d) 6',
    '3) ¿Cuál es la pendiente de la recta y = -5x + 1?',
    '   a) 1     b) 5     c) -5    d) 0',
    '4) Verdadero o falso: la ecuación x + 3 = 3 + x tiene infinitas soluciones.',
    '5) Verdadero o falso: 7 es solución de 2x - 1 = 12.',
    '6) Calculá el valor de x en 5x = 45 (respuesta numérica).',
    '',
    'CLAVE: 1-b  2-a  3-c  4-V  5-F  6-9',
  ],
  esperadas: [
    { tipo: 'multiple_choice', correcta: 1 },
    { tipo: 'multiple_choice', correcta: 0 },
    { tipo: 'multiple_choice', correcta: 2 },
    { tipo: 'true_false', correcta: true },
    { tipo: 'true_false', correcta: false },
    { tipo: 'numeric', correcta: 9 },
  ],
}
const BIOLOGIA = {
  archivo: 'examen-biologia.docx',
  titulo: 'Biología 2.º año · La célula',
  lineas: [
    '1) ¿Qué organela produce la energía de la célula?',
    'a) Núcleo   b) Mitocondria   c) Ribosoma',
    '2) ¿Dónde se encuentra el material genético en una célula eucariota?',
    'a) En el núcleo   b) En la membrana   c) En el citoplasma',
    '3) ¿Qué pigmento permite la fotosíntesis?',
    'a) Hemoglobina   b) Melanina   c) Clorofila',
    '4) La célula vegetal tiene pared celular. Verdadero o falso.',
    '5) Explicá con tus palabras qué es la ósmosis. (Rúbrica: 2 puntos si menciona el paso de agua; 2 puntos si menciona la membrana semipermeable.)',
    '',
    'RESPUESTAS: 1-b  2-a  3-c  4-Verdadero',
  ],
  esperadas: [
    { tipo: 'multiple_choice', correcta: 1 },
    { tipo: 'multiple_choice', correcta: 0 },
    { tipo: 'multiple_choice', correcta: 2 },
    { tipo: 'true_false', correcta: true },
    { tipo: 'short_answer', correcta: null },
  ],
}
const HISTORIA = {
  archivo: 'examen-historia.png',
  titulo: 'Historia 1.er año · Revolución de Mayo',
  lineas: [
    '1) ¿En que año fue la Revolución de Mayo?',
    '   a) 1806     b) 1810     c) 1816',
    '2) ¿Donde se realizó el Cabildo Abierto?',
    '   a) Córdoba     b) Mendoza     c) Buenos Aires',
    '3) El Primer Gobierno Patrio se formó en 1810. Verdadero o falso.',
    '4) Uní cada personaje con su cargo (con flechas).',
    '',
    'Respuestas: 1-b   2-c   3-V',
  ],
  esperadas: [
    { tipo: 'multiple_choice', correcta: 1 },
    { tipo: 'multiple_choice', correcta: 2 },
    { tipo: 'true_false', correcta: true },
    { tipo: 'otro', correcta: null },
  ],
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** PDF de una página con capa de texto (fuente estándar; se escribe en WinAnsi). */
function pdf({ titulo, lineas }) {
  const texto = [titulo, '', ...lineas]
  const codificar = (s) => s.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, (c) => `\\${c.charCodeAt(0).toString(8).padStart(3, '0')}`)
  const flujo = `BT /F1 11 Tf 15 TL 40 800 Td ${texto.map((l) => `(${codificar(Buffer.from(l, 'latin1').toString('latin1'))}) Tj T*`).join(' ')} ET`
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  let salida = '%PDF-1.4\n'
  const posiciones = []
  objetos.forEach((o, i) => {
    posiciones.push(Buffer.byteLength(salida, 'latin1'))
    salida += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = Buffer.byteLength(salida, 'latin1')
  salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(salida, 'latin1')
}

async function docx({ titulo, lineas }) {
  const parrafos = [titulo, '', ...lineas].map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('')
  const zip = new JSZip()
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parrafos}</w:body></w:document>`)
  return zip.generateAsync({ type: 'nodebuffer' })
}

async function png({ titulo, lineas }) {
  const filas = [titulo, '', ...lineas]
  const alto = 60 + filas.length * 34
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${alto}"><rect width="100%" height="100%" fill="#fbfaf5"/>${filas
    .map((l, i) => `<text x="40" y="${50 + i * 34}" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#222">${esc(l)}</text>`)
    .join('')}</svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

writeFileSync(join(aqui, MATEMATICA.archivo), pdf(MATEMATICA))
writeFileSync(join(aqui, BIOLOGIA.archivo), await docx(BIOLOGIA))
writeFileSync(join(aqui, HISTORIA.archivo), await png(HISTORIA))
writeFileSync(
  join(aqui, 'esperadas.json'),
  JSON.stringify(Object.fromEntries([MATEMATICA, BIOLOGIA, HISTORIA].map((e) => [e.archivo, { temaDelExamen: e.titulo, preguntas: e.esperadas }])), null, 2) + '\n',
)
console.log('Listo: 3 exámenes y esperadas.json en qa-fixtures/bb1/')
