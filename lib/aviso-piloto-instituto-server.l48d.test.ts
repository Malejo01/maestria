import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-7 (J4) · El mail: a quién, cuándo y con qué marca para no repetirlo. La base y la puerta, simuladas. */
const m = vi.hoisted(() => ({ sql: vi.fn(), enviar: vi.fn(), disponibles: vi.fn(), captura: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: m.enviar }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/sitio', () => ({ urlDelSitio: () => 'https://ejemplo.test' }))

import { CLAVE_DEL_AVISO_DEL_PILOTO, correrAvisoDelPilotoDelInstituto } from './aviso-piloto-instituto-server'
import { armarMail } from '@/lib/email/plantillas'

const ENV = { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_INSTITUCIONES: '1', MAESTRIA_INSTITUCIONES_CURSOS: '1', MAESTRIA_PILOTO_GRATIS_HASTA: '2027-03-15' }
const ar = (dia: string) => new Date(`${dia}T10:00:00-03:00`)
const consulta = () => (m.sql.mock.calls[0][0] as TemplateStringsArray).join('?')

beforeEach(() => {
  vi.clearAllMocks()
  m.disponibles.mockResolvedValue(true)
  m.sql.mockResolvedValue([{ docente_id: 'eqa-l48d-1' }])
  m.enviar.mockResolvedValue({ estado: 'enviado' })
})

describe('correrAvisoDelPilotoDelInstituto', () => {
  it('fuera de la ventana (27/2 y 16/3) no consulta ni manda', async () => {
    for (const dia of ['2027-02-27', '2027-03-16']) {
      expect(await correrAvisoDelPilotoDelInstituto(ar(dia), ENV)).toEqual({ enviados: 0, omitidos: 0, errores: 0 })
    }
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.enviar).not.toHaveBeenCalled()
  })
  it('sin los mails prendidos o sin los cursos no hace nada', async () => {
    await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), { ...ENV, MAESTRIA_MAILS_ACTIVOS: '' })
    m.disponibles.mockResolvedValue(false)
    await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), ENV)
    expect(m.sql).not.toHaveBeenCalled()
    expect(m.enviar).not.toHaveBeenCalled()
  })
  it('en la ventana manda a la docente con cursos abiertos, con una clave fija: una sola vez', async () => {
    expect(await correrAvisoDelPilotoDelInstituto(ar('2027-02-28'), ENV)).toEqual({ enviados: 1, omitidos: 0, errores: 0 })
    await correrAvisoDelPilotoDelInstituto(ar('2027-03-10'), ENV)
    const pedidos = m.enviar.mock.calls.map((c) => c[0] as { userId: string; tipo: string; clave: string })
    expect(pedidos.map((p) => [p.userId, p.tipo, p.clave])).toEqual([
      ['eqa-l48d-1', 'aviso_plan', CLAVE_DEL_AVISO_DEL_PILOTO],
      ['eqa-l48d-1', 'aviso_plan', CLAVE_DEL_AVISO_DEL_PILOTO],
    ])
    const sql = consulta()
    expect(sql).toContain('cerrado_el IS NULL')
    expect(sql).toContain("p.estado = 'publicado'")
    expect(sql).toMatch(/NOT EXISTS[\s\S]*mails_enviados[\s\S]*estado = 'enviado'/)
  })
  it('lo que ya estaba mandado no cuenta como envío', async () => {
    m.enviar.mockResolvedValue({ estado: 'omitido', motivo: 'ya_enviado' })
    expect(await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), ENV)).toEqual({ enviados: 0, omitidos: 1, errores: 0 })
  })
  it('sin la 085 corta ahí, sin contar errores', async () => {
    m.sql.mockResolvedValue([{ docente_id: 'eqa-l48d-1' }, { docente_id: 'eqa-l48d-2' }])
    m.enviar.mockResolvedValue({ estado: 'omitido', motivo: 'sin_migracion' })
    expect(await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), ENV)).toEqual({ enviados: 0, omitidos: 1, errores: 0 })
    expect(m.enviar).toHaveBeenCalledTimes(1)
  })
  it('respeta el tope de la corrida', async () => {
    m.sql.mockResolvedValue([{ docente_id: 'eqa-l48d-1' }, { docente_id: 'eqa-l48d-2' }])
    await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), { ...ENV, MAESTRIA_MAILS_TOPE_CORRIDA: '1' })
    expect(m.enviar).toHaveBeenCalledTimes(1)
  })
  it('si la lectura falla no lanza y lo anota', async () => {
    m.sql.mockRejectedValue(new Error('caída'))
    expect(await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), ENV)).toEqual({ enviados: 0, omitidos: 0, errores: 1 })
    expect(m.captura).toHaveBeenCalled()
  })
  it('el mail dice las dos fechas y lleva a los planes', async () => {
    await correrAvisoDelPilotoDelInstituto(ar('2027-03-01'), ENV)
    const { armar } = m.enviar.mock.calls[0][0] as { armar: (c: { nombre: string | null; urlDeBaja: string }) => ReturnType<typeof armarMail> }
    const mail = await armar({ nombre: 'Docente', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(mail.texto).toContain('15 de marzo')
    expect(mail.texto).toContain('16 de marzo')
    expect(mail.texto).toContain('https://ejemplo.test/precios')
  })
})
