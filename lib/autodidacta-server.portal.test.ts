import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BV5 · leerMateriaPersonal en modo invitado del portal: sin pase, con el instituto; una cuenta no cambia. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), portalDeLaMateria: vi.fn(), fila: { actual: null as Record<string, unknown> | null }, usos: vi.fn(), comoTeFue: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: m.portalDeLaMateria }))
vi.mock('@/lib/como-te-fue-portal-server', () => ({ leerComoTeFuePendiente: m.comoTeFue }))

import { leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }]
const PORTAL = { slug: 'instituto-demo', nombre: 'Instituto Demo' }

beforeEach(() => {
  vi.clearAllMocks()
  m.fila.actual = { id: 7, subject_name: 'Materia de ejemplo', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, programa_compartido_id: '3' }
  m.portalDeLaMateria.mockResolvedValue(PORTAL)
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return m.fila.actual ? [m.fila.actual] : []
    if (q.includes('autodidacta_usos')) {
      m.usos()
      return [{ tipo: 'practica', n: 5 }]
    }
    return []
  })
})

describe('leerMateriaPersonal · invitado del portal', () => {
  it('trae el instituto y no cuenta usos: sin pase ni límite de prácticas', async () => {
    const materia = await leerMateriaPersonal('inv-1', 7, new Date(), { invitado: true })
    expect(materia?.portal).toEqual(PORTAL)
    expect(materia?.acceso.quedan).toEqual({ diagnostico: null, practica: null, simulacro: null })
    expect(m.usos).not.toHaveBeenCalled()
  })

  it('una materia que no salió de un programa (o con el portal apagado) no se lee como invitado', async () => {
    m.fila.actual = { ...m.fila.actual!, programa_compartido_id: null }
    expect(await leerMateriaPersonal('inv-1', 7, new Date(), { invitado: true })).toBeNull()
    expect(m.portalDeLaMateria).not.toHaveBeenCalled()
    m.fila.actual = { ...m.fila.actual, programa_compartido_id: '3' }
    m.portalDeLaMateria.mockResolvedValue(null)
    expect(await leerMateriaPersonal('inv-1', 7, new Date(), { invitado: true })).toBeNull()
  })

  it('una cuenta no cambia: portal null, con sus usos y su pase (COM9b: solo lee a qué instituto volver, no lo trata como portal)', async () => {
    const materia = await leerMateriaPersonal('cuenta-1', 7)
    expect(materia?.portal).toBeNull()
    expect(materia?.acceso.quedan.practica).not.toBeNull()
    expect(m.usos).toHaveBeenCalled()
    expect(materia?.volverAlInstituto).toEqual(PORTAL)
  })
})

describe('leerMateriaPersonal · COM6b · «¿Cómo te fue?» pendiente', () => {
  it('el invitado del portal trae el turno pendiente que calcula el servidor', async () => {
    m.comoTeFue.mockResolvedValue({ turno: 'Mesa ficticia' })
    const materia = await leerMateriaPersonal('inv-1', 7, new Date(), { invitado: true })
    expect(materia?.comoTeFuePendiente).toEqual({ turno: 'Mesa ficticia' })
    expect(m.comoTeFue).toHaveBeenCalledWith('inv-1', 7, expect.any(Date))
  })
  it('sin nada pendiente es null', async () => {
    m.comoTeFue.mockResolvedValue(null)
    expect((await leerMateriaPersonal('inv-1', 7, new Date(), { invitado: true }))?.comoTeFuePendiente).toBeNull()
  })
  it('una cuenta no consulta el calendario del portal: sigue con lo de «Me preparo solo»', async () => {
    const materia = await leerMateriaPersonal('cuenta-1', 7)
    expect(materia?.comoTeFuePendiente ?? null).toBeNull()
    expect(m.comoTeFue).not.toHaveBeenCalled()
  })
})
