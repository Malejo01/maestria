import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, contarAlumnosDelDocente, captureRouteFailure } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  contarAlumnosDelDocente: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/alumnos-docente-server', () => ({ contarAlumnosDelDocente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { bloqueoParaGenerar, bloqueoParaSumarAlumno, lineaDeAcreditacion, lugaresParaImportar, resumenDelPlan } from './planes-server'

const columnaInexistente = Object.assign(new Error('column "plan_nivel" does not exist'), { code: '42703' })

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.ADMIN_EMAILS
  contarAlumnosDelDocente.mockResolvedValue(7)
})

describe('la válvula de seguridad', () => {
  it('sin la 026 (columna inexistente) el docente es exento, y no es un incidente', async () => {
    sqlMock.mockRejectedValue(columnaInexistente)
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen.estado).toBe('exento')
    expect(resumen.avisoDePruebaPendiente).toBe(false)
    expect(captureRouteFailure).not.toHaveBeenCalled()
    expect(await bloqueoParaGenerar('d1', 'd@x.com')).toBeNull()
    expect(await bloqueoParaSumarAlumno('d1', 'd@x.com')).toBeNull()
  })

  it('con la base caída también es exento, pero queda el evento', async () => {
    sqlMock.mockRejectedValue(new Error('fetch failed'))
    expect((await resumenDelPlan('d1', 'd@x.com')).estado).toBe('exento')
    expect(captureRouteFailure).toHaveBeenCalled()
  })

  it('con plan_nivel nulo es exento', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: null, plan_vence_el: null, prueba_iniciada_el: null }])
    expect((await resumenDelPlan('d1', 'd@x.com')).estado).toBe('exento')
  })
})

describe('la cuenta exenta', () => {
  it('ni consulta la base ni cuenta alumnos', async () => {
    process.env.ADMIN_EMAILS = 'dueno@x.com'
    const resumen = await resumenDelPlan('d1', 'dueno@x.com')
    expect(resumen).toMatchObject({ estado: 'exento', alumnos: 0, cupo: null, venceEl: null })
    expect(sqlMock).not.toHaveBeenCalled()
    expect(contarAlumnosDelDocente).not.toHaveBeenCalled()
  })
})

describe('con la 026 corrida', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('con MAESTRIA_PRUEBA_DIAS en 30, prueba sin arrancar: pide el aviso', async () => {
    vi.stubEnv('MAESTRIA_PRUEBA_DIAS', '30')
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: null, prueba_iniciada_el: null }])
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen).toMatchObject({ estado: 'prueba', cupo: 10, alumnos: 7, avisoDePruebaPendiente: true, diasDePrueba: 30 })
  })

  it('AA1 · sin la variable, el docente nuevo está en el gratis y no ve el aviso', async () => {
    contarAlumnosDelDocente.mockResolvedValue(0)
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: null, prueba_iniciada_el: null }])
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen).toMatchObject({ estado: 'gratis', cupo: 2, avisoDePruebaPendiente: false, diasDePrueba: 0, venceEl: null })
  })

  it('AA1 · un docente en prueba hoy no cambia: misma fecha y mismo cupo', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: '2098-12-02T00:00:00Z' }])
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen).toMatchObject({ estado: 'prueba', cupo: 10, venceEl: '2099-01-01T00:00:00.000Z', avisoDePruebaPendiente: false })
  })

  it('vencido: 402 al generar, con el cuerpo que la UI lee', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2020-01-01T00:00:00Z', prueba_iniciada_el: null }])
    contarAlumnosDelDocente.mockResolvedValue(3)
    const respuesta = await bloqueoParaGenerar('d1', 'd@x.com', { questions: [] })
    expect(respuesta?.status).toBe(402)
    const cuerpo = await respuesta!.json()
    expect(cuerpo.questions).toEqual([])
    expect(cuerpo.plan).toMatchObject({ motivo: 'vencido', estado: 'vencido', alumnos: 3, cupo: 5 })
  })

  it('activo y lleno: 402 sin_cupo al sumar el sexto', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: null }])
    contarAlumnosDelDocente.mockResolvedValue(5)
    const respuesta = await bloqueoParaSumarAlumno('d1', 'd@x.com')
    expect(respuesta?.status).toBe(402)
    expect((await respuesta!.json()).plan).toMatchObject({ motivo: 'sin_cupo', siguiente: { nivel: 2 } })
  })

  it('activo con lugar: deja sumar el quinto', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: null }])
    contarAlumnosDelDocente.mockResolvedValue(4)
    expect(await bloqueoParaSumarAlumno('d1', 'd@x.com')).toBeNull()
  })
})

