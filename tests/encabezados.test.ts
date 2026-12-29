/**
 * LS418 · Encabezados y enlace para saltar, con el compilador de TypeScript sobre el JSX real.
 *
 *  1. Toda pantalla (page.tsx) que dibuja algo tiene un <h1> (las que solo redirigen, en una lista con motivo).
 *  2. Los niveles no saltan: dentro de un archivo, el siguiente encabezado nunca es más de un nivel más hondo que el anterior; y en
 *     el árbol estático de cada pantalla (layouts + página + lo que importan) los niveles presentes son contiguos desde h1
 *     (si hay un h3, hay un h2; si hay un h2, hay un h1).
 *  3. Un solo <h1> por pantalla. El árbol estático incluye los estados que se excluyen entre sí (carga / error / éxito, pasos del
 *     selector): esas pantallas figuran con su cantidad exacta y el motivo; subir o bajar la cantidad obliga a revisar la lista.
 *  4. «Saltar al contenido»: el primer enlace de cada marco, a `#contenido`, con el texto de `NAVEGACION.saltar`.
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { leerFuente } from './lib/fuente'
import { dirname, join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { NAVEGACION } from '@/lib/textos'

const RAIZ = join(__dirname, '..')

/**
 * LS478 · Cada archivo de app/ y components/ se analizaba una vez por pantalla que lo importa (y dos veces por pantalla: una por prueba).
 * El resultado depende solo de la ruta o del texto: se guarda dentro de este archivo de prueba. Las pruebas ven lo mismo.
 */
function memo<A, R>(f: (a: A) => R): (a: A) => R {
  const guardado = new Map<A, R>()
  return (a) => {
    if (!guardado.has(a)) guardado.set(a, f(a))
    return guardado.get(a) as R
  }
}
const APP = join(RAIZ, 'app')
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')
const leer = (r: string) => leerFuente(join(RAIZ, r), 'utf8')

/** Los niveles de los <h1>…<h6> de un código TSX, en orden de aparición (JSX real: los comentarios y los strings no cuentan). */
function calcularNiveles(fuente: string): number[] {
  const sf = ts.createSourceFile('x.tsx', fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const salida: number[] = []
  const visitar = (nodo: ts.Node) => {
    if (ts.isJsxOpeningElement(nodo) || ts.isJsxSelfClosingElement(nodo)) {
      const m = nodo.tagName.getText(sf).match(/^h([1-6])$/)
      if (m) salida.push(Number(m[1]))
    }
    ts.forEachChild(nodo, visitar)
  }
  visitar(sf)
  return salida
}

export const nivelesDeEncabezados = memo(calcularNiveles)

/** El primer salto de nivel (de h2 a h4, por ejemplo) en el orden del código, o `null`. */
export function primerSalto(niveles: number[]): string | null {
  for (let i = 1; i < niveles.length; i++) if (niveles[i] > niveles[i - 1] + 1) return `h${niveles[i - 1]} → h${niveles[i]}`
  return null
}

/** Los niveles presentes forman una escalera sin huecos desde h1 (`[1,2,3]` sí; `[2,3]` o `[1,3]` no). */
export function escaleraContigua(niveles: number[]): boolean {
  const set = [...new Set(niveles)].sort((a, b) => a - b)
  return set.length === 0 || (set[0] === 1 && set.every((n, i) => i === 0 || n === set[i - 1] + 1))
}

function recorrer(dir: string, nombre: RegExp, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) recorrer(ruta, nombre, salida)
    else if (nombre.test(n)) salida.push(ruta)
  }
  return salida
}

function leerImportados(ruta: string): string[] {
  const salida: string[] = []
  const sf = ts.createSourceFile(ruta, leerFuente(ruta, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier)) continue
    const esp = s.moduleSpecifier.text
    const base = esp.startsWith('@/') ? join(RAIZ, esp.slice(2)) : esp.startsWith('.') ? join(dirname(ruta), esp) : null
    if (!base || !/^(app|components)\//.test(rel(base))) continue
    for (const c of [`${base}.tsx`, join(base, 'index.tsx')]) if (existsSync(c)) salida.push(c)
  }
  return salida
}

const importados = memo(leerImportados)

/** Lo que importa la rama alternativa de un layout (otro marco que se dibuja en lugar de éste): ver tests/landmarks.test.ts. */
const RAMA_ALTERNATIVA = new Set(['app/(publica)/layout.tsx -> app/(entrada)/layout.tsx'])

