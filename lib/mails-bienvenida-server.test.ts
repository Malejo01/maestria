import { beforeEach, describe, expect, it, vi } from 'vitest'

/** El cron de la bienvenida sobre una base y una puerta simuladas. Nada sale de verdad. */
const m = vi.hoisted(() => ({
  consultas: [] as { texto: string; valores: unknown[] }[],
  candidatos: [] as Record<string, unknown>[],
  practicos: [] as Record<string, unknown>[],
  tieneLa054: true,
  arranque: { hechos: { programa: false }, practicaron: 0, ultimaTarea: null } as Record<string, unknown>,
  enviar: vi.fn(async (_p: unknown) => ({ estado: 'enviado' as const })),
  juntar: vi.fn(async (_id: string, _dia: string): Promise<unknown> => null),
}))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('?').replace(/\s+/g, ' ').trim()
    m.consultas.push({ texto, valores })
    if (texto.includes('FROM users u')) return m.candidatos
    if (texto.includes("tipo = 'practico'")) return m.practicos
    return []
  }),
}))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: vi.fn(async () => m.tieneLa054) }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: m.enviar, produccionRealAhora: vi.fn(async () => true) }))
vi.mock('@/lib/arranque-docente-server', () => ({ leerArranque: vi.fn(async () => m.arranque) }))
vi.mock('@/lib/mail-practico-server', () => ({ juntarPendientesDelDia: m.juntar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { correrMailsDelDocente } from '@/lib/mails-bienvenida-server'

const AHORA = new Date('2026-11-30T13:00:00Z')
const ENV = { MAESTRIA_MAILS_ACTIVOS: '1' }
const docente = (n: number) => ({ id: `doc-${n}`, name: `Docente ${n}`, created_at: new Date(AHORA.getTime() - 3 * 86_400_000).toISOString(), ejemplo: false })

beforeEach(() => {
  m.consultas.length = 0
  m.candidatos = []
  m.practicos = []
  m.tieneLa054 = true
  m.arranque = { hechos: { programa: false }, practicaron: 0, ultimaTarea: null }
  m.enviar.mockClear()
  m.juntar.mockReset()
  m.juntar.mockResolvedValue(null)
})

describe('correrMailsDelDocente', () => {
  it('apagado: no hace ni una consulta', async () => {
    await correrMailsDelDocente(AHORA, {})
    expect(m.consultas).toHaveLength(0)
  })

  it('sin la 054 no evalúa candidatos ni manda nada', async () => {
    m.tieneLa054 = false
    m.candidatos = [docente(1)]
    const r = await correrMailsDelDocente(AHORA, ENV)
    expect(m.consultas).toHaveLength(0)
    expect(m.enviar).not.toHaveBeenCalled()
    expect(r.bienvenida_2).toEqual({ enviados: 0, omitidos: 0, errores: 0 })
  })

  it('los candidatos excluyen en SQL sólo a quienes ya recibieron el 3 (el 2 no: puede venir el 3 después), y vienen con tope', async () => {
    await correrMailsDelDocente(AHORA, ENV)
    const consulta = m.consultas.find((c) => c.texto.includes('FROM users u'))!
    expect(consulta.texto).not.toContain("m.tipo = 'bienvenida_2'")
    expect(consulta.texto).toContain("m.tipo = 'bienvenida_3' AND m.estado = 'enviado'")
    expect(consulta.texto).toContain('LIMIT')
    expect(consulta.valores).toContain(2000)
  })

  it('un docente sin materia a los 3 días recibe el mail 2 y se cuenta', async () => {
    m.candidatos = [docente(1)]
    const r = await correrMailsDelDocente(AHORA, ENV)
    expect(m.enviar).toHaveBeenCalledTimes(1)
    expect(m.enviar.mock.calls[0][0]).toMatchObject({ userId: 'doc-1', tipo: 'bienvenida_2', clave: 'unico' })
    expect(r.bienvenida_2.enviados).toBe(1)
    expect(r.revisados).toBe(1)
  })

  it('el tope de mails corta la corrida y lo avisa', async () => {
    m.candidatos = [docente(1), docente(2), docente(3)]
    const r = await correrMailsDelDocente(AHORA, { ...ENV, MAESTRIA_MAILS_TOPE_CORRIDA: '2' })
    expect(m.enviar).toHaveBeenCalledTimes(2)
    expect(r.cortadoPorElTope).toBe(true)
  })

  it('un juntarPendientesDelDia que devuelve null no cuenta ni rompe el resumen', async () => {
    m.practicos = [{ user_id: 'doc-9' }]
    const r = await correrMailsDelDocente(AHORA, ENV)
    expect(m.juntar).toHaveBeenCalledWith('doc-9', '2026-11-29')
    expect(r.practico_resumen).toEqual({ enviados: 0, omitidos: 0, errores: 0 })
  })

  it('suma el resumen del día cuando juntarPendientesDelDia manda', async () => {
    m.practicos = [{ user_id: 'doc-9' }]
    m.juntar.mockResolvedValue({ estado: 'enviado' })
    const r = await correrMailsDelDocente(AHORA, ENV)
    expect(r.practico_resumen.enviados).toBe(1)
  })

  it('quien recibió el 2 y a los 5 días ya cargó una materia (sin práctica) recibe el 3', async () => {
    // El docente sigue siendo candidato aunque tenga el 2 enviado (la consulta sólo excluye a quien ya tiene el 3).
    m.candidatos = [{ ...docente(1), created_at: new Date(AHORA.getTime() - 5 * 86_400_000).toISOString() }]
    m.arranque = { hechos: { programa: true }, practicaron: 0, ultimaTarea: null }
    const r = await correrMailsDelDocente(AHORA, ENV)
    expect(m.enviar.mock.calls[0][0]).toMatchObject({ userId: 'doc-1', tipo: 'bienvenida_3' })
    expect(r.bienvenida_3.enviados).toBe(1)
  })

  it('con materia pero sin práctica y sin tarea mandada, el mail 3 va sin mensaje y con el botón al panel', async () => {
    m.candidatos = [{ ...docente(1), created_at: new Date(AHORA.getTime() - 6 * 86_400_000).toISOString() }]
    m.arranque = { hechos: { programa: true }, practicaron: 0, ultimaTarea: null }
    await correrMailsDelDocente(AHORA, ENV)
    const pedido = m.enviar.mock.calls[0][0] as { tipo: string; armar: (c: { nombre: string | null; urlDeBaja: string }) => { texto: string; boton: { url: string } } }
    expect(pedido.tipo).toBe('bienvenida_3')
    const mail = pedido.armar({ nombre: 'Ana', urlDeBaja: 'https://ejemplo.test/baja' })
    expect(mail.texto).not.toContain('El mensaje para tus alumnos')
    expect(mail.boton.url).toMatch(/\/teacher$/)
  })
})
