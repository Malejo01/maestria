import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { anotarRechazo, leerRechazos, motivoDelRechazo, olvidarRechazo, DIAS_DE_UN_AVISO_DE_ENTREGA, MAXIMO_DE_AVISOS_DE_ENTREGA } from './entregas-rechazadas'
import { ColaDeGuardado, claveDePendiente, descartarPendientesDe, type Entorno } from './guardado-pendiente'
import { ASSIGNMENT_STATE_LABEL } from './classrooms'
import { ERRORES_API, MIS_GRUPOS } from './textos'

function almacen() {
  const datos = new Map<string, string>()
  return {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
    key: (i: number) => [...datos.keys()][i] ?? null,
    get length() {
      return datos.size
    },
  }
}
const ahora = new Date('2026-12-25T12:00:00Z')
// `olvidarRechazo` lee con el reloj de verdad: sin fijarlo, los avisos vencían a los 30 días y el test se rompía el 24/1/2027.
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: ahora }))
afterAll(() => void vi.useRealTimers())
const vaciar = () => new Promise<void>((r) => setTimeout(r, 0))
const cola = (a: ReturnType<typeof almacen>, respuesta: () => Response) => {
  const entorno: Entorno = { almacen: a, fetch: vi.fn(async () => respuesta()), setTimeout: vi.fn(), clearTimeout: vi.fn(), ahora: () => ahora }
  return new ColaDeGuardado('u1', entorno)
}
const rechazo = (status: number, error: string, codigo?: string) => () => new Response(JSON.stringify({ error, codigo }), { status })
const cuerpo = { assignmentId: 7, subject: 'Matemática' }

describe('EQC11.1 · motivoDelRechazo', () => {
  it.each([
    [ASSIGNMENT_STATE_LABEL.vencida, 'vencida'],
    [ASSIGNMENT_STATE_LABEL.sin_intentos, 'sin_intentos'],
    [ASSIGNMENT_STATE_LABEL.cerrada, 'cerrada'],
    [MIS_GRUPOS.seguimiento.cerradoParaEntregar, 'cerrada'],
    [ASSIGNMENT_STATE_LABEL.programada, 'programada'],
    [ERRORES_API.noEncontramosEsaTareaEnTus, 'no_esta'],
    [ERRORES_API.estaTareaEsParaOtroAlumno, 'no_esta'],
    ['Error 400', 'otro'],
  ])('%s', (mensaje, motivo) => expect(motivoDelRechazo(mensaje)).toBe(motivo))
  it('la tarea cambiada se reconoce por el código; «ya se guardó» no es una pérdida', () => {
    expect(motivoDelRechazo('x', 'tarea_cambiada')).toBe('cambiada')
    expect(motivoDelRechazo(ERRORES_API.eseResultadoYaSeGuardoDesde)).toBeNull()
  })
})

describe('EQC11.1 · la cola anota lo que se rechazó de fondo', () => {
  it('anota tarea, momento y motivo, sin respuestas ni nota, y borra el pendiente', async () => {
    const a = almacen()
    cola(a, rechazo(403, 'Vencida')).encolar('c1', { ...cuerpo, score: 8, answers: [1] }, { titulo: 'Fracciones' })
    await vaciar()
    expect(a.getItem(claveDePendiente('u1', 'c1'))).toBeNull()
    expect(leerRechazos(a, 'u1', ahora)).toEqual([
      { id: 'c1', titulo: 'Fracciones', materia: 'Matemática', terminadoEl: ahora.toISOString(), motivo: 'vencida', anotadoEl: ahora.toISOString() },
    ])
    expect(leerRechazos(a, 'u2', ahora)).toEqual([])
  })
  it('un pendiente viejo, sin título, se anota igual', async () => {
    const a = almacen()
    a.setItem(claveDePendiente('u1', 'v'), JSON.stringify({ clientAttemptId: 'v', cuerpo, creadoEl: '2026-12-24T12:00:00Z' }))
    cola(a, rechazo(403, 'Vencida')).reintentarTodos()
    await vaciar()
    expect(leerRechazos(a, 'u1', ahora)[0]).toMatchObject({ id: 'v', terminadoEl: '2026-12-24T12:00:00Z', materia: 'Matemática' })
    expect(leerRechazos(a, 'u1', ahora)[0].titulo).toBeUndefined()
  })
  it('el título sobrevive a la recarga', async () => {
    const a = almacen()
    cola(a, rechazo(500, 'x')).encolar('c1', cuerpo, { titulo: 'Fracciones' })
    await vaciar()
    cola(a, rechazo(403, 'Vencida')).reintentarTodos()
    await vaciar()
    expect(leerRechazos(a, 'u1', ahora)[0].titulo).toBe('Fracciones')
  })
  it('a la vista, sin tarea, guardado o «ya se guardó»: no anota', async () => {
    const casos: [Record<string, unknown>, () => Response, boolean][] = [
      [cuerpo, rechazo(403, 'Vencida'), true],
      [{ subject: 'Matemática', assignmentId: null }, rechazo(403, 'Vencida'), false],
      [cuerpo, () => new Response('{}'), false],
      [cuerpo, rechazo(409, ERRORES_API.eseResultadoYaSeGuardoDesde), false],
    ]
    for (const [c, respuesta, mirando] of casos) {
      const a = almacen()
      const q = cola(a, respuesta)
      if (mirando) q.mirar('c1')
      q.encolar('c1', c)
      await vaciar()
      expect(leerRechazos(a, 'u1', ahora)).toEqual([])
    }
  })
  it('al dejar de mirar, vuelve a anotar', async () => {
    const a = almacen()
    const q = cola(a, rechazo(403, 'Vencida'))
    q.mirar('c1')()
    q.encolar('c1', cuerpo)
    await vaciar()
    expect(leerRechazos(a, 'u1', ahora)).toHaveLength(1)
  })
  it('si no se puede escribir el aviso, la cola hace lo de siempre', async () => {
    const a = almacen()
    const escribir = a.setItem
    a.setItem = (k, v) => {
      if (k.startsWith('maestria:rechazado:')) throw new Error('lleno')
      escribir(k, v)
    }
    const q = cola(a, rechazo(403, 'Vencida'))
    q.encolar('c1', cuerpo)
    await vaciar()
    expect(q.estado('c1')).toEqual({ tipo: 'error', mensaje: 'Vencida' })
    expect(a.getItem(claveDePendiente('u1', 'c1'))).toBeNull()
  })
  it('el aviso se escribe antes de borrar el pendiente', async () => {
    const a = almacen()
    const orden: string[] = []
    const { setItem, removeItem } = a
    a.setItem = (k, v) => (orden.push(`escribe ${k.split(':')[1]}`), setItem(k, v))
    a.removeItem = (k) => (orden.push(`borra ${k.split(':')[1]}`), removeItem(k))
    cola(a, rechazo(403, 'Vencida')).encolar('c1', cuerpo)
    await vaciar()
    expect(orden).toEqual(['escribe pendiente', 'escribe rechazado', 'borra pendiente'])
  })
})

