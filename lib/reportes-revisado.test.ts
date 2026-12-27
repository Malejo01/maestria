import { beforeEach, describe, expect, it, vi } from 'vitest'
import { armarAviso } from './avisos-de-reporte'
import { avisosPendientes, cambiarEstadoDeReporte, marcarAvisosVistos, marcarRevisadoPorDocente, reportePropio, reportesDelGrupo } from './reportes-server'

/** EQC13.2 · «Ya la revisé»: la docente cierra un reporte sin cambiarle el estado que mira la administración. */
const { getOwnedClassroom, consultas } = vi.hoisted(() => ({
  getOwnedClassroom: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
}))
let responder: (texto: string) => unknown = () => []
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?').replace(/\s+/g, ' ')
    consultas.push({ texto, valores })
    return Promise.resolve().then(() => responder(texto))
  },
}))

beforeEach(() => {
  consultas.length = 0
  responder = () => []
  getOwnedClassroom.mockReset().mockResolvedValue({ id: 4 })
})

describe('marcarRevisadoPorDocente', () => {
  it('pone cuándo, sin tocar el estado, y solo en un reporte de su grupo y de su tarea', async () => {
    responder = () => [{ id: 9 }]
    expect(await marcarRevisadoPorDocente('doc', 4, 9)).toBe('ok')
    const { texto, valores } = consultas[0]
    const cambios = texto.slice(texto.indexOf(' SET '), texto.indexOf(' WHERE '))
    expect(cambios).toContain('resuelto_el = COALESCE(f.resuelto_el, NOW())')
    expect(cambios).not.toMatch(/status|respuesta/)
    expect(texto).toContain('c.teacher_id = ?')
    expect(texto).toContain('q.user_id = ?')
    expect(valores).toEqual([9, 4, 'doc', 'doc'])
  })

  it('un grupo ajeno o un reporte que no es de ahí: no existe', async () => {
    expect(await marcarRevisadoPorDocente('doc', 4, 9)).toBe('no_existe')
    getOwnedClassroom.mockResolvedValue(null)
    consultas.length = 0
    expect(await marcarRevisadoPorDocente('doc', 4, 9)).toBe('no_existe')
    expect(consultas).toHaveLength(0)
  })

  it('sin las columnas del aviso no cambia nada', async () => {
    responder = () => {
      throw Object.assign(new Error('columna'), { code: '42703' })
    }
    expect(await marcarRevisadoPorDocente('doc', 4, 9)).toBe('sin_migracion')
    expect(consultas).toHaveLength(1)
  })

  it('lo revisado sale de la lista del grupo', async () => {
    await reportesDelGrupo('doc', 4)
    expect(consultas[0].texto).toContain("(to_jsonb(f) ->> 'resuelto_el') IS NULL")
  })
})

describe('lo que hace la administración no borra lo revisado', () => {
  it('pasar a «visto» limpia el aviso solo si venía de resuelto', async () => {
    responder = () => [{ id: 9 }]
    await cambiarEstadoDeReporte(9, 'visto')
    expect(consultas[0].texto).toContain("resuelto_el = CASE WHEN status IN ('resuelto', 'descartado') THEN NULL ELSE resuelto_el END")
    expect(consultas[0].texto).toContain("aviso_visto_el = CASE WHEN status IN ('resuelto', 'descartado') THEN NULL ELSE aviso_visto_el END")
  })
})

describe('lo que lee quien reportó', () => {
  const fila = { id: 9, created_at: '2026-11-20T15:00:00.000Z', status: 'nuevo', respuesta: 'vieja', respondido_por: 'Mauro', cuestionario: 'Guía' }

  it('revisado por la docente: no dice que está corregido ni muestra un mensaje de antes', async () => {
    responder = () => [fila]
    const avisos = await avisosPendientes('u1')
    expect(consultas[0].texto).toContain('f.resuelto_el IS NOT NULL')
    expect(consultas[0].texto).not.toContain("f.status = 'resuelto'")
    expect(avisos[0]).toMatchObject({ soloRevisado: true, respuesta: null, respondidoPor: null })
    const armado = armarAviso(avisos)!
    expect(armado.titulo).toBe('Gracias por avisarnos. Tu docente ya revisó lo que reportaste el 20/11 sobre una pregunta de «Guía».')
    expect(armado.renglones[0].mensaje).toBeNull()
  })

  it('varios, con alguno solo revisado: el encabezado no dice «corregimos»', () => {
    const base = { reportadoEl: fila.created_at, cuestionario: null, respuesta: null, respondidoPor: null }
    expect(armarAviso([{ ...base, id: 1, soloRevisado: true }, { ...base, id: 2 }])!.titulo).toBe('Gracias por avisarnos. Ya se revisaron los 2 problemas que reportaste:')
  })

  it('«Entendido» también lo cierra', async () => {
    await marcarAvisosVistos('u1', [9])
    expect(consultas[0].texto).toContain('resuelto_el IS NOT NULL')
    expect(consultas[0].texto).not.toContain("status = 'resuelto'")
  })

  it('en la página del reporte se distingue', async () => {
    responder = () => [{ id: 9, description: 'x', created_at: fila.created_at, cuestionario: null, crudo: { status: 'visto', resuelto_el: '2026-11-22T00:00:00Z', respuesta: 'vieja' } }]
    expect(await reportePropio('u1', 9)).toMatchObject({ soloRevisado: true, respuesta: null, respondidoPor: null })
  })
})
