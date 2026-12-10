/**
 * Trinquete de las clases de shadcn fuera de `components/ui/` (LS100): `text-foreground`, `text-muted-foreground` y
 * `text-destructive` son los roles del primitivo, no del sistema de diseño. En la app van `text-texto`,
 * `text-texto-suave` y `text-flojo` (tokens de app/tokens.css; en el sistema no hay rojo).
 *
 * Falla si aparecen en un archivo que no esté en `TODAVIA_CON_CLASES_VIEJAS`, y falla si un archivo de esa lista ya
 * no tiene ninguna: así la lista solo puede achicarse. Cuando migrás un archivo, sacalo de la lista.
 * Mismo enfoque léxico que tests/sistema-de-diseno.test.ts (los comentarios no cuentan).
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const CLASES_VIEJAS = /text-(?:foreground|muted-foreground|destructive)(?![-\w])/

/** Archivos que todavía usan alguna. Solo puede achicarse. */
export const TODAVIA_CON_CLASES_VIEJAS: string[] = [
  'app/(app)/privacidad/page.tsx',
  'app/(app)/teacher/diagnostico/vista.tsx',
  'app/(app)/terminos/page.tsx',
  'components/answer-recap.tsx',
  'components/question-type-selector.tsx',
  'components/quiz-answer-inputs/index.tsx',
  'components/quiz-answer-inputs/matching-input.tsx',
  'components/quiz-answer-inputs/missing-word-input.tsx',
  'components/quiz-answer-inputs/multiple-choice-input.tsx',
  'components/quiz-answer-inputs/multiple-response-input.tsx',
  'components/quiz-answer-inputs/true-false-input.tsx',
]

/** Los primitivos de shadcn son vendored: no se revisan. */
function esDeLaApp(ruta: string): boolean {
  return /^(app|components)\//.test(ruta) && /\.tsx?$/.test(ruta) && !/\.test\.tsx?$/.test(ruta) && !ruta.startsWith('components/ui/')
}

function archivosDeLaApp(): string[] {
  const salida = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return [...new Set(salida.split(/\r?\n/).map((r) => r.trim()).filter(Boolean))].filter(esDeLaApp).sort()
}

function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

export function usaClasesViejas(codigo: string): boolean {
  return CLASES_VIEJAS.test(sinComentarios(codigo))
}

describe('clases de shadcn fuera de components/ui/', () => {
  const archivos = archivosDeLaApp()
  const con = archivos.filter((ruta) => usaClasesViejas(readFileSync(join(RAIZ, ruta), 'utf8')))

  it('el detector ve las tres clases (con variantes y opacidad) y no mira comentarios ni otros tokens', () => {
    expect(usaClasesViejas('<p className="text-foreground">')).toBe(true)
    expect(usaClasesViejas('<p className="hover:text-muted-foreground">')).toBe(true)
    expect(usaClasesViejas('<p className="text-foreground/80">')).toBe(true)
    expect(usaClasesViejas('<p className="text-destructive">')).toBe(true)
    expect(usaClasesViejas('// antes: text-foreground\n<p className="text-texto">')).toBe(false)
    expect(usaClasesViejas('<p className="text-texto-suave text-foreground-x">')).toBe(false)
  })

  it('hay archivos que revisar (si esto da 0, el test no está mirando nada)', () => {
    expect(archivos.length).toBeGreaterThan(100)
  })

  it('ningún archivo nuevo usa text-foreground, text-muted-foreground ni text-destructive', () => {
    const nuevos = con.filter((ruta) => !TODAVIA_CON_CLASES_VIEJAS.includes(ruta))
    expect(nuevos, 'Usá text-texto, text-texto-suave o text-flojo; no agregues archivos a TODAVIA_CON_CLASES_VIEJAS').toEqual([])
  })

  it('todo archivo de la lista todavía las usa (si ya no, sacalo: la lista solo se achica)', () => {
    const migrados = TODAVIA_CON_CLASES_VIEJAS.filter((ruta) => !con.includes(ruta))
    expect(migrados, 'Ya no usan clases viejas: sacalos de TODAVIA_CON_CLASES_VIEJAS').toEqual([])
  })
})
