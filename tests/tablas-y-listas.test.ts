/**
 * LS422 · Tablas y listas accesibles, con el compilador de TypeScript sobre el JSX real de `app/` y `components/` (menos `ui/`):
 *  - toda <table> tiene nombre (un <caption>, que puede ser `sr-only`, o `aria-label`/`aria-labelledby`) y al menos un <th>;
 *  - todo <th> lleva `scope` ("col" o "row") y, si ordena (tiene un botón o `onClick`), `aria-sort`;
 *  - en el cuerpo, la primera celda de cada fila es un <th scope="row"> si nombra la fila; las tablas cuya primera celda es un dato
 *    (una fecha, un número) figuran en una lista con motivo;
 *  - toda <ul>/<ol> sin viñetas visibles lleva `role="list"` explícito: Tailwind pone `list-style: none` y Safari/VoiceOver, con eso,
 *    deja de anunciarla como lista.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..')
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')

function recorrer(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) recorrer(ruta, salida)
    else if (/\.tsx$/.test(n) && !/\.test\.tsx$/.test(n)) salida.push(ruta)
  }
  return salida
}

const archivos = [...recorrer(join(RAIZ, 'app')), ...recorrer(join(RAIZ, 'components'))].filter((r) => !rel(r).startsWith('components/ui/'))

type Hallazgo = { archivo: string; linea: number; detalle: string }

/** Tablas sin nombre, `th` sin `scope`, `th` que ordenan sin `aria-sort`, filas con una primera celda `td`, y listas sin rol. */
export function revisar(fuente: string, archivo = 'x.tsx') {
  const sf = ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const sinNombre: Hallazgo[] = []
  const thSinScope: Hallazgo[] = []
  const ordenaSinSort: Hallazgo[] = []
  const primeraCeldaTd: Hallazgo[] = []
  const sinTh: Hallazgo[] = []
  const listasSinRol: Hallazgo[] = []
  const tag = (n: ts.Node) => (ts.isJsxElement(n) ? n.openingElement.tagName.getText(sf) : ts.isJsxSelfClosingElement(n) ? n.tagName.getText(sf) : '')
  const atributos = (n: ts.Node) => (ts.isJsxElement(n) ? n.openingElement : (n as ts.JsxSelfClosingElement)).attributes.properties.filter(ts.isJsxAttribute)
  const tiene = (n: ts.Node, nombre: string) => atributos(n).some((a) => a.name.getText(sf) === nombre)
  const clase = (n: ts.Node) => atributos(n).find((a) => a.name.getText(sf) === 'className')?.initializer?.getText(sf) ?? ''
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1
  const hallazgo = (n: ts.Node, detalle: string): Hallazgo => ({ archivo, linea: linea(n), detalle })

  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const t = tag(n)
      if (t === 'table' && ts.isJsxElement(n)) {
        let caption = false
        let ths = 0
        const dentro = (m: ts.Node) => {
          if (ts.isJsxElement(m) && tag(m) === 'caption') caption = true
          if ((ts.isJsxElement(m) || ts.isJsxSelfClosingElement(m)) && tag(m) === 'th') ths++
          if (ts.isJsxElement(m) && tag(m) === 'tr') {
            const celdas = m.children.filter((c) => (ts.isJsxElement(c) || ts.isJsxSelfClosingElement(c)) && /^(td|th)$/.test(tag(c)))
            if (celdas[0] && tag(celdas[0]) === 'td') primeraCeldaTd.push(hallazgo(m, 'la primera celda de la fila es un <td>'))
          }
          ts.forEachChild(m, dentro)
        }
        dentro(n)
        if (!caption && !tiene(n, 'aria-label') && !tiene(n, 'aria-labelledby')) sinNombre.push(hallazgo(n, 'tabla sin <caption> ni aria-label'))
        if (ths === 0) sinTh.push(hallazgo(n, 'tabla sin <th>: ¿se usa para maquetar?'))
      }
      if (t === 'th') {
        if (!tiene(n, 'scope')) thSinScope.push(hallazgo(n, '<th> sin scope'))
        // Un <th scope="row"> con un botón adentro (abrir al alumno) no ordena: ordenan los encabezados de columna.
        const esFila = atributos(n).some((a) => a.name.getText(sf) === 'scope' && a.initializer?.getText(sf) === '"row"')
        const ordena = !esFila && ts.isJsxElement(n) && (n.children.some((c) => ts.isJsxElement(c) && tag(c) === 'button') || tiene(n, 'onClick'))
        if (ordena && !tiene(n, 'aria-sort')) ordenaSinSort.push(hallazgo(n, '<th> que ordena sin aria-sort'))
      }
      if ((t === 'ul' || t === 'ol') && !tiene(n, 'role') && !/list-(disc|decimal)/.test(clase(n))) listasSinRol.push(hallazgo(n, `<${t}> sin role="list"`))
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return { sinNombre, thSinScope, ordenaSinSort, primeraCeldaTd, sinTh, listasSinRol }
}

