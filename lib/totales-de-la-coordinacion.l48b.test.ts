/**
 * L48-4 (I3) · En los totales de la coordinación entra solo quien aceptó el texto nuevo. Tres alumnos sobre una base en memoria: cada
 * uno marca la casilla por la función real, y la lectura de totales filtra con las versiones que ELLA manda a la base.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Alumno = { version: string | null; compartir: boolean }
const base = vi.hoisted(() => ({ alumnos: new Map<string, { version: string | null; compartir: boolean }>(), umbral: 0 }))

vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?')
    if (texto.includes('UPDATE teacher_programs /* curso-destinatario */')) {
      // La versión que se escribe es la última que la sentencia pone en el CASE antes del WHERE (la de un curso sin coordinación).
      const enElSet = partes.findIndex((p) => p.includes('WHERE id ='))
      const userId = valores[enElSet + 1] as string
      base.alumnos.set(userId, { compartir: valores[0] as boolean, version: valores[enElSet - 1] as string })
      return [{ compartir_con_profe: valores[0], compartido_en: new Date(), retirado_en: null }]
    }
    if (texto.includes('FROM cursos_institucion c')) {
      const version = valores[partes.findIndex((p) => p.includes('t.consentimiento_version = '))]
      base.umbral = valores[partes.findIndex((p) => p.includes('HAVING COUNT(DISTINCT t.user_id) >= '))] as number
      const entran = [...base.alumnos.values()].filter((a) => a.compartir && a.version === version).length
      return [{ abiertos: 1, cursos: 3, alumnos: entran >= base.umbral ? entran : null, practicas: null, promedio: null }]
    }
    return []
  },
}))
vi.mock('@/lib/cursos-institucion', async (original) => ({ ...(await original<typeof import('./cursos-institucion')>()), cursosActivos: () => true }))
vi.mock('@/lib/instituciones-server', async (original) => ({
  ...(await original<typeof import('./instituciones-server')>()),
  miInstitucion: async () => ({ id: 7, nombre: 'X', rol: 'coordinacion' }),
}))
vi.mock('@/lib/cursos-institucion-server', async (original) => ({ ...(await original<typeof import('./cursos-institucion-server')>()), cursosDisponibles: async () => true }))

import { CONSENTIMIENTO_CURSO_VERSION, CONSENTIMIENTO_CURSO_VERSION_TOTALES } from './cursos-institucion'
import * as cursos from './cursos-institucion-server'
import { totalesDeLink } from './instituciones-totales-link-server'
import { CURSOS_INSTITUTO } from './textos'

const marcar = async (quien: string, conLaVariable: boolean) => {
  vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', conLaVariable ? '1' : '')
  await cursos.cambiarConsentimientoDelCurso(quien, 1, true, conLaVariable ? CONSENTIMIENTO_CURSO_VERSION_TOTALES : CONSENTIMIENTO_CURSO_VERSION)
}
const entran = () => [...base.alumnos.values()].filter((a: Alumno) => a.version === CONSENTIMIENTO_CURSO_VERSION_TOTALES).length

beforeEach(() => base.alumnos.clear())
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('L48-4 · solo quien aceptó el texto nuevo', () => {
  async function losTres() {
    await marcar('viejo', false)
    await marcar('nuevo', true)
    base.alumnos.set('sin-aceptar', { compartir: false, version: null })
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', '1')
  }

  it('el texto viejo se guarda con su versión y el nuevo con la suya', async () => {
    await losTres()
    expect(base.alumnos.get('viejo')!.version).toBe(CONSENTIMIENTO_CURSO_VERSION)
    expect(base.alumnos.get('nuevo')!.version).toBe(CONSENTIMIENTO_CURSO_VERSION_TOTALES)
    expect(entran()).toBe(1)
  })

  it('con uno solo el curso no llega al mínimo: la coordinación ve cuántos cursos hay abiertos y ningún otro número', async () => {
    await losTres()
    expect(await totalesDeLink('coord')).toEqual({ abiertos: 1, alumnos: null, practicas: null, promedio: null })
    expect(base.umbral).toBe(5)
  })

  it('con cinco del texto nuevo cuenta cinco: ni el del viejo ni el que no aceptó', async () => {
    await losTres()
    for (const quien of ['n2', 'n3', 'n4', 'n5']) await marcar(quien, true)
    expect(base.alumnos.size).toBe(7)
    expect((await totalesDeLink('coord'))!.alumnos).toBe(5)
  })
})

describe('L48-3 (I2) · los textos de H5 quedaron aprobados', () => {
  it('ninguno sigue marcado como Borrador de H5', async () => {
    const { readFileSync } = await import('node:fs')
    const fuente = readFileSync('lib/textos.ts', 'utf8')
    // El bloque `totalesDeLink` (títulos de los totales) lo aprobó el consejo junto con I2: son rótulos de la sección.
    expect(fuente.match(/Borrador L40 \(H5/g)).toBeNull()
    expect(fuente.match(/Aprobado I2 \(29\/12\)/g)).toHaveLength(5)
    expect(CURSOS_INSTITUTO.consentimiento.textoConTotales('Ana', 'X')).toContain('ve solo totales')
  })
})