function cierre(inicio: string[]): string[] {
  const vistos = new Set<string>()
  const pendientes = [...inicio]
  while (pendientes.length) {
    const ruta = pendientes.pop()!
    if (vistos.has(ruta) || /\.test\.tsx$/.test(ruta)) continue
    vistos.add(ruta)
    pendientes.push(...importados(ruta).filter((i) => !RAMA_ALTERNATIVA.has(`${rel(ruta)} -> ${rel(i)}`)))
  }
  return [...vistos]
}

const paginas = recorrer(APP, /^page\.tsx$/)

function layoutsDe(pagina: string): string[] {
  const salida: string[] = []
  let dir = dirname(pagina)
  while (dir.startsWith(APP)) {
    const l = join(dir, 'layout.tsx')
    if (existsSync(l)) salida.unshift(l)
    if (dir === APP) break
    dir = dirname(dir)
  }
  return salida
}

const textoDe = memo((a: string) => leerFuente(a, 'utf8'))
const nivelesDe = (archivos: string[]) => archivos.flatMap((a) => nivelesDeEncabezados(textoDe(a)))

/** Pantallas que solo redirigen: no dibujan nada, no necesitan <h1>. */
const SOLO_REDIRIGEN: Record<string, string> = {
  'app/(app)/tips/page.tsx': 'Redirige a la pestaña «tips» de Mi progreso.',
  'app/(entrada)/sign-up/[[...sign-up]]/page.tsx': 'Redirige a /sign-in: con Google no hay alta aparte.',
}

/**
 * Pantallas con más de un <h1> en el árbol estático, con la cantidad exacta y el motivo. En pantalla nunca hay más de uno a la vez:
 * son estados que se excluyen entre sí (carga / error / éxito, pasos de un selector) o un componente que elige su nivel por prop.
 */
