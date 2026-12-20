import { describe, expect, it } from 'vitest'
import { clavePar, nombreParaComparar, paresDeNombreRepetido, urlDelLinkPersonal, venceElDelLinkPersonal } from '@/lib/links-personales'

describe('BS0b · el link personal', () => {
  it('vence a los 30 días', () => {
    const ahora = new Date('2026-12-21T12:00:00Z')
    expect(venceElDelLinkPersonal(ahora).toISOString()).toBe('2027-01-20T12:00:00.000Z')
  })
  it('la url cuelga de /aula/p y no repite la barra', () => {
    expect(urlDelLinkPersonal('https://maestria.app/', 'abc')).toBe('https://maestria.app/aula/p/abc')
  })
})

describe('BS0b2 · el mismo nombre en el grupo', () => {
  it('compara sin tildes, mayúsculas ni espacios de más', () => {
    expect(nombreParaComparar('  María   PÉREZ ')).toBe('maria perez')
  })
  it('el más antiguo es el viejo; los que entraron después, los nuevos', () => {
    const pares = paresDeNombreRepetido([
      { memberId: 9, nombre: 'maria perez' },
      { memberId: 3, nombre: 'María Pérez' },
      { memberId: 5, nombre: 'Juan' },
    ])
    expect(pares).toEqual([{ viejo: { memberId: 3, nombre: 'María Pérez' }, nuevo: { memberId: 9, nombre: 'maria perez' } }])
  })
  it('un par descartado («Son dos personas») no vuelve a salir', () => {
    const miembros = [{ memberId: 1, nombre: 'Ana' }, { memberId: 2, nombre: 'ana' }]
    expect(paresDeNombreRepetido(miembros, new Set([clavePar(1, 2)]))).toEqual([])
  })
  it('sin repetidos ni nombres vacíos, no hay pares', () => {
    expect(paresDeNombreRepetido([{ memberId: 1, nombre: 'Ana' }, { memberId: 2, nombre: '  ' }, { memberId: 3, nombre: ' ' }])).toEqual([])
  })
  it('tres con el mismo nombre: dos pares contra el más antiguo', () => {
    const pares = paresDeNombreRepetido([1, 2, 3].map((memberId) => ({ memberId, nombre: 'Ana' })))
    expect(pares.map((p) => [p.viejo.memberId, p.nuevo.memberId])).toEqual([[1, 2], [1, 3]])
  })
})