describe('plan gratis (H7)', () => {
  /** El doble de la base: la fila del plan y la cuenta de cuestionarios. */
  function base(plan: Record<string, unknown>, cuestionarios: number) {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const consulta = partes.join('?')
      if (consulta.includes('ai_usage_log')) return [{ total: cuestionarios }]
      return [plan]
    })
  }
  const pruebaVencida = { plan_nivel: 0, plan_vence_el: '2020-01-31T00:00:00Z', prueba_iniciada_el: '2020-01-01T00:00:00Z' }

  it('prueba vencida con 2 alumnos: gratis, sin fecha, y genera', async () => {
    base(pruebaVencida, 5)
    contarAlumnosDelDocente.mockResolvedValue(2)
    const resumen = await resumenDelPlan('d1', 'd@x.com')
    expect(resumen).toMatchObject({ estado: 'gratis', cupo: 2, alumnos: 2, venceEl: null, diasRestantes: null, cuestionarios: 5 })
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true })).toBeNull()
  })

  it('en el tope de cuestionarios: 402 tope_cuestionarios, ofreciendo 1 bloque', async () => {
    base(pruebaVencida, 20)
    contarAlumnosDelDocente.mockResolvedValue(2)
    const respuesta = await bloqueoParaGenerar('d1', 'd@x.com', { questions: [] }, { cuestionario: true })
    expect(respuesta?.status).toBe(402)
    expect((await respuesta!.json()).plan).toMatchObject({ motivo: 'tope_cuestionarios', siguiente: { nivel: 1 } })
  })

  it('crear una materia o un grupo no consume el tope, ni lo consulta', async () => {
    base(pruebaVencida, 20)
    contarAlumnosDelDocente.mockResolvedValue(2)
    expect(await bloqueoParaGenerar('d1', 'd@x.com')).toBeNull()
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((q) => q.includes('ai_usage_log'))).toBe(false)
  })

  it('la cuenta de cuestionarios mira 30 días, quiz_generation y no los errores', async () => {
    base(pruebaVencida, 0)
    contarAlumnosDelDocente.mockResolvedValue(2)
    await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true })
    const llamada = sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('ai_usage_log'))!
    const consulta = (llamada[0] as TemplateStringsArray).join('?')
    expect(consulta).toMatch(/endpoint = 'quiz_generation'/)
    expect(consulta).toMatch(/status <> 'error'/)
    expect(llamada).toContain(30)
  })

  it('con 3 alumnos: solo lectura, 402 vencido', async () => {
    base(pruebaVencida, 0)
    contarAlumnosDelDocente.mockResolvedValue(3)
    const respuesta = await bloqueoParaGenerar('d1', 'd@x.com')
    expect((await respuesta!.json()).plan).toMatchObject({ motivo: 'vencido', estado: 'vencido' })
  })

  it('gratis con 2: el 3.º alumno recibe 402 sin_cupo', async () => {
    base(pruebaVencida, 0)
    contarAlumnosDelDocente.mockResolvedValue(2)
    const respuesta = await bloqueoParaSumarAlumno('d1', 'd@x.com')
    expect((await respuesta!.json()).plan).toMatchObject({ motivo: 'sin_cupo', estado: 'gratis', cupo: 2 })
  })

  it('con la prueba vigente, generar no cuenta alumnos ni cuestionarios', async () => {
    base({ plan_nivel: 0, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: '2098-12-02T00:00:00Z' }, 99)
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true })).toBeNull()
    expect(contarAlumnosDelDocente).not.toHaveBeenCalled()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('sin la 026, sigue exento: ni cuenta ni frena', async () => {
    sqlMock.mockRejectedValue(columnaInexistente)
    contarAlumnosDelDocente.mockResolvedValue(500)
    expect((await resumenDelPlan('d1', 'd@x.com')).estado).toBe('exento')
    expect(await bloqueoParaGenerar('d1', 'd@x.com', {}, { cuestionario: true })).toBeNull()
    expect(await bloqueoParaSumarAlumno('d1', 'd@x.com')).toBeNull()
  })
})

