import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))

import { olvidarLa066, vistaDeCoordinacion } from './instituciones-server'

const curso = (id: number, alumnos: number) => ({ id, curso: `C${id}`, materia: 'M', docente: 'D', alumnos: String(alumnos), tareas: '1', entregas: '5', alumnos_con_entrega: String(Math.min(alumnos, 5)) })

function base(cursos: unknown[]) {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
    const t = strings.join('?')
    if (t.includes('to_regclass')) return [{ tabla: 'instituciones' }]
    if (t.includes('JOIN instituciones i ON i.id = m.institucion_id')) return [{ id: 7, nombre: 'X', rol: 'coordinacion' }]
    if (t.includes('FROM classrooms c')) return cursos
    return []
  })
}
const consultaDeTemasPorCurso = () => sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('GROUP BY c.id, ra.topic_name'))

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa066()
  process.env.MAESTRIA_INSTITUCIONES = '1'
})

describe('la consulta de temas por curso', () => {
  it('solo pide los cursos con 5 alumnos o más', async () => {
    base([curso(1, 24), curso(2, 5), curso(3, 4), curso(4, 0)])
    await vistaDeCoordinacion('coord', true) // CG3: «como hoy» es con la llave en true
    const consulta = consultaDeTemasPorCurso()
    expect(consulta).toBeTruthy()
    const ids = consulta!.slice(1).find((v) => Array.isArray(v)) as number[]
    expect(ids).toEqual([1, 2])
  })

  it('sin cursos suficientes ni se ejecuta', async () => {
    base([curso(3, 4), curso(4, 1)])
    await vistaDeCoordinacion('coord')
    expect(consultaDeTemasPorCurso()).toBeUndefined()
  })

  it('sin ningún curso tampoco', async () => {
    base([])
    await vistaDeCoordinacion('coord')
    expect(consultaDeTemasPorCurso()).toBeUndefined()
  })
})

describe('lo que recibe el componente de gestión no trae token ni hash', () => {
  const leer = (...partes: string[]) => readFileSync(join(process.cwd(), ...partes), 'utf8')

  it('las props del componente no tienen campos de token ni de hash', () => {
    const fuente = leer('components', 'institucion', 'gestion-de-la-institucion.tsx')
    const tipos = fuente.slice(fuente.indexOf('export interface InvitacionPendienteVista'), fuente.indexOf('/**', fuente.indexOf('export interface DocenteVista')))
    expect(tipos).not.toMatch(/token|hash/i)
  })

  it('la página arma las props solo con id, fechas y estado', () => {
    const pagina = leer('app', '(app)', 'teacher', 'institucion', 'page.tsx')
    const bloque = pagina.slice(pagina.indexOf('<GestionDeLaInstitucion'), pagina.indexOf('/>', pagina.indexOf('<GestionDeLaInstitucion')))
    expect(bloque).not.toMatch(/token|hash/i)
    expect(bloque).toContain('id: i.id')
  })

  it('la consulta de las pendientes tampoco selecciona token_hash', () => {
    const servidor = leer('lib', 'instituciones-server.ts')
    const bloque = servidor.slice(servidor.indexOf('export async function invitacionesPendientes'), servidor.indexOf('export async function revocarInvitacion'))
    expect(bloque).not.toContain('token')
  })
})
