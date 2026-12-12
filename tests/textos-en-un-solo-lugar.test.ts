import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import ts from 'typescript'

/**
 * LS488 · Los textos de interfaz viven en `lib/textos.ts`. Esta guardia cuenta, por archivo de `app/` y `components/`, los textos visibles
 * escritos en el código: el texto de un elemento JSX, y `title`, `placeholder`, `alt`, `aria-label` literales, y el primer argumento
 * de `toast(...)`. Lo que ya está escrito queda en `SUELTOS` con su cantidad exacta: la lista solo puede achicarse (un texto nuevo
 * suelto, o uno movido, hace fallar la prueba y obliga a actualizarla). Quedan afuera de la regla: el nombre de la marca (MaestrIA),
 * los espacios `&nbsp;`, los símbolos, y los textos que son código o variables de entorno.
 */
const RAIZ = join(__dirname, '..')
const ATRIBUTOS = new Set(['aria-label', 'placeholder', 'title', 'alt', 'aria-description', 'aria-placeholder'])

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.')) continue
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(ruta)
  }
  return salida
}

function sinContar(texto: string): boolean {
  const t = texto.replace(/&nbsp;|&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()
  if (!/\p{L}{2}/u.test(t)) return true
  if (/^(MaestrIA|Maestr|IA)$/.test(t)) return true
  if (/^[A-Z_]+$/.test(t) || /\.(ts|tsx)$/.test(t)) return true // variable de entorno o nombre de archivo
  return false
}

/** Líneas de los textos visibles escritos en el código. */
export function textosSueltos(texto: string, nombre = 'x.tsx'): { linea: number; texto: string }[] {
  const fuente = ts.createSourceFile(nombre, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: { linea: number; texto: string }[] = []
  const anotar = (n: ts.Node, t: string) => {
    if (!sinContar(t)) salida.push({ linea: fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1, texto: t.replace(/\s+/g, ' ').trim() })
  }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxText(n)) anotar(n, n.text)
    if (ts.isJsxAttribute(n) && ATRIBUTOS.has(n.name.getText(fuente)) && n.initializer && ts.isStringLiteral(n.initializer)) anotar(n, n.initializer.text)
    if (ts.isCallExpression(n) && /^toast(\.\w+)?$/.test(n.expression.getText(fuente))) {
      const a = n.arguments[0]
      if (a && ts.isStringLiteralLike(a)) anotar(n, a.text)
    }
    ts.forEachChild(n, visitar)
  }
  visitar(fuente)
  return salida
}

const LEGAL = 'Texto legal largo (política o términos): es contenido de la página, no un texto de interfaz; se versiona y revisa como un documento.'
const ADMIN = 'Panel interno de admin (solo Mauro, en español, sin variantes de voseo ni plurales): se mueve cuando se toque la pantalla.'
const DEV = 'Ingreso de desarrollo: solo existe en el servidor de desarrollo contra staging, nunca lo ve un usuario.'
const ULTIMO_RECURSO = 'Página de último recurso cuando la app entera se rompió: no puede depender de módulos ni de estilos; el texto va a mano a propósito.'
const DEUDA = 'Pendiente de mover a lib/textos.ts (deuda LS488); no se tocó por tamaño: hay que revisar cada texto con su prueba.'

const SUELTOS: Record<string, { textos: number; motivo: string }> = {
  'app/(app)/privacidad/page.tsx': { textos: 72, motivo: LEGAL },
  'app/(app)/teacher/diagnostico/vista.tsx': { textos: 3, motivo: DEUDA },
  'app/(app)/terminos/page.tsx': { textos: 52, motivo: LEGAL },
  'app/(entrada)/sign-in/dev/page.tsx': { textos: 3, motivo: DEV },
  'app/admin/ai-usage/page.tsx': { textos: 17, motivo: ADMIN },
  'app/admin/planes/page.tsx': { textos: 7, motivo: ADMIN },
  'app/global-error.tsx': { textos: 3, motivo: ULTIMO_RECURSO },
  'components/admin/acreditar-plan.tsx': { textos: 13, motivo: ADMIN },
  'components/admin/codigos.tsx': { textos: 1, motivo: ADMIN },
  'components/classroom-student-dialog.tsx': { textos: 12, motivo: DEUDA },
  'components/curriculum-selector.tsx': { textos: 31, motivo: DEUDA },
  'components/diagnostic-course-report.tsx': { textos: 19, motivo: DEUDA },
  'components/diagnostic-report-card.tsx': { textos: 15, motivo: DEUDA },
  'components/docente/mis-materias.tsx': { textos: 18, motivo: DEUDA },
  'components/explanation-modal.tsx': { textos: 15, motivo: DEUDA },
  'components/feedback-button.tsx': { textos: 8, motivo: DEUDA },
  'components/pagos/resumen-de-pago.tsx': { textos: 1, motivo: DEUDA },
  'components/quiz-answer-inputs/numeric-input.tsx': { textos: 11, motivo: DEUDA },
  'components/quiz-engine.tsx': { textos: 25, motivo: DEUDA },
  'components/results-screen.tsx': { textos: 16, motivo: DEUDA },
  'components/subject-content.tsx': { textos: 6, motivo: DEUDA },
  'components/teacher-quiz-review.tsx': { textos: 41, motivo: DEUDA },
  'components/weak-points-section.tsx': { textos: 6, motivo: DEUDA },
}

const todos = [...archivos(join(RAIZ, 'app')), ...archivos(join(RAIZ, 'components'))]
  .map((r) => ({ ruta: relative(RAIZ, r).replace(/\\/g, '/'), fuente: readFileSync(r, 'utf8') }))
  .filter((a) => !a.ruta.startsWith('components/ui/'))

describe('LS488 · textos de interfaz en un solo lugar', () => {
  it('detecta un texto suelto en JSX, en un atributo y en un toast, y no la marca ni un nbsp', () => {
    expect(textosSueltos('const a = <p>Hola mundo</p>')).toHaveLength(1)
    expect(textosSueltos('const a = <input placeholder="Escribí acá" />')).toHaveLength(1)
    expect(textosSueltos('toast.error("No pudimos")')).toHaveLength(1)
    expect(textosSueltos('const a = <p>MaestrIA</p>')).toHaveLength(0)
    expect(textosSueltos('const a = <p>&nbsp;</p>')).toHaveLength(0)
    expect(textosSueltos('const a = <p>{T.hola}</p>')).toHaveLength(0)
  })

  it('cada archivo tiene exactamente los textos sueltos anotados (la lista solo se achica)', () => {
    const cuenta: Record<string, number> = {}
    for (const { ruta, fuente } of todos) {
      const n = textosSueltos(fuente, ruta).length
      if (n > 0) cuenta[ruta] = n
    }
    expect(cuenta, 'texto suelto nuevo (muévelo a lib/textos.ts) o movido (baja la cantidad en SUELTOS)').toEqual(
      Object.fromEntries(Object.entries(SUELTOS).map(([k, v]) => [k, v.textos])),
    )
  })

  it('cada excepción dice por qué', () => {
    for (const [ruta, v] of Object.entries(SUELTOS)) expect(v.motivo.length, ruta).toBeGreaterThan(20)
  })
})
