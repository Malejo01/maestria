import { describe, expect, it } from 'vitest'
import { tituloEnLista } from './titulo-de-borrador'

const ZONA = 'America/Argentina/Buenos_Aires'
describe('AU6c · tituloEnLista', () => {
  it('un borrador lleva la hora de creación', () => {
    expect(tituloEnLista({ title: 'Matemática - Ejercicios - 7/12/2026', borrador: true, createdAt: '2026-12-07T17:32:00Z' }, ZONA)).toBe('Matemática - Ejercicios - 7/12/2026 · 14:32')
  })
  it('sin zona explícita usa la de Buenos Aires (igual en servidor y navegador)', () => {
    expect(tituloEnLista({ title: 'T', borrador: true, createdAt: '2026-12-07T17:32:00Z' })).toBe('T · 14:32')
  })
  it('lo ya guardado queda con su título', () => {
    expect(tituloEnLista({ title: 'Matemática - Ejercicios - 7/12/2026', borrador: false, createdAt: '2026-12-07T17:32:00Z' }, ZONA)).toBe('Matemática - Ejercicios - 7/12/2026')
  })
  it('sin fecha válida, el título tal cual', () => {
    expect(tituloEnLista({ title: 'T', borrador: true, createdAt: 'x' })).toBe('T')
    expect(tituloEnLista({ title: 'T', borrador: true })).toBe('T')
  })
})
