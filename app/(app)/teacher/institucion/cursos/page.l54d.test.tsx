import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'

/** L54 (C663) · La página le dice a la lista si la coordinación ve totales (la llave MAESTRIA_COORDINACION_TOTALES_LINK). */
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [], cursosCerradosDeLaDocente: async () => [], programasParaCurso: async () => [], sugerenciasDeMisCursos: async () => new Map() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc' }) }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: async () => ({ id: 1, nombre: 'Instituto eqa', rol: 'docente' }) }))
vi.mock('@/lib/institucion-anterior-server', () => ({ institucionDeLaQueSalio: async () => null }))
vi.mock('@/lib/materia-del-programa-server', () => ({ programasConPuenteAArmar: async () => [] }))
vi.mock('@/components/institucion/cursos-docente', () => ({ CursosDocente: () => null }))

import { CursosDocente } from '@/components/institucion/cursos-docente'
import Pagina from './page'

const propsDeLaLista = async () => {
  const arbol = (await Pagina()) as ReactElement<{ children: ReactNode }>
  const lista = (arbol.props.children as ReactElement[]).find((h) => h?.type === CursosDocente)
  return lista!.props as { coordinacionVeTotales: boolean }
}
afterEach(() => vi.unstubAllEnvs())

describe('/teacher/institucion/cursos · totales de la coordinación', () => {
  it.each([['1', true], ['', false]])('con la llave en «%s»', async (llave, ve) => {
    vi.stubEnv('MAESTRIA_COORDINACION_TOTALES_LINK', llave)
    expect((await propsDeLaLista()).coordinacionVeTotales).toBe(ve)
  })
})
