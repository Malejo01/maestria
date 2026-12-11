/**
 * Trinquete de clases sueltas (LS190): en `app/` y `components/` (menos `components/ui/`, que es vendored), la tipografía, las esquinas y
 * los colores salen de los tokens del sistema (`cuerpo-s`, `nota`, `rounded-lg`, `bg-superficie-tarjeta`, `border-borde`, `text-accion`…),
 * no de las clases sueltas de Tailwind o de shadcn. Se prohíben:
 *
 *  - tamaños de texto: `text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl` y `text-[Npx]`;
 *  - esquinas: `rounded-xl`, `rounded-2xl` y `rounded-3xl`;
 *  - colores de shadcn: `bg-card`, `border-border` y todo `*-primary` (`bg-primary`, `text-primary`, `border-primary`, `ring-primary`…).
 *
 * Mismo enfoque léxico que `tests/clases-viejas.test.ts` (los comentarios no cuentan). La lista `TODAVIA_CON_CLASES_SUELTAS` solo puede
 * achicarse: el test falla si un archivo de la lista ya no tiene ninguna, y si un archivo que no está en ella las usa.
 *
 * Lo que NO cuenta, con su motivo:
 *  - una clase con variante delante (`sm:text-sm`, `md:text-base`): LS180 las dejó a propósito para subir el tamaño en pantallas anchas;
 *  - `text-[15px]` sin variante: los campos de texto (LS96c, decisión de Mauro; `.cuerpo` pesa 700 y pondría en negrita lo que escribe la persona);
 *  - `text-[var(--…)]` y cualquier `text-[…]` que no sea un tamaño en px (los colores de `colorConfig`).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')

/** Sin variante delante: ni `:` (variante), ni `-`, ni letra/dígito (parte de otra clase), ni `[` ni `/`. */
const ANTES = '(?<![\\w:\\-\\[/])'
const DESPUES = '(?![\\w\\-/\\]])'
const CLASES_SUELTAS = new RegExp(
  `${ANTES}(?:text-(?:xs|sm|base|lg|xl)|text-\\[(?!15px\\])\\d+(?:\\.\\d+)?px\\]|rounded-(?:xl|2xl|3xl)|bg-card|border-border|(?:bg|text|border|ring|from|to|via|fill|stroke|outline|decoration|divide|shadow)-primary(?:-foreground)?(?:/\\d+)?)${DESPUES}`,
)

/** Archivos que todavía las usan (medido sobre `loop4/integracion`). Solo se achica: al migrar un archivo, sacalo de acá. */
const TODAVIA_CON_CLASES_SUELTAS: string[] = [
  'app/(app)/practicar/practicar-cliente.tsx',
  'app/(app)/privacidad/page.tsx',
  'app/(app)/teacher/diagnostico/vista.tsx',
  'app/(app)/terminos/page.tsx',
  'app/admin/ai-usage/page.tsx',
  'components/alumno/ensayo-en-historial.tsx',
  'components/answer-recap.tsx',
  'components/caparazon/caparazon.tsx',
  'components/caparazon/menu-usuario.tsx',
  'components/classroom-report-parts.tsx',
  'components/classroom-student-dialog.tsx',
  'components/diagnostic-course-report.tsx',
  'components/diagnostic-report-card.tsx',
  'components/docente/esqueletos.tsx',
  'components/docente/ficha-alumno.tsx',
  'components/docente/ficha-invitacion.tsx',
  'components/docente/grupo/controles-de-planilla.tsx',
  'components/docente/grupo/en-vivo.tsx',
  'components/docente/grupo/tareas-del-grupo.tsx',
  'components/docente/importar-alumnos.tsx',
  'components/docente/mis-alumnos.tsx',
  'components/docente/mis-materias.tsx',
  'components/docente/valorar-pregunta.tsx',
  'components/entrada/tarjeta-entrada.tsx',
  'components/explanation-modal.tsx',
  'components/explicacion-markdown.tsx',
  'components/feedback-button.tsx',
  'components/loading-screen.tsx',
  'components/question-type-selector.tsx',
  'components/quiz-answer-inputs/gaps-input.tsx',
  'components/quiz-answer-inputs/index.tsx',
  'components/quiz-answer-inputs/matching-input.tsx',
  'components/quiz-answer-inputs/missing-word-input.tsx',
  'components/quiz-answer-inputs/multiple-choice-input.tsx',
  'components/quiz-answer-inputs/multiple-response-input.tsx',
  'components/quiz-answer-inputs/numeric-input.tsx',
  'components/quiz-answer-inputs/ordering-input.tsx',
  'components/quiz-answer-inputs/short-answer-input.tsx',
  'components/quiz-answer-inputs/true-false-input.tsx',
  'components/quiz-borrador.tsx',
  'components/quiz-engine.tsx',
  'components/quiz-mode-dialog.tsx',
  'components/results-screen.tsx',
  'components/share-quiz-dialog.tsx',
  'components/sistema/campanita.tsx',
  'components/sistema/chip-tema.tsx',
  'components/sistema/logo.tsx',
  'components/subject-content.tsx',
  'components/teacher-quiz-review.tsx',
  'components/tips-chest.tsx',
  'components/weak-points-section.tsx',
]

