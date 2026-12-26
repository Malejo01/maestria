import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { armarCobro, descuentoDelInstituto, estadoDelPago, firmaValida, leerPedido, mejorDescuento, nuevoVencimiento, precioDeLista } from './pagos'

const ENV = {
  MAESTRIA_PRECIO_MENSUAL_BLOQUE: '20000',
  MAESTRIA_PRECIO_PASE_BLOQUE: '50000',
  MAESTRIA_PRECIO_AULA_CURSO: '15000',
  MAESTRIA_PRECIO_AULA_CURSO_ADICIONAL: '10000',
  MAESTRIA_PRECIO_PASE_ALUMNO: '6000',
}

describe('C2 · el pedido', () => {
  it('sólo lo que tiene sentido', () => {
    expect(leerPedido({ plan: 'particular', forma: 'mensual', cantidad: 1 })).toEqual({ plan: 'particular', forma: 'mensual', cantidad: 1 })
    expect(leerPedido({ plan: 'aula', forma: 'mensual', cantidad: '2' })).toEqual({ plan: 'aula', forma: 'mensual', cantidad: 2 })
    expect(leerPedido({ plan: 'particular', forma: 'mensual', cantidad: 9 })).toBeNull()
    expect(leerPedido({ plan: 'aula', forma: 'pase', cantidad: 1 })).toBeNull()
    // E2: el pase de alumno va con su materia personal, siempre.
    expect(leerPedido({ plan: 'pase_alumno', forma: 'pase', cantidad: 1 })).toBeNull()
    expect(leerPedido({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: '57' })).toEqual({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 })
    // E13: el pase sin alcance también dice la fecha calculada (examen + 7), y sin fecha de examen, hoy + 7.
    const pase = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as const
    expect(armarCobro(pase, null, ENV, { fechaExamen: '2027-02-15', hoy: new Date('2027-01-10T15:00:00Z') })?.descripcion).toBe('Pase por materia · hasta el 22/2/2027')
    expect(armarCobro(pase, null, ENV, { hoy: new Date('2027-01-10T15:00:00Z') })?.descripcion).toBe('Pase por materia · hasta el 17/1/2027')
    expect(leerPedido({ plan: 'otro', forma: 'mensual' })).toBeNull()
    expect(leerPedido(null)).toBeNull()
  })
})

describe('C2 · el monto lo calcula el servidor', () => {
  it('precio de lista desde las variables', () => {
    expect(precioDeLista({ plan: 'particular', forma: 'mensual', cantidad: 1 }, ENV)).toBe(20000)
    expect(precioDeLista({ plan: 'particular', forma: 'pase', cantidad: 2 }, ENV)).toBe(100000)
    expect(precioDeLista({ plan: 'aula', forma: 'mensual', cantidad: 2 }, ENV)).toBe(25000)
    expect(precioDeLista({ plan: 'pase_alumno', forma: 'pase', cantidad: 1 }, ENV)).toBe(6000)
  })

  it('con FUNDADORA-SIL (50 %): 1 bloque mensual = $10.000, por 30 días', () => {
    const cobro = armarCobro(
      { plan: 'particular', forma: 'mensual', cantidad: 1 },
      { ok: true, porcentaje: 50, nuevoUso: true, codigo: {} as never },
      ENV,
    )
    expect(cobro).toMatchObject({ montoLista: 20000, monto: 10000, dias: 30 })
    expect(cobro?.descripcion).toBe('Plan Particular · 1 bloque · mes')
  })

  it('un código rechazado no descuenta; sin precio cargado, null', () => {
    expect(armarCobro({ plan: 'particular', forma: 'mensual', cantidad: 1 }, { ok: false, motivo: 'vencido' }, ENV)?.monto).toBe(20000)
    expect(armarCobro({ plan: 'aula', forma: 'mensual', cantidad: 1 }, null, {})).toBeNull()
  })
})

describe('C2 · el vencimiento al acreditar', () => {
  const ahora = new Date('2026-11-22T12:00:00Z')
  it('con el plan vigente, suma desde el vencimiento (no se pierde lo que quedaba)', () => {
    expect(nuevoVencimiento('2026-12-01T12:00:00Z', 30, ahora).toISOString()).toBe('2026-12-31T12:00:00.000Z')
  })
  it('vencido o sin plan, desde ahora', () => {
    expect(nuevoVencimiento('2026-11-01T12:00:00Z', 30, ahora).toISOString()).toBe('2026-12-22T12:00:00.000Z')
    expect(nuevoVencimiento(null, 90, ahora).toISOString()).toBe('2027-02-20T12:00:00.000Z')
  })
})