/** Tablas cuya primera celda de cada fila es un dato y no el nombre de la fila (por eso es `<td>`), con el motivo. */
const PRIMERA_CELDA_DATO: Record<string, string> = {
  'components/docente/ficha-alumno.tsx': 'La primera columna es la fecha del intento: es un dato más, no nombra la fila.',
  'components/docente/grupo/planilla-de-tarea.tsx': 'Las filas de resumen (promedio, entregadas) llevan su rótulo en un <td> combinado; las filas de alumnos usan <th scope="row">.',
  'components/docente/grupo/planilla-del-grupo.tsx': 'La fila de totales lleva su rótulo en un <td>; las filas de alumnos usan <th scope="row">.',
  'app/admin/salud/page.tsx': 'Filas de «sin dato» con una celda combinada; las demás usan <th scope="row">.',
  'components/admin/gasto-anuncios.tsx': 'La primera columna es la semana en un <td> con un enlace de edición; el resto lee la fila por encabezados de columna.',
}

describe('LS422 · el lector de la guardia (autotest)', () => {
  it('encuentra tablas sin nombre, th sin scope y th que ordenan sin aria-sort', () => {
    const r = revisar('const A = () => <table><thead><tr><th>a</th><th><button>b</button></th></tr></thead><tbody><tr><td>x</td></tr></tbody></table>')
    expect(r.sinNombre).toHaveLength(1)
    expect(r.thSinScope).toHaveLength(2)
    expect(r.ordenaSinSort).toHaveLength(1)
    expect(r.primeraCeldaTd).toHaveLength(1)
  })
  it('deja pasar una tabla bien armada', () => {
    const r = revisar('const A = () => <table><caption className="sr-only">t</caption><thead><tr><th scope="col" aria-sort="none"><button>b</button></th></tr></thead><tbody><tr><th scope="row">f</th></tr></tbody></table>')
    expect(r.sinNombre).toEqual([])
    expect(r.thSinScope).toEqual([])
    expect(r.ordenaSinSort).toEqual([])
    expect(r.primeraCeldaTd).toEqual([])
  })
  it('exige role="list" en ul/ol sin viñetas y lo deja pasar con viñetas', () => {
    expect(revisar('const A = () => <ul className="flex"><li /></ul>').listasSinRol).toHaveLength(1)
    expect(revisar('const A = () => <ul role="list"><li /></ul>').listasSinRol).toEqual([])
    expect(revisar('const A = () => <ul className="list-disc pl-5"><li /></ul>').listasSinRol).toEqual([])
    expect(revisar('const A = () => <ol className="list-decimal"><li /></ol>').listasSinRol).toEqual([])
  })
})

const todo = archivos.map((a) => ({ a: rel(a), r: revisar(readFileSync(a, 'utf8'), rel(a)) }))
const juntar = (clave: keyof ReturnType<typeof revisar>) => todo.flatMap((x) => x.r[clave].map((h) => `${h.archivo}:${h.linea} ${h.detalle}`))

describe('LS422 · tablas', () => {
  it('toda <table> tiene nombre', () => expect(juntar('sinNombre')).toEqual([]))
  it('toda <table> tiene encabezados <th> (no se usa para maquetar)', () => expect(juntar('sinTh')).toEqual([]))
  it('todo <th> lleva scope', () => expect(juntar('thSinScope')).toEqual([]))
  it('todo <th> que ordena lleva aria-sort', () => expect(juntar('ordenaSinSort')).toEqual([]))

  it('la primera celda de cada fila nombra la fila (<th scope="row">), salvo las tablas de la lista', () => {
    const fuera = todo.filter((x) => x.r.primeraCeldaTd.length > 0 && !(x.a in PRIMERA_CELDA_DATO)).map((x) => `${x.a}: ${x.r.primeraCeldaTd.length} fila(s)`)
    expect(fuera).toEqual([])
  })

  it('la lista de tablas con primera celda de dato no tiene sobrantes', () => {
    for (const ruta of Object.keys(PRIMERA_CELDA_DATO)) {
      const x = todo.find((t) => t.a === ruta)
      expect(x, `${ruta} ya no existe`).toBeTruthy()
      expect(x!.r.primeraCeldaTd.length, `${ruta} ya no tiene filas con <td> primero: sacala de la lista`).toBeGreaterThan(0)
    }
  })

  it('el encabezado que ordena de la planilla del grupo anuncia el orden (aria-sort)', () => {
    expect(readFileSync(join(RAIZ, 'components/docente/grupo/controles-de-planilla.tsx'), 'utf8')).toMatch(/<th scope="col" aria-sort=\{orden\}/)
  })
})

describe('LS422 · listas', () => {
  it('toda <ul>/<ol> sin viñetas visibles lleva role="list" explícito', () => expect(juntar('listasSinRol')).toEqual([]))

  it('las listas de tarjetas con nombre (Mis materias, Mis alumnos, Mis tareas, Mis grupos, Mis aulas, avisos) son <ul role="list">', () => {
    const conLista: [string, number][] = [
      ['components/docente/mis-materias.tsx', 2],
      ['components/docente/mis-alumnos.tsx', 1],
      ['components/docente/mis-tareas.tsx', 2],
      ['components/docente/mis-grupos.tsx', 1],
      ['components/alumno/mis-aulas.tsx', 1],
      ['components/alumno/tareas-cerradas.tsx', 2],
      ['components/sistema/campanita.tsx', 1],
    ]
    for (const [ruta, minimo] of conLista) {
      const cuantas = (readFileSync(join(RAIZ, ruta), 'utf8').match(/<ul role="list"/g) ?? []).length
      expect(cuantas, `${ruta}: esperaba al menos ${minimo} <ul role="list">`).toBeGreaterThanOrEqual(minimo)
    }
  })
})