describe('docente nuevo (H3)', () => {
  it('sale de users.created_at contra el corte del rediseño', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: null, prueba_iniciada_el: null, created_at: '2026-08-01T00:00:00Z' }])
    expect((await resumenDelPlan('d1', 'd@x.com')).docenteNuevo).toBe(false)
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: null, prueba_iniciada_el: null, created_at: '2026-11-17T00:00:00Z' }])
    expect((await resumenDelPlan('d1', 'd@x.com')).docenteNuevo).toBe(true)
  })
})

describe('lineaDeAcreditacion', () => {
  it('dice quién, cuándo, qué nivel, hasta cuándo y la nota', () => {
    const linea = lineaDeAcreditacion({
      nivel: 2,
      venceEl: new Date('2026-12-16T15:00:00Z'),
      nota: '  transferencia\nMercadoPago  ',
      acreditadoPor: 'mauro@x.com',
      ahora: new Date('2026-11-16T15:00:00Z'),
    })
    expect(linea).toBe('16/11/2026 · mauro@x.com acreditó nivel 2 hasta el 16/12/2026 · transferencia MercadoPago')
  })
})

describe('iniciarPrueba (G2)', () => {
  it('una vez arrancada, el resumen ya no pide el aviso', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 0, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: '2026-11-16T00:00:00Z' }])
    expect((await resumenDelPlan('d1', 'd@x.com')).avisoDePruebaPendiente).toBe(false)
  })

  it('la cuenta exenta no arranca nada ni toca la base', async () => {
    process.env.ADMIN_EMAILS = 'dueno@x.com'
    const { iniciarPrueba } = await import('./planes-server')
    expect(await iniciarPrueba('d1', 'dueno@x.com')).toBe(false)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('AA1 · con MAESTRIA_PRUEBA_DIAS en 0 (o sin la variable) no arranca nada ni toca la base', async () => {
    const { iniciarPrueba } = await import('./planes-server')
    sqlMock.mockResolvedValue([{ id: 'd1' }])
    expect(await iniciarPrueba('d1', 'd@x.com')).toBe(false)
    vi.stubEnv('MAESTRIA_PRUEBA_DIAS', '0')
    expect(await iniciarPrueba('d1', 'd@x.com')).toBe(false)
    expect(sqlMock).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })

  it('AA1 · con MAESTRIA_PRUEBA_DIAS en 30, arranca 30 días', async () => {
    vi.stubEnv('MAESTRIA_PRUEBA_DIAS', '30')
    const { iniciarPrueba } = await import('./planes-server')
    sqlMock.mockResolvedValue([{ id: 'd1' }])
    expect(await iniciarPrueba('d1', 'd@x.com')).toBe(true)
    expect(sqlMock.mock.calls[0].slice(1)).toContain(30)
    vi.unstubAllEnvs()
  })

  it('sólo escribe si la prueba no arrancó: el UPDATE lleva la guarda', async () => {
    vi.stubEnv('MAESTRIA_PRUEBA_DIAS', '30')
    const { iniciarPrueba } = await import('./planes-server')
    sqlMock.mockResolvedValue([])
    expect(await iniciarPrueba('d1', 'd@x.com')).toBe(false)
    const consulta = (sqlMock.mock.calls[0][0] as TemplateStringsArray).join('?')
    expect(consulta).toMatch(/prueba_iniciada_el IS NULL/)
    expect(consulta).toMatch(/plan_vence_el IS NULL/)
    vi.unstubAllEnvs()
  })
})

describe('AP1 · lugares para importar', () => {
  it('activo con 3 de 5: quedan 2, y el límite es sin_cupo', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2099-01-01T00:00:00Z', prueba_iniciada_el: null }])
    contarAlumnosDelDocente.mockResolvedValue(3)
    const { libres, limite } = await lugaresParaImportar('d1', 'd@x.com')
    expect(libres).toBe(2)
    expect(limite?.plan.motivo).toBe('sin_cupo')
  })
  it('vencido: ninguno', async () => {
    sqlMock.mockResolvedValue([{ plan_nivel: 1, plan_vence_el: '2020-01-01T00:00:00Z', prueba_iniciada_el: null }])
    contarAlumnosDelDocente.mockResolvedValue(3)
    expect((await lugaresParaImportar('d1', 'd@x.com')).libres).toBe(0)
  })
  it('exento: sin tope', async () => {
    sqlMock.mockRejectedValue(columnaInexistente)
    expect(await lugaresParaImportar('d1', 'd@x.com')).toEqual({ libres: null, limite: null })
  })
})
