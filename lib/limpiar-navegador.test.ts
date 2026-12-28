// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { limpiarLoDeLaPersona } from './limpiar-navegador'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('EQE2.2 · al borrar la cuenta se limpia lo suyo del navegador', () => {
  it('lo de la persona se va; lo de otra y lo del aparato quedan', () => {
    for (const clave of ['maestria:pendiente:u1:x', 'maestria:borrador-local:u1:nota', 'maestria-storage', 'maestria:pendiente:u2:y', 'maestria:borrador-local:u2:nota', 'tema']) {
      localStorage.setItem(clave, '1')
    }
    sessionStorage.setItem('maestria:viewer-id', 'u1')
    limpiarLoDeLaPersona('u1')
    expect(Object.keys(localStorage).sort()).toEqual(['maestria:borrador-local:u2:nota', 'maestria:pendiente:u2:y', 'tema'])
    expect(sessionStorage.length).toBe(0)
  })
})
