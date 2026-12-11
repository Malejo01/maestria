import { describe, expect, it } from 'vitest'
import { leerDestinatariosDelPedido, respuestaDelMotivo, MAXIMO_DE_DESTINATARIOS } from '@/lib/destinatarios-pedido'
import { MANDAR_A_ALUMNOS } from '@/lib/textos'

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
    expect(respuestaDelMotivo('alumnoAjeno')).toEqual({ status: 400, error: MANDAR_A_ALUMNOS.errores.alumnoAjeno })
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