const H1_ALTERNATIVOS: Record<string, { n: number; motivo: string }> = {
  'app/(app)/teacher/institucion/seguimiento/page.tsx': { n: 2, motivo: 'BZ3 · El seguimiento real de los cursos de la docente (h1) o, sin cursos o para la admin, el ejemplo de BV6 (h1 del ejemplo).' },
  'app/(app)/teacher/institucion/unirse/[token]/page.tsx': { n: 2, motivo: 'CW7 · La invitación: «Te invitaron a…» (h1) hasta que se acepta; al sumarse ese h1 se reemplaza por el aviso «Ya integrás…» (h1); y, con un link inválido, el h1 del `EstadoVacio` («Este link ya no sirve»). Nunca dos a la vez.' },
  'app/(portal)/i/[slug]/c/[token]/page.tsx': { n: 4, motivo: 'BZ2 · El link de un curso: «Guardá tu progreso con Google para sumarte» (sin cuenta), el curso propio de la docente, «Sumarte a…» (con cuenta) o, BZ5, el curso en el que ya está; uno por estado.' },
  'app/(app)/autodidacta/[id]/page.tsx': { n: 7, motivo: 'LS458 · La materia (h1) o, si no existe o no es suya, la página de «no encontrado»; CL1 · y la capa «Tenés un cuestionario empezado», modal sobre la materia inerte; CM1 · y la capa «Tenés un trabajo práctico empezado», igual (nunca a la vez que la de CL1); DD1 · y el trabajo práctico, que tapa la página y lleva su propio h1 en cada etapa (error, devolución, consignas): uno por etapa, nunca dos a la vez.' },
  'app/(app)/teacher/alumnos/[userId]/page.tsx': { n: 2, motivo: 'La ficha lleva el h1 (el revisor de la tarea se carga aparte desde LS427) y LS458 · si el alumno no existe o no es suyo, la página de «no encontrado».' },
  'app/(app)/teacher/tareas/[id]/revisar/page.tsx': { n: 2, motivo: 'El revisor (h1 del título) o, si la tarea no existe, la página de «no encontrado».' },
  'app/(aula)/aula/[codigo]/page.tsx': { n: 2, motivo: 'El link de grupo: la tarjeta de entrada (h1) o el error de «grupo no encontrado».' },
  'app/(entrada)/informe/[token]/page.tsx': { n: 2, motivo: 'El informe de la familia o el aviso de «ese link no existe».' },
  'app/(focus)/teacher/grupos/[id]/imprimir/page.tsx': { n: 2, motivo: 'EQB39.3 · El informe para imprimir (h1) o, sin plan pago, el aviso con su «Volver» (h1). Nunca los dos a la vez.' },
  'app/(entrada)/page.tsx': { n: 2, motivo: 'La portada lleva el h1; `TarjetaEntrada` elige h1 o h2 según su prop `nivel` y acá usa h2.' },
  'app/(entrada)/probar/[nivel]/page.tsx': { n: 2, motivo: 'El muestrario: la pregunta o el cierre.' },
  'app/(focus)/teacher/tareas/[id]/imprimir-una/page.tsx': { n: 2, motivo: 'Una hoja u otra (tarea impresa o examen), nunca las dos.' },
  'app/(app)/aulas/page.tsx': { n: 3, motivo: 'La pantalla; EQE6.3 · en su lugar, la vista de un curso propio (docente en «Ver como alumno»); EQC15.4 · y la capa «Tenés un cuestionario empezado», modal sobre la página inerte, al tocar otra práctica.' },
  'app/(app)/autodidacta/page.tsx': { n: 2, motivo: 'La pantalla; EQC15.4 · y la capa «Tenés un cuestionario empezado», modal sobre la página inerte, al tocar otra práctica (desde «Repasar hoy»).' },
  'app/(app)/history/page.tsx': { n: 5, motivo: 'Uno por estado: el invitado (en la página), el alumno con cuenta, y en `sin-sesion.tsx` el aviso sin sesión y (EQD3.1) el de sin conexión; EQC15.4 · y la capa «Tenés un cuestionario empezado», modal sobre la página inerte, al tocar otra práctica.' },
  'app/(app)/teacher/alumnos/invitacion/[id]/page.tsx': { n: 2, motivo: 'Invitación usada o vigente (el revisor de la tarea se carga aparte desde LS427).' },
  'app/(app)/teacher/diagnosticos/cargar/[quizId]/page.tsx': { n: 3, motivo: 'La hoja o la pantalla de carga, o el «no encontrado».' },
  'app/(entrada)/avisos-mail/baja/page.tsx': { n: 3, motivo: 'Link vencido, sin avisos o el resultado de la baja: uno por estado.' },
  'app/(focus)/teacher/diagnosticos/imprimir/[quizId]/page.tsx': { n: 3, motivo: 'La hoja, la pantalla de carga o el «no encontrado».' },
  'app/(publica)/preparar/page.tsx': { n: 3, motivo: 'La lista, o la página de un programa (activo o link inactivo).' },
  'app/(app)/teacher/page.tsx': { n: 5, motivo: 'El panel dibuja el h1 de Hoy (oculto a la vista) y el de Grupos, según la sección; los esqueletos de carga suman tres más (Hoy, Alumnos, Tareas). Nunca se ve más de uno.' },
  'app/(app)/practicar/page.tsx': { n: 9, motivo: 'El selector tiene un h1 por paso (7), el borrador otro y DD1 · la espera del cuestionario (`loading-screen`) un h1 más: un solo paso a la vez.' },
}

describe('LS418 · los contadores (autotest)', () => {
  it('leen los niveles de los encabezados del JSX real', () => {
    expect(nivelesDeEncabezados('const A = () => <><h1>a</h1><h2>b</h2><h3 /></>')).toEqual([1, 2, 3])
    expect(nivelesDeEncabezados('// <h1>\nconst A = () => <div>{"<h2>"}</div>')).toEqual([])
  })
  it('detectan saltos y huecos', () => {
    expect(primerSalto([1, 2, 3, 2, 3])).toBeNull()
    expect(primerSalto([1, 2, 4])).toBe('h2 → h4')
    expect(escaleraContigua([1, 2, 3, 2])).toBe(true)
    expect(escaleraContigua([2, 3])).toBe(false)
    expect(escaleraContigua([1, 3])).toBe(false)
  })
})

