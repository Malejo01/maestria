/**
 * BF2 · Genera `programa-lengua.pdf`: el programa FICTICIO de Lengua y Literatura de 2.º año de
 * secundario que sube Carla en el recorrido `e2e/bf2-carla.spec.ts`. Datos inventados: ninguna
 * escuela, docente ni alumno reales. PDF de 2 páginas con capa de texto (fuente estándar, WinAnsi).
 *   node qa-fixtures/bf2/generar.mjs
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))

const PAGINAS = [
  [
    'Escuela Ficticia Nº 0 · Programa de Lengua y Literatura',
    '2.º año de Educación Secundaria · Ciclo lectivo de ejemplo',
    '',
    'Unidad 1: La narración',
    '  - El cuento: estructura (marco, conflicto y resolución)',
    '  - El narrador: primera y tercera persona',
    '  - Los verbos del relato: pretérito perfecto simple e imperfecto',
    '  - Los conectores temporales y causales',
    '',
    'Unidad 2: Los textos expositivos',
    '  - La exposición: tema, subtemas e ideas principales',
    '  - El resumen y el cuadro sinóptico',
    '  - Las definiciones, los ejemplos y las comparaciones',
    '  - Las palabras: sinónimos, antónimos y familias de palabras',
  ],
  [
    'Unidad 3: Gramática y ortografía',
    '  - La oración: sujeto y predicado',
    '  - Las clases de palabras: sustantivo, adjetivo y verbo',
    '  - La acentuación: agudas, graves y esdrújulas',
    '  - El uso de la coma y del punto',
    '',
    'Unidad 4: Literatura y poesía',
    '  - El texto lírico: verso, estrofa y rima',
    '  - Las figuras retóricas: comparación y metáfora',
    '  - La leyenda y el mito: textos de la tradición oral',
    '  - La lectura de una novela breve de aventuras',
    '',
    'Evaluación: pruebas escritas por unidad, trabajos de lectura y carpeta completa.',
  ],
]

const codificar = (s) => s.replace(/[\\()]/g, '\\$&').replace(/[^\x20-\x7e]/g, (c) => '\\' + c.charCodeAt(0).toString(8).padStart(3, '0'))

function pdf(paginas) {
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>']
  const ids = paginas.map((_, i) => 3 + i * 2)
  objetos.push(`<< /Type /Pages /Kids [${ids.map((i) => `${i} 0 R`).join(' ')}] /Count ${paginas.length} >>`)
  const fuente = 3 + paginas.length * 2
  paginas.forEach((lineas, i) => {
    const flujo = `BT /F1 12 Tf 18 TL 50 780 Td ${lineas.map((l) => `(${codificar(l)}) Tj T*`).join(' ')} ET`
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${fuente} 0 R >> >> >>`)
    objetos.push(`<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`)
  })
  objetos.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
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

writeFileSync(join(aqui, 'programa-lengua.pdf'), pdf(PAGINAS))
console.log('Listo: programa-lengua.pdf (2 páginas, 4 unidades) en qa-fixtures/bf2/')
