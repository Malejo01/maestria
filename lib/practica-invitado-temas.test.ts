import { describe, expect, it } from 'vitest'
import { permisoDePracticaDelInvitado, type GrupoDelInvitado } from './practica-invitado'

const grupo = (extra: Partial<GrupoDelInvitado> = {}): GrupoDelInvitado => ({
  teacherProgramId: 7,
  subjectName: 'Matemática',
  nivel: 'Secundario',
  grado: '4to Año',
  abierto: true,
  practicaInvitados: true,
  units: [{ id: 'u1', name: 'Álgebra', topics: [{ id: 'a', name: 'Ecuaciones' }, { id: 'b', name: 'Funciones' }] }, { id: 'u2', name: 'Geo', topics: [{ id: 'c', name: 'Geometría' }] }],
  ...extra,
})
const pedir = (...ids: string[]) => ({ teacherProgramId: 7, topics: ids.map((id) => ({ id, name: 'x' })) })

describe('AK1 · el invitado practica sólo los temas que el docente abrió', () => {
  it('sin lista (o sin la 056): todo el temario, como antes', () => {
    expect(permisoDePracticaDelInvitado(pedir('c'), [grupo()]).permitida).toBe(true)
    expect(permisoDePracticaDelInvitado(pedir('c'), [grupo({ temasAbiertos: null })]).permitida).toBe(true)
  })

  it('con lista: un tema abierto vale; uno cerrado se rechaza como fuera del temario', () => {
    const g = grupo({ temasAbiertos: ['a'] })
    expect(permisoDePracticaDelInvitado(pedir('a'), [g]).permitida).toBe(true)
    expect(permisoDePracticaDelInvitado(pedir('a', 'c'), [g])).toEqual({ permitida: false, motivo: 'fuera_del_temario' })
    expect(permisoDePracticaDelInvitado(pedir('b'), [g])).toEqual({ permitida: false, motivo: 'fuera_del_temario' })
  })

  it('lo que llega al prompt (unidades) también se recorta a lo abierto', () => {
    const permiso = permisoDePracticaDelInvitado(pedir('a'), [grupo({ temasAbiertos: ['a', 'c'] })])
    if (!permiso.permitida) throw new Error('debía permitir')
    expect(permiso.unidades.flatMap((u) => u.topics.map((t) => t.id))).toEqual(['a', 'c'])
  })

  it('dos grupos del mismo programa: vale lo abierto en cualquiera; si uno abre todo, todo', () => {
    const a = grupo({ temasAbiertos: ['a'] })
    const b = grupo({ temasAbiertos: ['c'] })
    expect(permisoDePracticaDelInvitado(pedir('c'), [a, b]).permitida).toBe(true)
    expect(permisoDePracticaDelInvitado(pedir('b'), [a, b]).permitida).toBe(false)
    expect(permisoDePracticaDelInvitado(pedir('b'), [a, grupo()]).permitida).toBe(true)
  })

  it('un grupo con la práctica de invitados apagada no suma sus temas', () => {
    const apagado = grupo({ practicaInvitados: false, temasAbiertos: ['b'] })
    const prendido = grupo({ temasAbiertos: ['a'] })
    expect(permisoDePracticaDelInvitado(pedir('b'), [apagado, prendido]).permitida).toBe(false)
  })
})
