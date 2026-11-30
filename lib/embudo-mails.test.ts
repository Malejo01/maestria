import { describe, expect, it } from 'vitest'
import { accionDelTipo, contarBajas, hizoLaAccionEnLaVentana, porcentajeDe, resumirMails, type AccionesDelDocente, type MailRegistrado } from '@/lib/embudo-mails'

const base = '2026-11-30T12:00:00.000Z'
const mail = (o: Partial<MailRegistrado>): MailRegistrado => ({ userId: 'u1', tipo: 'bienvenida_1', estado: 'enviado', creadoEl: base, abiertoEl: null, ...o })
const vacio: AccionesDelDocente = { materias: [], intentos: [], tareas: [] }

describe('hizoLaAccionEnLaVentana', () => {
  it('cuenta dentro de las 48 h y no antes ni después', () => {
    expect(hizoLaAccionEnLaVentana(base, ['2026-12-01T12:00:00.000Z'])).toBe(true)
    expect(hizoLaAccionEnLaVentana(base, ['2026-12-02T12:00:01.000Z'])).toBe(false)
    expect(hizoLaAccionEnLaVentana(base, ['2026-11-29T12:00:00.000Z'])).toBe(false)
    // El borde: 48 h exactas cuenta; el mismo instante del mail o un minuto antes (el intento que lo disparó) no.
    expect(hizoLaAccionEnLaVentana(base, ['2026-12-02T12:00:00.000Z'])).toBe(true)
    expect(hizoLaAccionEnLaVentana(base, [base])).toBe(false)
    expect(hizoLaAccionEnLaVentana(base, ['2026-11-30T11:59:00.000Z'])).toBe(false)
    expect(hizoLaAccionEnLaVentana(base, undefined)).toBe(false)
  })
})

describe('accionDelTipo', () => {
  it('materia, intento o tarea según el mail', () => {
    expect(accionDelTipo('bienvenida_2')).toBe('materias')
    expect(accionDelTipo('bienvenida_3')).toBe('intentos')
    expect(accionDelTipo('practico')).toBe('intentos')
    expect(accionDelTipo('semanal')).toBe('tareas')
  })
})

describe('resumirMails', () => {
  it('cuenta por estado y acción', () => {
    const acciones = new Map([['u1', { ...vacio, materias: ['2026-11-30T20:00:00.000Z'] }]])
    const r = resumirMails(
      [mail({}), mail({ userId: 'u2' }), mail({ userId: 'u3', estado: 'omitido' }), mail({ userId: 'u4', estado: 'error' })],
      acciones,
    )
    const f = r.filas.find((x) => x.tipo === 'bienvenida_1')!
    expect(f).toMatchObject({ enviados: 2, conError: 1, abiertos: 0, conAccion: 1 })
    expect(r.hayAperturas).toBe(false)
    expect(r.total).toBe(3)
  })

  it('cuenta aperturas y usa la acción del tipo', () => {
    const acciones = new Map([['u1', { ...vacio, intentos: ['2026-11-30T13:00:00.000Z'] }]])
    const r = resumirMails([mail({ tipo: 'practico', abiertoEl: base }), mail({ tipo: 'bienvenida_1' })], acciones)
    expect(r.hayAperturas).toBe(true)
    expect(r.filas.find((x) => x.tipo === 'practico')).toMatchObject({ enviados: 1, abiertos: 1, conAccion: 1 })
    expect(r.filas.find((x) => x.tipo === 'bienvenida_1')!.conAccion).toBe(0)
  })

  it('excluye docentes de prueba', () => {
    const r = resumirMails([mail({ userId: 'e2e-1' }), mail({ userId: 'x', nombre: 'E2E · Profe' }), mail({ userId: 'real' })], new Map())
    expect(r.filas[0].enviados).toBe(1)
  })

  it('sin mails todo es cero', () => {
    const r = resumirMails([], new Map())
    expect(r.total).toBe(0)
    expect(r.filas).toHaveLength(5)
  })
})

describe('porcentajeDe', () => {
  it('redondea y evita dividir por cero', () => {
    expect(porcentajeDe(1, 3)).toBe('33 %')
    expect(porcentajeDe(0, 0)).toBe('—')
  })
})

describe('contarBajas', () => {
  const pref = (o: object) => ({ userId: 'u', bienvenida: true, semanal: true, practico: true, bajaTotalEl: null, ...o })
  it('cuenta cada interruptor apagado y las bajas totales, sin docentes de prueba', () => {
    const b = contarBajas([
      pref({ semanal: false }),
      pref({ bienvenida: false, practico: false }),
      pref({ bajaTotalEl: '2026-11-30T10:00:00Z', semanal: false }),
      pref({ userId: 'e2e-1', semanal: false, bajaTotalEl: base }),
    ])
    expect(b).toEqual({ bienvenida: 1, semanal: 2, practico: 1, todo: 1 })
  })
})