describe('C2 · la firma del webhook', () => {
  const secreto = 'secreto-de-prueba'
  const firmar = (id: string, requestId: string, ts: string) =>
    `ts=${ts},v1=${createHmac('sha256', secreto).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex')}`

  it('válida', () => {
    expect(firmaValida({ firma: firmar('123', 'req-1', '1700000000'), requestId: 'req-1', dataId: '123', secreto })).toBe(true)
  })

  it('inválida: otro id, otra clave, sin firma o sin secreto', () => {
    expect(firmaValida({ firma: firmar('124', 'req-1', '1700000000'), requestId: 'req-1', dataId: '123', secreto })).toBe(false)
    expect(firmaValida({ firma: firmar('123', 'req-1', '1700000000'), requestId: 'req-1', dataId: '123', secreto: 'otro' })).toBe(false)
    expect(firmaValida({ firma: null, requestId: 'req-1', dataId: '123', secreto })).toBe(false)
    expect(firmaValida({ firma: firmar('123', 'req-1', '1'), requestId: 'req-1', dataId: '123', secreto: undefined })).toBe(false)
    expect(firmaValida({ firma: 'ts=1,v1=zz', requestId: 'req-1', dataId: '123', secreto })).toBe(false)
  })
})

describe('C2 · el estado de Mercado Pago', () => {
  it('approved, rejected, cancelado y el resto pendiente', () => {
    expect(estadoDelPago('approved')).toBe('aprobado')
    expect(estadoDelPago('rejected')).toBe('rechazado')
    expect(estadoDelPago('refunded')).toBe('cancelado')
    expect(estadoDelPago('in_process')).toBe('pendiente')
  })
})

/** COM3 · El descuento automático del instituto (montos y porcentajes inventados). */
describe('COM3 · descuentoDelInstituto', () => {
  it('lee un entero de 1 a 99 de la variable; cualquier otra cosa es sin descuento', () => {
    expect(descuentoDelInstituto({ MAESTRIA_DESCUENTO_INSTITUTO_PCT: '25' })).toBe(25)
    expect(descuentoDelInstituto({ MAESTRIA_DESCUENTO_INSTITUTO_PCT: ' 99 ' })).toBe(99)
    for (const crudo of ['', '0', '100', '150', 'abc', '25.5', '-5', undefined]) {
      expect(descuentoDelInstituto({ MAESTRIA_DESCUENTO_INSTITUTO_PCT: crudo })).toBeNull()
    }
    expect(descuentoDelInstituto({})).toBeNull()
  })
})

describe('COM3 · mejorDescuento (no se suman: queda el mayor)', () => {
  it('elige el mayor; con el mismo porcentaje gana el instituto (el código no se gasta)', () => {
    expect(mejorDescuento({ instituto: 25, codigo: 30 })).toEqual({ fuente: 'codigo', porcentaje: 30 })
    expect(mejorDescuento({ instituto: 25, codigo: 10 })).toEqual({ fuente: 'instituto', porcentaje: 25 })
    expect(mejorDescuento({ instituto: 25, codigo: 25 })).toEqual({ fuente: 'instituto', porcentaje: 25 })
    expect(mejorDescuento({ instituto: null, codigo: 10 })).toEqual({ fuente: 'codigo', porcentaje: 10 })
    expect(mejorDescuento({ instituto: 25, codigo: null })).toEqual({ fuente: 'instituto', porcentaje: 25 })
    expect(mejorDescuento({ instituto: null, codigo: null })).toEqual({ fuente: null, porcentaje: 0 })
  })
})

describe('COM3 · armarCobro con el descuento del instituto', () => {
  const PASE = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as const
  const LISTA = { MAESTRIA_PRECIO_PASE_ALUMNO: '1000' }
  const codigo = (porcentaje: number) => ({ ok: true as const, porcentaje, nuevoUso: false, codigo: { id: 3, codigo: 'X', fundadora: false } as never })

  it('lista 1000 y 25 %: monto 800 y queda marcado el beneficio', () => {
    const c = armarCobro(PASE, null, LISTA, { descuentoInstituto: 25 })
    expect(c).toMatchObject({ montoLista: 1000, monto: 800, descuentoInstituto: 25 })
  })
  it('con un código del 30 % gana el código (700), sin marca del instituto', () => {
    const c = armarCobro(PASE, codigo(30), LISTA, { descuentoInstituto: 25 })
    expect(c).toMatchObject({ montoLista: 1000, monto: 700 })
    expect(c?.descuentoInstituto ?? null).toBeNull()
  })
  it('con un código del 10 % gana el instituto (800)', () => {
    const c = armarCobro(PASE, codigo(10), LISTA, { descuentoInstituto: 25 })
    expect(c).toMatchObject({ monto: 800, descuentoInstituto: 25 })
  })
  it('sin el descuento (materia que no es del instituto) cobra la lista', () => {
    expect(armarCobro(PASE, null, LISTA, { descuentoInstituto: null })).toMatchObject({ monto: 1000 })
    expect(armarCobro(PASE, null, LISTA)).toMatchObject({ monto: 1000 })
  })
  it('el descuento del instituto solo vale para el pase de una materia', () => {
    const c = armarCobro({ plan: 'particular', forma: 'mensual', cantidad: 1 }, null, { MAESTRIA_PRECIO_MENSUAL_BLOQUE: '1000' }, { descuentoInstituto: 25 })
    expect(c).toMatchObject({ monto: 1000 })
  })
})

