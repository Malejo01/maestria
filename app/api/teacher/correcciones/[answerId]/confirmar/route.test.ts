/**
 * LS266 · Confirmar la corrección de un ensayo (W5): solo la docente del grupo, lo ajeno no existe, la nota se valida.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  ensayo: { respuestaId: 5, intentoId: 7, rubrica: [{ criterio: 'Define el concepto' }, { criterio: 'Da un ejemplo' }, { criterio: 'Cita' }] } as Record<string, unknown> | null,
  leidas: [] as unknown[][],
  confirmadas: [] as unknown[][],
  yaConfirmada: null as Record<string, unknown> | null,
  buscadas: [] as unknown[][],
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.docente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/correcciones-server', () => ({
  ensayoDelDocente: async (...args: unknown[]) => {
    m.leidas.push(args)
    return m.ensayo
  },
  correccionYaConfirmada: async (...args: unknown[]) => {
    m.buscadas.push(args)
    return m.yaConfirmada
  },
  confirmarCorreccion: async (...args: unknown[]) => {
    m.confirmadas.push(args)
    return { score: 8.6, passed: true }
  },
}))

import { POST } from './route'

const confirmar = (cuerpo: unknown, id = '5') =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ answerId: id }) })

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.ensayo = { respuestaId: 5, intentoId: 7, rubrica: [{ criterio: 'Define el concepto' }, { criterio: 'Da un ejemplo' }, { criterio: 'Cita' }] }
  m.leidas = []
  m.confirmadas = []
  m.yaConfirmada = null
  m.buscadas = []
})

describe('POST /api/teacher/correcciones/[answerId]/confirmar (LS266)', () => {
  it('sin docente (un alumno o un invitado): 401 y no lee ni escribe', async () => {
    m.docente = null
    expect((await confirmar({ nota: 8 })).status).toBe(401)
    expect(m.leidas).toEqual([])
    expect(m.confirmadas).toEqual([])
  })
  it('un id que no es un entero positivo: 400 sin buscar nada', async () => {
    for (const id of ['abc', '0', '-1', '2.5', '']) expect((await confirmar({ nota: 8 }, id)).status).toBe(400)
    expect(m.leidas).toEqual([])
  })
  it('un ensayo de otra docente y uno que no existe dan la misma respuesta (404) y no escriben; se busca con el id de la sesión', async () => {
    m.ensayo = null
    const a = await confirmar({ nota: 8, teacherId: 'otra-docente' }, '5')
    const b = await confirmar({ nota: 8 }, '987654')
    expect([a.status, b.status]).toEqual([404, 404])
    expect(await a.json()).toEqual(await b.json())
    expect(m.leidas[0]).toEqual(['docente-1', 5])
    expect(m.confirmadas).toEqual([])
  })
  it('una nota inválida: 400 y no escribe', async () => {
    for (const nota of [null, '', 11, -1, 'x', true, [], undefined]) expect((await confirmar({ nota, devolucion: 'ok' })).status).toBe(400)
    expect(m.confirmadas).toEqual([])
  })
  it('una nota válida confirma con la docente de la sesión', async () => {
    const res = await confirmar({ nota: 7.25, devolucion: ' Bien ', criterios: [{ nivel: 'logrado' }] })
    expect(res.status).toBe(200)
    expect(m.confirmadas).toHaveLength(1)
    expect(m.confirmadas[0][0]).toBe('docente-1')
    expect(m.confirmadas[0][2]).toMatchObject({ nota: 7.3, devolucion: 'Bien' })
  })
  it('devuelve la nota que quedó en el intento, para el aviso de la pantalla', async () => {
    const res = await confirmar({ nota: 7.25, devolucion: 'Bien', criterios: [{ nivel: 'logrado' }] })
    expect((await res.json()).nota).toBe(8.6)
  })
})

describe('EQD5.1 · dos confirmaciones a la vez', () => {
  it('la que llegó segunda no pisa: contesta que ya estaba corregida, con lo que quedó', async () => {
    m.yaConfirmada = { correccion: { nota: 4, devolucion: 'La otra', criterios: [] }, nota: 4 }
    const res = await confirmar({ nota: 8, devolucion: 'Bien', criterios: [] })
    expect(await res.json()).toMatchObject({ ok: false, yaCorregida: true, correccion: { devolucion: 'La otra' }, nota: 4 })
  })
  it('la que ganó contesta como siempre', async () => {
    m.yaConfirmada = { correccion: { criterios: [], nota: 8, devolucion: 'Bien' }, nota: 8.6 }
    const res = await confirmar({ nota: 8, devolucion: 'Bien', criterios: [] })
    expect(await res.json()).toMatchObject({ ok: true, nota: 8.6 })
  })
})

describe('LS413 · las devoluciones tienen tope y se avisa', () => {
  it('una devolución general o de un criterio de más de 600 caracteres: 400 con el tope y no confirma', async () => {
    for (const cuerpo of [
      { nota: 7, devolucion: 'a'.repeat(601), criterios: [] },
      { nota: 7, devolucion: 'ok', criterios: [{ nivel: 'logrado', devolucion: 'a'.repeat(601) }] },
    ]) {
      const res = await confirmar(cuerpo)
      expect(res.status).toBe(400)
      expect((await res.json()).error).toContain('600')
    }
    expect(m.confirmadas).toHaveLength(0)
  })
  it('de 600 justos pasa', async () => {
    expect((await confirmar({ nota: 7, devolucion: 'a'.repeat(600), criterios: [{ nivel: 'logrado', devolucion: 'a'.repeat(600) }] })).status).toBe(200)
  })
})

describe('EQD5.1 (1) · se guardó y la respuesta se perdió', () => {
  const guardada = {
    nota: 7.3,
    correccion: { nota: 7.3, devolucion: 'Bien', criterios: [{ criterio: 'Define el concepto', nivel: 'logrado', devolucion: '' }] },
  }
  const mismo = { nota: 7.25, devolucion: ' Bien ', criterios: [{ nivel: 'logrado', devolucion: '' }] }

  it('reintentar con lo mismo: 200, como si recién se guardara, sin escribir', async () => {
    m.ensayo = null
    m.yaConfirmada = guardada
    const res = await confirmar(mismo)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, correccion: guardada.correccion, nota: 7.3 })
    expect(m.buscadas).toEqual([['docente-1', 5]])
    expect(m.confirmadas).toEqual([])
  })

  it('con algo distinto: lo dice y devuelve lo que quedó, sin pisarlo', async () => {
    m.ensayo = null
    m.yaConfirmada = guardada
    for (const cuerpo of [{ ...mismo, nota: 9 }, { ...mismo, devolucion: 'Otra' }, { ...mismo, criterios: [{ nivel: 'parcial' }] }]) {
      const res = await confirmar(cuerpo)
      expect(await res.json()).toEqual({ ok: false, yaCorregida: true, correccion: guardada.correccion, nota: 7.3 })
    }
    expect(m.confirmadas).toEqual([])
  })

  it('lo que no es de esta docente sigue siendo 404', async () => {
    m.ensayo = null
    const res = await confirmar(mismo)
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toContain('Bien')
  })
})
