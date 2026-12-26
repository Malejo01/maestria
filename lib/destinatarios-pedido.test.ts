import { describe, expect, it } from 'vitest'
import { errorParaLaParticular, leerDestinatariosDelPedido, respuestaDelMotivo, MAXIMO_DE_DESTINATARIOS } from '@/lib/destinatarios-pedido'
import { MANDAR_A_ALUMNOS, TAREA_PARA_VARIOS } from '@/lib/textos'

describe('AS2 · leer destinatarios del pedido', () => {
  it('sin el campo: al grupo, como siempre', () => {
    expect(leerDestinatariosDelPedido(undefined)).toEqual({ ok: true, alumnos: null })
    expect(leerDestinatariosDelPedido(null)).toEqual({ ok: true, alumnos: null })
  })
  it('vacío: 400 «vacio»', () => {
    expect(leerDestinatariosDelPedido([])).toEqual({ ok: false, motivo: 'vacio' })
  })
  it('lee userId e invitacionId', () => {
    expect(leerDestinatariosDelPedido([{ userId: 'a' }, { invitacionId: 4 }])).toEqual({
      ok: true,
      alumnos: [{ userId: 'a' }, { invitacionId: 4 }],
    })
  })
  it('lo que no tiene forma de destinatario es inválido', () => {
    for (const malo of ['a', {}, [1], [{}], [{ userId: '' }], [{ userId: 3 }], [{ invitacionId: 0 }], [{ invitacionId: 1.5 }], [{ invitacionId: '2' }], [{ userId: 'a', invitacionId: 2 }], [null]]) {
      expect(leerDestinatariosDelPedido(malo)).toEqual({ ok: false, motivo: 'invalido' })
    }
  })
  it('demasiados: inválido', () => {
    const muchos = Array.from({ length: MAXIMO_DE_DESTINATARIOS + 1 }, (_, i) => ({ userId: `u${i}` }))
    expect(leerDestinatariosDelPedido(muchos)).toEqual({ ok: false, motivo: 'invalido' })
  })
})

describe('AS2 · el motivo se traduce a estado y texto', () => {
  it('alumno ajeno al grupo: 400', () => {
    expect(respuestaDelMotivo('alumnoAjeno')).toEqual({ status: 400, error: MANDAR_A_ALUMNOS.errores.alumnoAjeno, codigo: 'alumnoAjeno' })
  })
  it('ya asignada y sin 052: 409', () => {
    expect(respuestaDelMotivo('yaAsignada').status).toBe(409)
    expect(respuestaDelMotivo('sin052').status).toBe(409)
  })
  it('LS229c · sin aprobar: 409 con el texto y el código que usa la pantalla', () => {
    expect(respuestaDelMotivo('sinAprobar')).toEqual({ status: 409, error: 'Antes de mandarla, revisala y aprobala.', codigo: 'sin_aprobar' })
  })
  it('grupo ajeno: 404', () => {
    expect(respuestaDelMotivo('grupoAjeno').status).toBe(404)
  })
})

describe('EQB18.1 · cada motivo lleva un código estable', () => {
  it.each(['sinAlumnos', 'alumnoAjeno', 'fechas', 'sinPrograma', 'yaAsignada', 'yaCerro', 'sin052', 'grupoAjeno', 'cuestionarioAjeno', 'otraMateria', 'borrador', 'sinChequeo'] as const)(
    '%s: el código es el motivo',
    (motivo) => {
      expect(respuestaDelMotivo(motivo).codigo).toBe(motivo)
    },
  )
})

describe('EQB18.1 · la variante de la docente particular', () => {
  const E = MANDAR_A_ALUMNOS.errores
  const variantes = [
    ['yaAsignada', E.yaAsignada, E.yaAsignadaParticular],
    ['alumnoAjeno', E.alumnoAjeno, E.alumnoAjenoParticular],
    ['yaCerro', E.yaCerro, E.yaCerroParticular],
    ['yaMandada', TAREA_PARA_VARIOS.yaMandada, TAREA_PARA_VARIOS.yaMandadaParticular],
    ['yaIndividual', TAREA_PARA_VARIOS.diagnosticoIndividual, TAREA_PARA_VARIOS.diagnosticoIndividualParticular],
  ] as const

  it.each(variantes)('%s: se elige por código, diga lo que diga el texto', (codigo, _texto, particular) => {
    expect(errorParaLaParticular('otro texto del servidor', codigo)).toBe(particular)
  })
  it.each(variantes)('%s sin código (servidor viejo): se elige por el texto', (_codigo, texto, particular) => {
    expect(errorParaLaParticular(texto)).toBe(particular)
    expect(errorParaLaParticular(texto, null)).toBe(particular)
  })
  it('sin variante: queda el texto del servidor', () => {
    expect(errorParaLaParticular(E.fechas, 'fechas')).toBe(E.fechas)
    expect(errorParaLaParticular('cualquier cosa')).toBe('cualquier cosa')
    expect(errorParaLaParticular('cualquier cosa', 'toString')).toBe('cualquier cosa')
  })
})

describe('EQB18.1b y 18.2 · las variantes de mandar a todos no dicen «grupo»', () => {
  it.each([TAREA_PARA_VARIOS.yaMandadaParticular, TAREA_PARA_VARIOS.diagnosticoIndividualParticular])('%s', (texto) => {
    expect(texto).not.toMatch(/grupo/i)
  })
})