describe('LS418 · cada pantalla tiene su <h1>', () => {
  for (const pagina of paginas.filter((p) => !(rel(p) in SOLO_REDIRIGEN))) {
    it(`${rel(pagina)}: tiene al menos un <h1> y los niveles forman una escalera sin huecos`, () => {
      const niveles = nivelesDe(cierre([...layoutsDe(pagina), pagina]))
      expect(niveles, 'sin encabezados').not.toEqual([])
      expect(niveles.filter((n) => n === 1).length, 'sin <h1>').toBeGreaterThan(0)
      expect(escaleraContigua(niveles), `niveles ${[...new Set(niveles)].sort().join(',')}: falta uno en el medio`).toBe(true)
    })
  }

  it('las que solo redirigen existen, redirigen y no dibujan encabezados (sin sobrantes)', () => {
    for (const ruta of Object.keys(SOLO_REDIRIGEN)) {
      expect(existsSync(join(RAIZ, ruta)), `${ruta} ya no existe`).toBe(true)
      const f = leer(ruta)
      expect(f, `${ruta} ya no redirige: sacala de la lista`).toMatch(/\bredirect\(/)
      expect(nivelesDeEncabezados(f)).toEqual([])
    }
  })
})

describe('LS418 · un solo <h1> por pantalla', () => {
  for (const pagina of paginas.filter((p) => !(rel(p) in SOLO_REDIRIGEN))) {
    const clave = rel(pagina)
    it(`${clave}: ${clave in H1_ALTERNATIVOS ? `${H1_ALTERNATIVOS[clave].n} en el árbol estático (estados alternativos)` : 'un <h1>'}`, () => {
      const cuantos = nivelesDe(cierre([...layoutsDe(pagina), pagina])).filter((n) => n === 1).length
      expect(cuantos, clave in H1_ALTERNATIVOS ? `cambió la cantidad: revisá «${H1_ALTERNATIVOS[clave].motivo}»` : 'más de un <h1>: si son estados que se excluyen, agregala a H1_ALTERNATIVOS con el motivo').toBe(clave in H1_ALTERNATIVOS ? H1_ALTERNATIVOS[clave].n : 1)
    })
  }

  it('la lista de pantallas con varios <h1> no tiene sobrantes', () => {
    for (const ruta of Object.keys(H1_ALTERNATIVOS)) expect(paginas.map(rel), `${ruta} ya no existe`).toContain(ruta)
  })
})

describe('LS418 · los niveles no saltan dentro de un archivo', () => {
  it('ningún archivo de app/ ni components/ pasa de un encabezado al de dos niveles más hondo', () => {
    const saltos: string[] = []
    for (const archivo of [...recorrer(APP, /\.tsx$/), ...recorrer(join(RAIZ, 'components'), /\.tsx$/)]) {
      if (/\.test\.tsx$/.test(archivo) || rel(archivo).startsWith('components/ui/')) continue
      const salto = primerSalto(nivelesDeEncabezados(leerFuente(archivo, 'utf8')))
      if (salto) saltos.push(`${rel(archivo)}: ${salto}`)
    }
    expect(saltos).toEqual([])
  })
})

describe('LS418 · «Saltar al contenido» en todos los marcos', () => {
  const marcos: [string, string][] = [
    ['el caparazón', 'components/caparazon/caparazon.tsx'],
    ['el marco de entrada', 'components/entrada/marco-de-entrada.tsx'],
    ['/admin', 'app/admin/layout.tsx'],
    ['las hojas de (focus)', 'app/(focus)/layout.tsx'],
  ]

  it('el componente apunta a #contenido, se oculta hasta recibir el foco y sale de NAVEGACION.saltar', () => {
    const f = leer('components/sistema/saltar-al-contenido.tsx')
    expect(f).toContain('href="#contenido"')
    expect(f).toContain('NAVEGACION.saltar')
    expect(f).toContain('sr-only')
    expect(f).toContain('focus:not-sr-only')
    expect(f).toContain('print:hidden')
    expect(NAVEGACION.saltar).toBe('Saltar al contenido')
  })

  for (const [nombre, ruta] of marcos) {
    it(`${nombre} monta <SaltarAlContenido /> antes que nada enfocable, y tiene su #contenido`, () => {
      const f = leer(ruta)
      expect(f).toContain('<SaltarAlContenido />')
      const salto = f.indexOf('<SaltarAlContenido />')
      // Nada enfocable antes: ningún enlace, botón, campo ni componente de barra anterior en el JSX del marco.
      const antes = f.slice(f.indexOf('return ('), salto)
      expect(antes, `${ruta}: algo enfocable antes del salto`).not.toMatch(/<(a|button|input|select|textarea|Link|Boton|BotonModo|NavAdmin)\b/)
      expect(f).toMatch(/id="contenido"/)
    })
  }

  it('ningún otro archivo escribe su propio enlace «#contenido» a mano', () => {
    const otros = [...recorrer(APP, /\.tsx$/), ...recorrer(join(RAIZ, 'components'), /\.tsx$/)]
      .filter((a) => !/\.test\.tsx$/.test(a) && rel(a) !== 'components/sistema/saltar-al-contenido.tsx')
      .filter((a) => /href="#contenido"/.test(leerFuente(a, 'utf8')))
      .map(rel)
    expect(otros).toEqual([])
  })
})
