// @vitest-environment jsdom
/**
 * LS463 · Estados de carga por sección. (1) Todo segmento async de `app/(app)` (página o layout) queda cubierto por un `loading.tsx`
 * propio o de una carpeta de arriba, y el que lo cubre dice qué carga: no el genérico «Cargando la pantalla…», salvo una excepción
 * con motivo. (2) Las otras secciones con lecturas en el servidor (link de grupo, informe de la familia, hojas para imprimir) tienen
 * el suyo. (3) Cada uno de los nuevos se dibuja con una región de estado `aria-busy` y su nombre.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CARGANDO } from '@/lib/textos'
import CargandoMisTareas from '@/app/(app)/aulas/loading'
import CargandoCuenta from '@/app/(app)/cuenta/loading'
import CargandoPractica from '@/app/(app)/practicar/loading'
import CargandoGrupoPorLink from '@/app/(aula)/aula/[codigo]/loading'
import CargandoInforme from '@/app/(entrada)/informe/[token]/loading'
import CargandoParaImprimir from '@/app/(focus)/teacher/loading'

afterEach(cleanup)

const RAIZ = join(__dirname, '..')
const SECCION = 'app/(app)'
const rel = (r: string) => relative(RAIZ, r).split(sep).join('/')

function archivos(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/^(page|layout)\.tsx$/.test(n)) salida.push(rel(ruta))
  }
  return salida
}

/** El `loading.tsx` que cubre a este archivo: el de su carpeta o el de la carpeta de arriba más cercana (hasta la sección). */
function cargandoQueLoCubre(archivo: string): string | null {
  let dir = dirname(archivo)
  for (;;) {
    if (existsSync(join(RAIZ, dir, 'loading.tsx'))) return `${dir}/loading.tsx`
    if (dir === SECCION || dir === 'app' || dir === '.') return null
    dir = dirname(dir)
  }
}

const esAsincrono = (archivo: string) => /export default async function/.test(readFileSync(join(RAIZ, archivo), 'utf8'))

/** Los que quedan con el esqueleto genérico (CARGANDO.pantalla), cada uno con su motivo. */
const CON_EL_GENERICO: Record<string, string> = {
  'app/(app)/reportes/[id]/page.tsx': 'Lee una sola fila por id: no hay una espera que nombrar mejor que «la pantalla».',
}

/** Los layouts async no los cubre el `loading.tsx` de su propia carpeta (Next lo pone adentro del layout). */
const LAYOUTS_SIN_CARGANDO: Record<string, string> = {
  'app/(app)/layout.tsx': 'Lee la sesión y la modalidad (cookies y un dato por usuario) antes de dibujar el marco; no hay un marco afuera donde poner un esqueleto.',
}

describe('LS463 · cada segmento async de (app) tiene su estado de carga', () => {
  const asincronos = archivos(join(RAIZ, SECCION)).filter(esAsincrono)

  it('hay segmentos async (el recorrido encuentra algo)', () => {
    expect(asincronos.length).toBeGreaterThan(10)
  })

  for (const archivo of asincronos) {
    it(`${archivo}: cubierto por un loading.tsx que dice qué carga`, () => {
      if (archivo in LAYOUTS_SIN_CARGANDO) return
      const cubre = cargandoQueLoCubre(archivo)
      expect(cubre, `${archivo} no tiene loading.tsx ni arriba`).not.toBeNull()
      const fuente = readFileSync(join(RAIZ, cubre!), 'utf8')
      expect(fuente).toMatch(/etiqueta=\{CARGANDO\.\w+\}/)
      if (!(archivo in CON_EL_GENERICO)) expect(fuente, `${archivo} cae en el esqueleto genérico (${cubre}): hace falta uno propio o una excepción con motivo`).not.toContain('CARGANDO.pantalla')
    })
  }

  it('las excepciones tienen motivo y siguen siendo ciertas (el archivo existe, es async, y el layout/ la página no tiene uno propio)', () => {
    for (const [archivo, motivo] of [...Object.entries(CON_EL_GENERICO), ...Object.entries(LAYOUTS_SIN_CARGANDO)]) {
      expect(motivo.length, archivo).toBeGreaterThan(20)
      expect(existsSync(join(RAIZ, archivo)), archivo).toBe(true)
      expect(esAsincrono(archivo), `${archivo} ya no es async: se saca de la lista`).toBe(true)
    }
    for (const archivo of Object.keys(CON_EL_GENERICO)) {
      expect(readFileSync(join(RAIZ, cargandoQueLoCubre(archivo)!), 'utf8'), `${archivo} ya tiene uno propio: se saca de la lista`).toContain('CARGANDO.pantalla')
    }
  })
})

describe('LS463 · las otras secciones con lecturas en el servidor', () => {
  for (const [ruta, clave] of [
    ['app/(aula)/aula/[codigo]', 'grupoPorLink'],
    ['app/(entrada)/informe/[token]', 'informe'],
    ['app/(focus)/teacher', 'paraImprimir'],
  ] as const) {
    it(`${ruta}/loading.tsx usa CARGANDO.${clave}`, () => {
      expect(readFileSync(join(RAIZ, ruta, 'loading.tsx'), 'utf8')).toContain(`CARGANDO.${clave}`)
    })
  }
})

describe('LS463 · los loading.tsx nuevos se dibujan con su nombre y aria-busy', () => {
  const casos = [
    ['Mis tareas del alumno', CargandoMisTareas, CARGANDO.tareasDelAlumno],
    ['la cuenta', CargandoCuenta, CARGANDO.cuenta],
    ['la práctica', CargandoPractica, CARGANDO.practica],
    ['el link de un grupo', CargandoGrupoPorLink, CARGANDO.grupoPorLink],
    ['el informe de la familia', CargandoInforme, CARGANDO.informe],
    ['las hojas para imprimir', CargandoParaImprimir, CARGANDO.paraImprimir],
  ] as const
  for (const [nombre, Pantalla, texto] of casos) {
    it(`${nombre}: región de estado «${texto}»`, () => {
      render(<Pantalla />)
      const region = screen.getByRole('status')
      expect(region.getAttribute('aria-busy')).toBe('true')
      expect(region.textContent).toContain(texto)
    })
  }
})