function archivosDe(ruta: string): string[] {
  const absoluta = join(RAIZ, ruta)
  if (statSync(absoluta).isFile()) return [ruta]
  return readdirSync(absoluta).flatMap((nombre) => archivosDe(join(ruta, nombre)))
}

const ARCHIVOS = ['app', 'components']
  .flatMap(archivosDe)
  // En Windows `join` devuelve barras invertidas.
  .map((ruta) => ruta.split('\\').join('/'))
  .filter((ruta) => /\.tsx?$/.test(ruta) && !/\.test\.tsx?$/.test(ruta) && !ruta.startsWith('components/ui/'))
  .sort()

function sinComentarios(codigo: string): string {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const usaClasesSueltas = (codigo: string) => CLASES_SUELTAS.test(sinComentarios(codigo))
const textos = new Map(ARCHIVOS.map((ruta) => [ruta, sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8'))]))

describe('clases sueltas fuera de components/ui/ (LS190)', () => {
  const con = ARCHIVOS.filter((ruta) => CLASES_SUELTAS.test(textos.get(ruta) as string))

  it('el detector ve cada familia y respeta las excepciones', () => {
    for (const clase of ['text-xs', 'text-sm', 'text-base', 'text-lg', 'text-xl', 'text-[11px]', 'text-[10.5px]', 'rounded-xl', 'rounded-2xl', 'rounded-3xl', 'bg-card', 'border-border', 'bg-primary', 'text-primary', 'border-primary', 'ring-primary', 'text-primary-foreground', 'bg-primary/10']) {
      expect(usaClasesSueltas(`<p className="${clase}">`), clase).toBe(true)
      expect(usaClasesSueltas(`<p className="a ${clase} b">`), `${clase} entre otras`).toBe(true)
    }
    // Excepciones
    expect(usaClasesSueltas('<p className="sm:text-sm md:text-base lg:text-lg">')).toBe(false)
    expect(usaClasesSueltas('<input className="text-[15px]">')).toBe(false)
    expect(usaClasesSueltas('<p className="text-[var(--accion)] text-[color:var(--x)]">')).toBe(false)
    // Otros tokens con nombre parecido y comentarios
    expect(usaClasesSueltas('<p className="text-texto-suave text-small text-base-x bg-card-x border-borde rounded-lg rounded-md">')).toBe(false)
    expect(usaClasesSueltas('// antes: text-sm rounded-xl\n<p className="nota">')).toBe(false)
  })

  it('hay archivos que revisar (si esto da 0, el test no está mirando nada)', () => {
    expect(ARCHIVOS.length).toBeGreaterThan(100)
  })

  it('ningún archivo fuera de la lista las usa', () => {
    const nuevos = con.filter((ruta) => !TODAVIA_CON_CLASES_SUELTAS.includes(ruta))
    expect(nuevos, 'Usá los tokens: cuerpo-s, nota, rounded-lg, bg-superficie-tarjeta, border-borde, text-accion. No agregues archivos a TODAVIA_CON_CLASES_SUELTAS').toEqual([])
  })

  it('todo archivo de la lista todavía las usa (si ya no, sacalo: la lista solo se achica)', () => {
    const migrados = TODAVIA_CON_CLASES_SUELTAS.filter((ruta) => !con.includes(ruta))
    expect(migrados, 'Ya no usan clases sueltas: sacalos de TODAVIA_CON_CLASES_SUELTAS').toEqual([])
  })
})
