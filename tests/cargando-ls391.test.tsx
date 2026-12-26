// @vitest-environment jsdom
/**
 * LS391 · (1) cada loading.tsx de las pantallas del docente se dibuja con su nombre accesible; (2) ningún «Cargando…» pelado: todo
 * texto de carga dice qué se carga, y los textos viven en lib/textos.ts.
 */
import { readdirSync, statSync } from 'node:fs'
import { join, sep } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CARGANDO } from '@/lib/textos'
import { leerFuente } from './lib/fuente'
import CargandoBanco from '@/app/(app)/teacher/banco/loading'
import CargandoTarea from '@/app/(app)/teacher/tareas/[id]/loading'
import CargandoCorrecciones from '@/app/(app)/teacher/correcciones/loading'
import CargandoInstitucion from '@/app/(app)/teacher/institucion/loading'
import CargandoCalendario from '@/app/(app)/teacher/calendario/loading'
import CargandoGrupo from '@/app/(app)/teacher/grupos/[id]/loading'
import CargandoFicha from '@/app/(app)/teacher/alumnos/[userId]/loading'

const RAIZ = join(__dirname, '..')

describe('LS391 · loading.tsx del docente', () => {
  const casos = [
    ['banco', CargandoBanco, CARGANDO.banco],
    ['tarea', CargandoTarea, CARGANDO.tarea],
    ['correcciones', CargandoCorrecciones, CARGANDO.correcciones],
    ['institución', CargandoInstitucion, CARGANDO.institucion],
    ['calendario', CargandoCalendario, CARGANDO.calendario],
    ['grupo', CargandoGrupo, CARGANDO.seguimiento],
    ['ficha del alumno', CargandoFicha, CARGANDO.ficha],
  ] as const
  for (const [nombre, Pantalla, texto] of casos) {
    it(`${nombre}: una región de estado con el nombre «${texto}»`, () => {
      render(<Pantalla />)
      const region = screen.getByRole('status')
      expect(region.textContent).toContain(texto)
      expect(texto).toMatch(/^Cargando [a-záéíóúñ]+/)
      expect(texto).not.toMatch(/[Ss]ólo/)
    })
  }
})

function recorrer(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(join(RAIZ, dir))) {
    const ruta = join(dir, n)
    if (statSync(join(RAIZ, ruta)).isDirectory()) {
      if (n === 'node_modules' || n === '.next') continue
      recorrer(ruta, salida)
    } else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(ruta.split(sep).join('/'))
  }
  return salida
}
const recorridas = new Map<string, string[]>()
/** CK4 · Cada carpeta se recorre una sola vez (los tests de abajo piden las mismas tres o cuatro veces). */
function fuentes(dir: string): string[] {
  let lista = recorridas.get(dir)
  if (!lista) recorridas.set(dir, (lista = recorrer(dir)))
  return lista
}

/** Un «Cargando…» (o «Cargando...») solo, como texto entero de un string o de un nodo JSX. */
const PELADO = /(['"`]|>)\s*Cargando(…|\.\.\.)\s*(['"`]|<)/

describe('LS391 · ningún «Cargando…» pelado', () => {
  it('el detector encuentra los pelados y deja pasar los que dicen qué cargan', () => {
    expect(PELADO.test("const t = 'Cargando…'")).toBe(true)
    expect(PELADO.test('<p>Cargando...</p>')).toBe(true)
    expect(PELADO.test("const t = 'Cargando tus alumnos…'")).toBe(false)
    expect(PELADO.test('// «Cargando…» era el texto de antes')).toBe(false)
  })

  it('en app/, components/, lib/ y hooks/ (textos.ts incluido) no queda ninguno', () => {
    const halladas: string[] = []
    for (const dir of ['app', 'components', 'lib', 'hooks']) {
      for (const ruta of fuentes(dir)) {
        leerFuente(join(RAIZ, ruta)).split('\n').forEach((linea, i) => {
          if (PELADO.test(linea.replace(/«Cargando(…|\.\.\.)»/g, ''))) halladas.push(`${ruta}:${i + 1}`)
        })
      }
    }
    expect(halladas, 'dí qué se carga: «Cargando tus alumnos…»').toEqual([])
  })

  it('fuera de lib/textos.ts no hay literales «Cargando …» en la interfaz (salen de CARGANDO / T)', () => {
    const halladas: string[] = []
    for (const dir of ['app', 'components']) {
      for (const ruta of fuentes(dir)) {
        if (ruta.startsWith('components/ui/')) continue
        leerFuente(join(RAIZ, ruta)).split('\n').forEach((linea, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(linea)) return
          if (/(['"`]|>)\s*Cargando\b/.test(linea) && !/includes\(|katex/i.test(linea)) halladas.push(`${ruta}:${i + 1}`)
        })
      }
    }
    expect(halladas).toEqual([])
  })
})

describe('LS396 · ningún texto de interfaz termina en tres puntos', () => {
  /** Un literal («...», '...' o texto de JSX) que termina en tres puntos pegados a una letra. Los spreads no pasan: no hay letra antes. */
  const TRES_PUNTOS = /[A-Za-zÁ-úñ0-9]\.\.\.(['"`]|\s*<|\s*\}\s*<|\s*$)/

  it('el detector encuentra los literales con tres puntos y deja pasar «…» y los spreads', () => {
    expect(TRES_PUNTOS.test("const t = 'Enviando...'")).toBe(true)
    expect(TRES_PUNTOS.test('<span>Generando...</span>')).toBe(true)
    expect(TRES_PUNTOS.test("const t = 'Enviando…'")).toBe(false)
    expect(TRES_PUNTOS.test('const todos = [...a, ...b]')).toBe(false)
    expect(TRES_PUNTOS.test('const { a, ...resto } = obj')).toBe(false)
  })

  it('en app/ y components/ (y en lib/textos.ts) no queda ninguno', () => {
    const halladas: string[] = []
    const rutas = [...fuentes('app'), ...fuentes('components').filter((r) => !r.startsWith('components/ui/')), 'lib/textos.ts']
    for (const ruta of rutas) {
      leerFuente(join(RAIZ, ruta)).split('\n').forEach((linea, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(linea)) return
        if (TRES_PUNTOS.test(linea)) halladas.push(`${ruta}:${i + 1}`)
      })
    }
    expect(halladas, 'usá «…» y sacá el texto a lib/textos.ts (ESPERANDO)').toEqual([])
  })
})
