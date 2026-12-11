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
 *  - los `text-*` de tamaño sobre `<Button>`, `<DialogTitle>`, `<DialogDescription>`, `<Badge>` y `<Textarea>`: esos primitivos de shadcn
 *    traen su propio tamaño y `tokens.css` está en `@layer base`, así que `.cuerpo-s`, `.nota`… pierden contra la utilidad del primitivo y no
 *    hacen nada; ahí el tamaño se escribe con `text-*` de Tailwind.
 *
 * Guardia inversa (la segunda parte): en esos mismos cinco componentes NO puede haber `cuerpo`, `cuerpo-s`, `cuerpo-l`, `nota`, `titulo-*` ni
 * `etiqueta` en el `className`, porque no aplican. La lista `TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS` solo se achica.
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

/** Archivos que escriben un token tipográfico en un primitivo de shadcn (no aplica). Solo se achica. */
const TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS: string[] = [
  'components/alumno/primera-vez.tsx',
  'components/caparazon/buscador-de-la-barra.tsx',
  'components/docente/agregar-alumno.tsx',
  'components/docente/armar-diagnostico.tsx',
  'components/docente/aviso-de-prueba.tsx',
  'components/docente/banco-con-armado.tsx',
  'components/docente/banco-de-preguntas.tsx',
  'components/docente/como-das-clases.tsx',
  'components/docente/compartir-informe.tsx',
  'components/docente/contar-como-le-fue.tsx',
  'components/docente/editar-guardada.tsx',
  'components/docente/estado-del-plan.tsx',
  'components/docente/grupo/aprobar-diagnostico.tsx',
  'components/docente/grupo/confirmar-cerrar-grupo.tsx',
  'components/docente/grupo/crear-grupo.tsx',
  'components/docente/grupo/diagnosticos-del-grupo.tsx',
  'components/docente/grupo/mandar-tarea-al-grupo.tsx',
  'components/docente/grupo/pagina-del-grupo.tsx',
  'components/docente/grupo/planilla-del-grupo.tsx',
  'components/docente/grupo/tareas-del-grupo.tsx',
  'components/docente/mandar-a-un-alumno.tsx',
  'components/docente/materia-de-ejemplo.tsx',
  'components/docente/mis-alumnos.tsx',
  'components/docente/mis-grupos.tsx',
  'components/docente/muro-del-tercer-alumno.tsx',
  'components/docente/pantalla-de-limite.tsx',
  'components/docente/quitar-alumnos.tsx',
  'components/docente/reparto/aprobar-practica.tsx',
  'components/docente/seccion-diagnostico.tsx',
  'components/quiz-borrador.tsx',
  'components/quiz-engine.tsx',
  'components/share-quiz-dialog.tsx',
  'components/teacher-onboarding-modal.tsx',
  'components/teacher-subject-wizard.tsx',
]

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

/** Los primitivos de shadcn que traen su propio tamaño de texto (y por eso ignoran los tokens tipográficos). */
const PRIMITIVOS_CON_TAMANIO = ['Button', 'DialogTitle', 'DialogDescription', 'Badge', 'Textarea']

/** Las etiquetas de apertura de esos componentes, con sus props: recorre las llaves (un `=>` o un `>` dentro de `{}` no cierra la etiqueta). */
function etiquetasDePrimitivos(codigo: string): { inicio: number; fin: number; texto: string }[] {
  const halladas: { inicio: number; fin: number; texto: string }[] = []
  for (const m of codigo.matchAll(new RegExp(`<(?:${PRIMITIVOS_CON_TAMANIO.join('|')})(?![\\w.])`, 'g'))) {
    const inicio = m.index ?? 0
    let i = inicio + m[0].length
    let profundidad = 0
    while (i < codigo.length) {
      const c = codigo[i]
      if (c === '{') profundidad++
      else if (c === '}') profundidad--
      else if (c === '>' && profundidad === 0 && codigo[i - 1] !== '=') break
      i++
    }
    halladas.push({ inicio, fin: i, texto: codigo.slice(inicio, i) })
  }
  return halladas
}

/** El código sin los `text-*` de tamaño de los primitivos (ahí son legítimos). */
function sinTamaniosDePrimitivos(codigo: string): string {
  const quitar = /(?<![\w:\-\[/])text-(?:xs|sm|base|lg|xl|\[\d+(?:\.\d+)?px\])(?![\w\-/\]])/g
  let salida = ''
  let desde = 0
  for (const e of etiquetasDePrimitivos(codigo)) {
    salida += codigo.slice(desde, e.inicio) + e.texto.replace(quitar, '')
    desde = e.fin
  }
  return salida + codigo.slice(desde)
}

const TOKEN_DE_TEXTO = /^(?:cuerpo|cuerpo-s|cuerpo-l|nota|etiqueta|titulo-(?:xl|l|m))$/