describe('COM4c · el pedido con alcance y su cobro (montos inventados)', () => {
  const ENV_PASES = {
    MAESTRIA_PRECIO_PASE_ALUMNO: '6000',
    MAESTRIA_PRECIO_PASE_MESA_MATERIA: '1000',
    MAESTRIA_PRECIO_PASE_MESA_TODAS: '2000',
    MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: '3000',
  }
  const base = { plan: 'pase_alumno', forma: 'pase', materia: 7 }

  it('leerPedido acepta los tres alcances y rechaza cualquier otro', () => {
    expect(leerPedido({ ...base, alcance: 'mesa_todas' })).toEqual({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7, alcance: 'mesa_todas' })
    expect(leerPedido({ ...base, alcance: 'mesa_materia' })?.alcance).toBe('mesa_materia')
    expect(leerPedido({ ...base, alcance: 'cuatrimestral' })?.alcance).toBe('cuatrimestral')
    expect(leerPedido({ ...base, alcance: 'anual' })).toBeNull()
    expect(leerPedido({ ...base, alcance: ['mesa_todas'] })).toBeNull()
    // Sin alcance, el pedido de siempre (sin la clave).
    expect(leerPedido(base)).toEqual({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7 })
  })

  it('el alcance es solo del pase del alumno y siempre lleva su materia', () => {
    expect(leerPedido({ plan: 'particular', forma: 'mensual', cantidad: 1, alcance: 'mesa_todas' })).toBeNull()
    expect(leerPedido({ plan: 'pase_alumno', forma: 'pase', alcance: 'mesa_todas' })).toBeNull()
  })

  it('el precio de lista sale de la variable de cada alcance, no de la del pase de siempre', () => {
    const pedido = (alcance?: 'mesa_materia' | 'mesa_todas' | 'cuatrimestral') => ({ plan: 'pase_alumno' as const, forma: 'pase' as const, cantidad: 1, materia: 7, ...(alcance ? { alcance } : {}) })
    expect(precioDeLista(pedido(), ENV_PASES)).toBe(6000)
    expect(precioDeLista(pedido('mesa_materia'), ENV_PASES)).toBe(1000)
    expect(precioDeLista(pedido('mesa_todas'), ENV_PASES)).toBe(2000)
    expect(precioDeLista(pedido('cuatrimestral'), ENV_PASES)).toBe(3000)
    // Sin la variable de ese pase no hay precio, aunque haya la del pase de siempre.
    expect(precioDeLista(pedido('cuatrimestral'), { ...ENV_PASES, MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: undefined })).toBeNull()
  })

  it('el cobro lleva el alcance, el turno y el hasta, y la descripción dice hasta cuándo', () => {
    const cobro = armarCobro(
      { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7, alcance: 'mesa_todas' },
      null,
      ENV_PASES,
      { descuentoInstituto: 25, turno: { nombre: 'Mesa de marzo', hasta: '2027-03-12' } },
    )
    expect(cobro).toMatchObject({ montoLista: 2000, monto: 1500, alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', descuentoInstituto: 25 })
    expect(cobro?.descripcion).toBe('Pase · Todas mis materias de esta mesa · hasta el 12/3/2027')
  })

  it('una materia por mesa sin turno en el calendario cae a la fecha de siempre (examen + 7)', () => {
    const cobro = armarCobro({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7, alcance: 'mesa_materia' }, null, ENV_PASES, { fechaExamen: '2027-02-15', hoy: new Date('2027-01-10T15:00:00Z') })
    expect(cobro).toMatchObject({ montoLista: 1000, monto: 1000 })
    expect(cobro?.hasta).toBeUndefined()
    // E13: la fecha calculada (examen + 7), no «hasta el examen + 7 días».
    expect(cobro?.descripcion).toBe('Pase · Una materia por mesa · hasta el 22/2/2027')
  })

  it('sin turno y sin fecha de examen, la fecha es hoy + 7 en Argentina', () => {
    // 01:00 UTC del 11/1 todavía es el 10/1 en Argentina.
    const cobro = armarCobro({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 7, alcance: 'mesa_materia' }, null, ENV_PASES, { hoy: new Date('2027-01-11T01:00:00Z') })
    expect(cobro?.descripcion).toBe('Pase · Una materia por mesa · hasta el 17/1/2027')
  })
})