describe('EQC11.1 · el aviso guardado', () => {
  const uno = (id: string) => ({ id, terminadoEl: ahora.toISOString(), motivo: 'vencida' as const })
  it('lista corta, sin repetir, con plazo, se olvida de a uno y se va al cerrar sesión', () => {
    const a = almacen()
    for (let i = 0; i <= MAXIMO_DE_AVISOS_DE_ENTREGA; i++) anotarRechazo(a, 'u1', uno(`c${i}`), ahora)
    anotarRechazo(a, 'u1', uno('c2'), ahora)
    const ids = leerRechazos(a, 'u1', ahora).map((r) => r.id)
    expect(ids).toHaveLength(MAXIMO_DE_AVISOS_DE_ENTREGA)
    expect(ids).not.toContain('c0')
    expect(new Set(ids).size).toBe(ids.length)
    olvidarRechazo(a, 'u1', 'c2')
    expect(leerRechazos(a, 'u1', ahora).map((r) => r.id)).not.toContain('c2')
    const despues = new Date(ahora.getTime() + (DIAS_DE_UN_AVISO_DE_ENTREGA + 1) * 86_400_000)
    expect(leerRechazos(a, 'u1', despues)).toEqual([])
    anotarRechazo(a, 'u2', uno('x'), ahora)
    descartarPendientesDe(a, 'u1')
    expect(leerRechazos(a, 'u1', ahora)).toEqual([])
    expect(leerRechazos(a, 'u2', ahora)).toHaveLength(1)
  })
  it('sin almacén o con basura no rompe', () => {
    expect(leerRechazos(null, 'u1', ahora)).toEqual([])
    anotarRechazo(null, 'u1', uno('c'), ahora)
    olvidarRechazo(null, 'u1', 'c')
    const a = almacen()
    a.setItem('maestria:rechazado:u1', 'no es json')
    expect(leerRechazos(a, 'u1', ahora)).toEqual([])
  })
})

describe('EQC11.1 · avisos que no tienen que quedar, y los que no se pueden perder', () => {
  const uno = { id: 'c1', terminadoEl: ahora.toISOString(), motivo: 'sin_intentos' as const }
  it('si ese intento termina guardado, su aviso se va (antes de avisar a las pantallas)', async () => {
    const a = almacen()
    anotarRechazo(a, 'u1', uno, ahora)
    const q = cola(a, () => new Response('{}'))
    const vistos: number[] = []
    q.suscribir(() => vistos.push(leerRechazos(a, 'u1', ahora).length))
    q.encolar('c1', cuerpo)
    await vaciar()
    expect(leerRechazos(a, 'u1', ahora)).toEqual([])
    expect(vistos.at(-1)).toBe(0)
  })
  it('una pantalla montada pero oculta no cuenta como «a la vista»', async () => {
    vi.stubGlobal('document', { visibilityState: 'hidden' })
    try {
      const a = almacen()
      const q = cola(a, rechazo(403, 'Vencida'))
      q.mirar('c1')
      q.encolar('c1', cuerpo)
      await vaciar()
      expect(leerRechazos(a, 'u1', ahora)).toHaveLength(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('con el almacén lleno, se vuelve a probar después de borrar el pendiente', async () => {
    const a = almacen()
    const { setItem } = a
    a.setItem = (k, v) => {
      if (k.startsWith('maestria:rechazado:') && a.getItem(claveDePendiente('u1', 'c1'))) throw new Error('lleno')
      setItem(k, v)
    }
    cola(a, rechazo(403, 'Vencida')).encolar('c1', cuerpo)
    await vaciar()
    expect(leerRechazos(a, 'u1', ahora)).toHaveLength(1)
  })
})
