import { describe, expect, it } from 'vitest'
import { armarAvisosDelAlumno } from './avisos-alumno'
import { leerRechazos } from './entregas-rechazadas'
import { claveDePendiente, ColaDeGuardado, probarPendientesDeOtros } from './guardado-pendiente'
import { seCerroHacePoco } from './tareas-recientes'
import { ENTREGA_SIN_GUARDAR, MIS_TAREAS_ALUMNO, PANTALLA_DE_RESULTADOS } from './textos'

/** Menores de la revisión de EQD4. */
const AHORA = new Date('2026-12-27T18:00:00.000Z')
const horas = (h: number) => new Date(AHORA.getTime() + h * 3_600_000).toISOString()

const almacenFalso = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } }
}
const viejo = (duenio: string, extra: Record<string, unknown> = { assignmentId: 9 }) =>
  JSON.stringify({ clientAttemptId: 'i1', cuerpo: { duenio, subject: 'Matemática', ...extra }, creadoEl: horas(-15 * 24), titulo: 'Fracciones', sinSesion: true })
const sinRed = (async () => {
  throw new Error('sin red')
}) as unknown as typeof fetch

describe('a · con fecha, la promesa dice hasta cuándo', () => {
  it('los textos', () => {
    expect(PANTALLA_DE_RESULTADOS.sinMandar.tarea.detalleSinSesionConCierre).toContain('antes de que cierre')
    expect(MIS_TAREAS_ALUMNO.entregaSinSesion(1, true)).toContain('antes de que cierre ')
    expect(MIS_TAREAS_ALUMNO.entregaSinSesion(2, true)).toContain('antes de que cierren')
    expect(MIS_TAREAS_ALUMNO.entregaSinSesion(1, false)).not.toContain('cierre')
    expect(PANTALLA_DE_RESULTADOS.sinMandar.invitado.detalle(true, true)).toContain('antes de que cierre')
    expect(PANTALLA_DE_RESULTADOS.sinMandar.invitado.detalle(true, false)).not.toContain('cierre')
  })
})

describe('b · a los 14 días se descarta avisando', () => {
  it('en la cola propia', () => {
    const almacen = almacenFalso()
    almacen.setItem(claveDePendiente('ana', 'i1'), viejo('ana'))
    new ColaDeGuardado('ana', { almacen, fetch: sinRed, setTimeout: () => 0, clearTimeout: () => {}, ahora: () => AHORA }).reintentarTodos()
    expect(almacen.getItem(claveDePendiente('ana', 'i1'))).toBeNull()
    expect(leerRechazos(almacen, 'ana', AHORA)).toMatchObject([{ id: 'i1', titulo: 'Fracciones', materia: 'Matemática', motivo: 'plazo' }])
    expect(ENTREGA_SIN_GUARDAR.motivos.plazo).toContain('14 días')
  })

  it('el de otra persona del aparato, a su nombre', async () => {
    const almacen = almacenFalso()
    almacen.setItem(claveDePendiente('beto', 'i1'), viejo('beto'))
    await probarPendientesDeOtros(almacen, sinRed, 'ana', AHORA)
    expect(leerRechazos(almacen, 'beto', AHORA)).toMatchObject([{ motivo: 'plazo' }])
    expect(leerRechazos(almacen, 'ana', AHORA)).toEqual([])
  })

  it('una práctica suelta no es una entrega', async () => {
    const almacen = almacenFalso()
    almacen.setItem(claveDePendiente('beto', 'i1'), viejo('beto', {}))
    await probarPendientesDeOtros(almacen, sinRed, 'ana', AHORA)
    expect(almacen.length).toBe(0)
  })
})

describe('d · el reloj del equipo atrasado', () => {
  it('algo «del futuro» por menos de un día sigue siendo reciente', () => {
    expect(seCerroHacePoco({ state: 'sin_intentos', dueAt: null, ultimoIntentoEl: horas(5) }, AHORA)).toBe(true)
    expect(seCerroHacePoco({ state: 'sin_intentos', dueAt: null, ultimoIntentoEl: horas(30) }, AHORA)).toBe(false)
  })
})

describe('e · dos «Tarea nueva» con el mismo título', () => {
  const fila = (asignacionId: number, tarea: string, desde: number, grupo = '3.º B') => ({ tipo: 'tareaNueva' as const, asignacionId, grupo, tarea, disponibleDesde: horas(desde) })
  const detalles = (filas: Parameters<typeof armarAvisosDelAlumno>[0]) => armarAvisosDelAlumno(filas, { vistoEl: null, puedeMarcar: true }, AHORA).map((a) => a.detalle).sort()

  it('suman la fecha', () => {
    expect(detalles([fila(1, 'Fracciones (versión anterior)', -72), fila(2, 'Fracciones', -1)])).toEqual(['3.º B · Fracciones · 24/12', '3.º B · Fracciones · 27/12'])
  })

  it('sin repetir, o en otro grupo, quedan como estaban', () => {
    expect(detalles([fila(1, 'Fracciones', -72, '3.º A'), fila(2, 'Fracciones', -1)])).toEqual(['3.º A · Fracciones', '3.º B · Fracciones'])
  })
})