/** Tokens tipográficos escritos dentro de las cadenas de los primitivos (no aplican: pierden contra la utilidad del primitivo). */
function tokensDeTextoEnPrimitivos(codigo: string): string[] {
  const halladas: string[] = []
  for (const e of etiquetasDePrimitivos(codigo)) {
    for (const cadena of e.texto.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
      for (const clase of cadena[2].split(/\s+/)) if (TOKEN_DE_TEXTO.test(clase)) halladas.push(clase)
    }
  }
  return halladas
}

const usaClasesSueltas = (codigo: string) => CLASES_SUELTAS.test(sinTamaniosDePrimitivos(sinComentarios(codigo)))
const textos = new Map(ARCHIVOS.map((ruta) => [ruta, sinComentarios(readFileSync(join(RAIZ, ruta), 'utf8'))]))

describe('clases sueltas fuera de components/ui/ (LS190)', () => {
  const con = ARCHIVOS.filter((ruta) => usaClasesSueltas(textos.get(ruta) as string))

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

  it('los text-* de tamaño sobre Button, DialogTitle, DialogDescription, Badge y Textarea son legítimos (el primitivo trae su tamaño)', () => {
    for (const c of PRIMITIVOS_CON_TAMANIO) {
      expect(usaClasesSueltas(`<${c} className="text-xs h-11">x</${c}>`), c).toBe(false)
      expect(usaClasesSueltas(`<${c} variant="ghost" onClick={() => a(b > 1)} className={cn('text-sm', x && 'text-[11px]')}>x</${c}>`), `${c} con llaves`).toBe(false)
    }
    // La etiqueta partida en varias líneas, con props antes y después del className.
    expect(usaClasesSueltas('<Button\n  variant="ghost"\n  size="sm"\n  className="min-h-11 text-xs"\n  onClick={() => setX((v) => !v)}\n>\n  Ver\n</Button>')).toBe(false)
    expect(tokensDeTextoEnPrimitivos('<DialogTitle\n  id="t"\n  className="titulo-m text-texto"\n>\n  Hola\n</DialogTitle>')).toEqual(['titulo-m'])
    // Lo demás de esos componentes sí se mira, y el resto de las etiquetas también.
    expect(usaClasesSueltas('<Button className="text-xs rounded-xl">x</Button>')).toBe(true)
    expect(usaClasesSueltas('<Button className="text-xs">x</Button><p className="text-xs">y</p>')).toBe(true)
    expect(usaClasesSueltas('<ButtonGroup className="text-xs">x</ButtonGroup>')).toBe(true)
  })
})

describe('tokens tipográficos en primitivos de shadcn (LS190, guardia inversa)', () => {
  const con = ARCHIVOS.filter((ruta) => tokensDeTextoEnPrimitivos(textos.get(ruta) as string).length > 0)

  it('el detector ve los tokens dentro del className de los cinco primitivos y nada más', () => {
    for (const c of PRIMITIVOS_CON_TAMANIO) {
      for (const t of ['cuerpo', 'cuerpo-s', 'cuerpo-l', 'nota', 'etiqueta', 'titulo-m', 'titulo-l', 'titulo-xl']) {
        expect(tokensDeTextoEnPrimitivos(`<${c} className="h-11 ${t} font-semibold">x</${c}>`), `${c} ${t}`).toEqual([t])
      }
      expect(tokensDeTextoEnPrimitivos(`<${c} className={cn('a', y && "nota")} onClick={() => z(1 > 0)}>x</${c}>`)).toEqual(['nota'])
    }
    // En un <p> o un <div> son lo correcto; y las clases de nombre parecido no cuentan.
    expect(tokensDeTextoEnPrimitivos('<p className="cuerpo-s nota">x</p>')).toEqual([])
    expect(tokensDeTextoEnPrimitivos('<Button className="notable cuerpo-extra text-sm">x</Button>')).toEqual([])
    expect(tokensDeTextoEnPrimitivos('<Button variant="nota">x</Button>')).toEqual(['nota'])
  })

  it('ningún archivo fuera de la lista lo hace', () => {
    const nuevos = con.filter((ruta) => !TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS.includes(ruta))
    expect(nuevos, 'Un primitivo de shadcn trae su propio tamaño y los tokens (en @layer base) pierden: ahí va text-xs, text-sm… de Tailwind').toEqual([])
  })

  it('todo archivo de la lista todavía lo hace (si ya no, sacalo: la lista solo se achica)', () => {
    const migrados = TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS.filter((ruta) => !con.includes(ruta))
    expect(migrados, 'Ya no lo hacen: sacalos de TODAVIA_CON_TOKEN_DE_TEXTO_EN_PRIMITIVOS').toEqual([])
  })
})
