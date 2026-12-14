import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * LS460 · Las tablas anchas a 390 px no ensanchan la página: cada `<table>` va dentro de `TablaConScroll`
 * (región con nombre, alcanzable con teclado, foco visible, flecha de «hay más»), salvo las de esta lista, con motivo.
 * Y las planillas de alumnos dejan fija la columna del nombre.
 */
const RAIZ = path.resolve(__dirname, '..')
function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta)
  }
  return salida
}
const rel = (r: string) => path.relative(RAIZ, r).split(path.sep).join('/')
const leer = (r: string) => readFileSync(path.join(RAIZ, r), 'utf8')

interface Tabla {
  donde: string
  dentro: boolean
}
interface Mirada {
  tablas: Tabla[]
  sinEtiqueta: number
  desplazablesConTabla: number
}

function mirar(fuente: string, nombre = 'x.tsx'): Mirada {
  const sf = ts.createSourceFile(nombre, fuente, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const m: Mirada = { tablas: [], sinEtiqueta: 0, desplazablesConTabla: 0 }
  const visitar = (n: ts.Node) => {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
      const apertura = ts.isJsxElement(n) ? n.openingElement : n
      const tag = apertura.tagName.getText(sf)
      if (tag === 'table') {
        let p: ts.Node | undefined = n.parent
        let dentro = false
        while (p) {
          if (ts.isJsxElement(p) && p.openingElement.tagName.getText(sf) === 'TablaConScroll') dentro = true
          p = p.parent
        }
        m.tablas.push({ donde: `${nombre}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, dentro })
      }
      if (tag === 'TablaConScroll') {
        const e = apertura.attributes.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText(sf) === 'etiqueta')
        const vacio = !e || (ts.isJsxAttribute(e) && e.initializer && ts.isStringLiteral(e.initializer) && !e.initializer.text.trim())
        if (vacio) m.sinEtiqueta++
      }
      if (tag === 'Desplazable' && ts.isJsxElement(n) && /<table[\s>]/.test(n.getText(sf))) m.desplazablesConTabla++
    }
    ts.forEachChild(n, visitar)
  }
  visitar(sf)
  return m
}

/** Con motivo. Cada entrada tiene que seguir siendo necesaria. */
const SIN_SCROLL: Record<string, string> = {
  'components/docente/grupo/informe-para-imprimir.tsx': 'Es la hoja impresa: en papel no hay scroll; su contenedor propio (overflow-x) es de pantalla y el CSS de impresión lo suelta.',
  'components/docente/calendario-de-examenes.tsx': 'Grilla del mes de 7 columnas de ancho fijo (`table-fixed`, `w-full`): entra en 390 px sin desbordar.',
  'app/(publica)/precios/page.tsx': 'La tabla se ve desde 640 px (`hidden sm:block`); en el celular los planes son una lista de tarjetas.',
}

const POR_ARCHIVO = new Map(
  [...archivos(path.join(RAIZ, 'components')), ...archivos(path.join(RAIZ, 'app'))].map((f) => [rel(f), mirar(readFileSync(f, 'utf8'), rel(f))] as const),
)

describe('LS460 · tablas anchas en el celular', () => {
  it('autotest: el mirador distingue lo que debe', () => {
    expect(mirar('export const a = <TablaConScroll etiqueta="x"><table /></TablaConScroll>').tablas[0].dentro).toBe(true)
    expect(mirar('export const a = <div><table /></div>').tablas[0].dentro).toBe(false)
    expect(mirar('export const a = <TablaConScroll><table /></TablaConScroll>').sinEtiqueta).toBe(1)
    expect(mirar('export const a = <TablaConScroll etiqueta=""><table /></TablaConScroll>').sinEtiqueta).toBe(1)
    expect(mirar('export const a = <TablaConScroll etiqueta={T.x}><table /></TablaConScroll>').sinEtiqueta).toBe(0)
    expect(mirar('export const a = <Desplazable><table /></Desplazable>').desplazablesConTabla).toBe(1)
  })

  it('toda <table> está dentro de TablaConScroll, o en la lista con motivo', () => {
    const sueltas = [...POR_ARCHIVO].flatMap(([a, m]) => (a in SIN_SCROLL ? [] : m.tablas.filter((t) => !t.dentro).map((t) => t.donde)))
    expect(sueltas, `Tabla fuera de TablaConScroll: ${sueltas.join(', ')}`).toEqual([])
  })

  it('la lista de excepciones no tiene sobrantes', () => {
    for (const a of Object.keys(SIN_SCROLL)) {
      const m = POR_ARCHIVO.get(a)
      expect(m && m.tablas.length > 0 && m.tablas.some((t) => !t.dentro), `${a} ya no es una excepción`).toBe(true)
    }
  })

  it('todo TablaConScroll tiene nombre (etiqueta)', () => {
    const sin = [...POR_ARCHIVO].filter(([, m]) => m.sinEtiqueta > 0).map(([a]) => a)
    expect(sin).toEqual([])
  })

  it('ninguna tabla va en un Desplazable pelado: para tablas se usa TablaConScroll', () => {
    const mal = [...POR_ARCHIVO].filter(([, m]) => m.desplazablesConTabla > 0).map(([a]) => a)
    expect(mal).toEqual([])
  })

  it('el inventario ve las tablas de la aplicación', () => {
    const total = [...POR_ARCHIVO.values()].reduce((s, m) => s + m.tablas.length, 0)
    expect(total).toBeGreaterThanOrEqual(20)
  })

  it('las planillas de alumnos dejan fija la columna del nombre', () => {
    expect(leer('components/docente/mis-alumnos.tsx')).toMatch(/<TablaConScroll[^>]*primeraFija/)
    expect(leer('components/institucion/tabla-de-cursos.tsx')).toMatch(/<TablaConScroll[^>]*primeraFija/)
    for (const a of ['components/docente/grupo/planilla-del-grupo.tsx', 'components/docente/grupo/planilla-de-tarea.tsx']) {
      expect(leer(a), a).toContain('C.primeraCelda')
      expect(leer(a), a).toContain('C.esquina')
    }
    const clases = leer('components/docente/grupo/controles-de-planilla.tsx')
    expect(clases).toMatch(/primeraCelda: 'sticky left-0 [^']*bg-superficie-tarjeta'/)
  })

  it('TablaConScroll usa solo tokens: sin hexadecimales, sombras ni degradés', () => {
    const f = leer('components/sistema/tabla-con-scroll.tsx') + leer('components/sistema/desplazable.tsx')
    expect(f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|gradient|shadow-|rgb\(/)
  })
})
