import { describe, expect, it } from 'vitest'
import {
  alternarVisibles,
  claveDeInvitacion,
  claveDeMiembro,
  contarElegidos,
  destinatariosDe,
  filtrarElegibles,
  aQuienLlego,
  listaEnFrase,
  nombreDePila,
  nombresDe,
  resumenDeElegidos,
  tareasMandables,
  todosLosVisiblesElegidos,
  type AlumnoElegible,
} from '@/lib/elegir-alumnos'

const alumno = (nombre: string, userId: string | null, invitacionId: number | null = null): AlumnoElegible => ({
  clave: userId ? claveDeMiembro(userId) : claveDeInvitacion(invitacionId!),
  userId,
  invitacionId,
  nombre,
  pendiente: !userId,
})

const LISTA = [alumno('Mónica Pérez', 'u1'), alumno('Álvaro Núñez', 'u2'), alumno('Camila Ríos', null, 7)]

describe('AS2 · filtrar alumnos sin mayúsculas ni tildes', () => {
  it('sin texto, todos', () => {
    expect(filtrarElegibles(LISTA, '')).toHaveLength(3)
    expect(filtrarElegibles(LISTA, '   ')).toHaveLength(3)
  })
  it('ignora tildes y mayúsculas, en cualquier parte del nombre', () => {
    expect(filtrarElegibles(LISTA, 'MONICA').map((a) => a.nombre)).toEqual(['Mónica Pérez'])
    expect(filtrarElegibles(LISTA, 'nunez').map((a) => a.nombre)).toEqual(['Álvaro Núñez'])
    expect(filtrarElegibles(LISTA, 'alv').map((a) => a.nombre)).toEqual(['Álvaro Núñez'])
    expect(filtrarElegibles(LISTA, 'ríos').map((a) => a.nombre)).toEqual(['Camila Ríos'])
  })
  it('sin coincidencias: vacío', () => {
    expect(filtrarElegibles(LISTA, 'zzz')).toEqual([])
  })
})

describe('AS2 · contar y armar destinatarios', () => {
  it('cuenta sólo a los que siguen en la lista', () => {
    const elegidos = new Set([claveDeMiembro('u1'), claveDeMiembro('ya-no-esta')])
    expect(contarElegidos(LISTA, elegidos)).toBe(1)
    expect(contarElegidos(LISTA, new Set([claveDeMiembro('u1'), claveDeInvitacion(7)]))).toBe(2)
    expect(contarElegidos(LISTA, new Set())).toBe(0)
  })
  it('destinatarios: userId para miembros, invitacionId para invitados, en el orden de la lista', () => {
    const elegidos = new Set([claveDeInvitacion(7), claveDeMiembro('u2')])
    expect(destinatariosDe(LISTA, elegidos)).toEqual([{ userId: 'u2' }, { invitacionId: 7 }])
    expect(destinatariosDe(LISTA, new Set())).toEqual([])
  })
  it('marcar y sacar a los visibles no toca a los demás', () => {
    const visibles = filtrarElegibles(LISTA, 'a')
    const previo = new Set([claveDeMiembro('u1')])
    const marcado = alternarVisibles(previo, [LISTA[1]], true)
    expect(marcado.has(claveDeMiembro('u1'))).toBe(true)
    expect(marcado.has(claveDeMiembro('u2'))).toBe(true)
    expect(todosLosVisiblesElegidos([LISTA[1]], marcado)).toBe(true)
    expect(alternarVisibles(marcado, [LISTA[1]], false).has(claveDeMiembro('u2'))).toBe(false)
    expect(todosLosVisiblesElegidos([], marcado)).toBe(false)
    expect(visibles.length).toBeGreaterThan(0)
  })
})

describe('AS2 · tareas que se pueden mandar a un alumno', () => {
  const t = (id: number, extra: Record<string, unknown> = {}) => ({ id, teacher_program_id: 5, status: 'saved', tipo: 'tarea', borrador: null, ...extra })
  it('guardadas de la materia: sí; borradores, sin aprobar, diagnósticos y de otra materia: no', () => {
    const lista = [
      t(1),
      t(2, { borrador: 'true' }),
      t(3, { status: 'pending_share' }),
      t(4, { tipo: 'diagnostico' }),
      t(5, { teacher_program_id: 9 }),
      t(6, { tipo: null }),
    ]
    expect(tareasMandables(lista, 5).map((x) => x.id)).toEqual([1, 6])
  })
})

describe('AS7b · nombres de los elegidos', () => {
  it('nombresDe respeta el orden de la lista', () => {
    expect(nombresDe(LISTA, new Set(['i:7', 'u:u1']))).toEqual(['Mónica Pérez', 'Camila Ríos'])
  })
  it('aQuienLlego: uno, dos o más', () => {
    expect(aQuienLlego(['Ana Pérez'])).toBe('Ana Pérez')
    expect(aQuienLlego(['Ana Pérez', 'Hugo Paz'])).toBe('Ana Pérez y Hugo Paz')
    expect(aQuienLlego(['Ana Pérez', 'Hugo Paz', 'Cleo Díaz', 'Ema Ríos'])).toBe('Ana Pérez y 3 más')
    expect(aQuienLlego([])).toBe('')
  })
  it('nombreDePila y listaEnFrase', () => {
    expect(nombreDePila('  Ana María Pérez ')).toBe('Ana')
    expect(listaEnFrase(['Cleo Díaz', 'Hugo Paz', 'Karina Soto'])).toBe('Cleo Díaz, Hugo Paz y Karina Soto')
    expect(listaEnFrase(['Cleo Díaz', 'Hugo Paz'])).toBe('Cleo Díaz y Hugo Paz')
  })
  it('resumenDeElegidos corta y cuenta lo que sobra', () => {
    expect(resumenDeElegidos([1, 2, 3], 5)).toEqual({ vistos: [1, 2, 3], restantes: 0 })
    expect(resumenDeElegidos([1, 2, 3, 4, 5, 6, 7], 5)).toEqual({ vistos: [1, 2, 3, 4, 5], restantes: 2 })
  })
})

describe('CE4 · contexto de actividad', () => {
  it('suma tema flojo, flojos y última actividad sin tocar a los invitados', async () => {
    const { conContextoDeActividad, clavesDeLosFlojosEn } = await import('@/lib/elegir-alumnos')
    const base = [
      { clave: 'u:a', userId: 'a', invitacionId: null, nombre: 'Ana', pendiente: false },
      { clave: 'i:1', userId: null, invitacionId: 1, nombre: 'Inv', pendiente: true },
    ]
    const temas = new Map([
      ['a', [
        { tema: 'Ecuaciones', correctas: 1, calificadas: 6, estado: 'flojo' as const },
        { tema: 'Fracciones', correctas: 0, calificadas: 2, estado: 'sin_datos' as const },
      ]],
    ])
    const r = conContextoDeActividad(base, temas, new Map([['a', '2026-12-10T10:00:00.000Z']]))
    expect(r[0]).toMatchObject({ temaFlojo: 'Ecuaciones', flojos: ['Ecuaciones', 'Fracciones'], ultimaVez: '2026-12-10T10:00:00.000Z' })
    expect(r[1]).toEqual(base[1])
    expect(clavesDeLosFlojosEn(r, ['fracciones'])).toEqual(['u:a'])
    expect(clavesDeLosFlojosEn(r, ['Otra'])).toEqual([])
  })
})

describe('CE2 · quien solo «empieza flojo»', () => {
  it('lleva temaEmpiezaFlojo y no temaFlojo', async () => {
    const { conContextoDeActividad } = await import('@/lib/elegir-alumnos')
    const base = [{ clave: 'u:a', userId: 'a', invitacionId: null, nombre: 'Ana', pendiente: false }]
    const temas = new Map([['a', [{ tema: 'Fracciones', correctas: 0, calificadas: 2, estado: 'sin_datos' as const }]]])
    const [ana] = conContextoDeActividad(base, temas, new Map())
    expect(ana.temaFlojo).toBeNull()
    expect(ana.temaEmpiezaFlojo).toBe('Fracciones')
    expect(ana.flojos).toEqual(['Fracciones'])
  })
})

describe('CE7b · la línea de temas de cada alumno', () => {
  it('conContextoDeActividad separa los «Flojo» de los que «Empiezan flojo»', async () => {
    const { conContextoDeActividad } = await import('@/lib/elegir-alumnos')
    const base = [{ clave: 'u:a', userId: 'a', invitacionId: null, nombre: 'Ana', pendiente: false }]
    const temas = new Map([
      ['a', [
        { tema: 'Ecuaciones', correctas: 1, calificadas: 6, estado: 'flojo' as const },
        { tema: 'Proporcionalidad', correctas: 0, calificadas: 2, estado: 'sin_datos' as const },
        { tema: 'Fracciones', correctas: 5, calificadas: 6, estado: 'bien' as const },
      ]],
    ])
    const [ana] = conContextoDeActividad(base, temas as never, new Map())
    expect(ana.temasFlojo).toEqual(['Ecuaciones'])
    expect(ana.temasEmpiezanFlojo).toEqual(['Proporcionalidad'])
  })

  it('lineaDeTemas: flojo y empieza flojo, con tope de 2 y el resto contado', async () => {
    const { lineaDeTemas } = await import('@/lib/elegir-alumnos')
    expect(lineaDeTemas({ temasFlojo: ['Ecuaciones'], temasEmpiezanFlojo: ['Proporcionalidad'] })).toEqual({ flojo: ['Ecuaciones'], empieza: ['Proporcionalidad'], resto: 0 })
    expect(lineaDeTemas({ temasFlojo: ['A', 'B', 'C'], temasEmpiezanFlojo: ['D'] })).toEqual({ flojo: ['A', 'B'], empieza: [], resto: 2 })
    expect(lineaDeTemas({ temasFlojo: ['A'], temasEmpiezanFlojo: ['D', 'E'] })).toEqual({ flojo: ['A'], empieza: ['D'], resto: 1 })
    expect(lineaDeTemas({ temasFlojo: [], temasEmpiezanFlojo: [] })).toEqual({ flojo: [], empieza: [], resto: 0 })
  })

  it('lineaDeTemas: sin las listas nuevas usa los campos de un solo tema', async () => {
    const { lineaDeTemas } = await import('@/lib/elegir-alumnos')
    expect(lineaDeTemas({ temaFlojo: 'Ecuaciones', temaEmpiezaFlojo: null })).toEqual({ flojo: ['Ecuaciones'], empieza: [], resto: 0 })
    expect(lineaDeTemas({ temaFlojo: null, temaEmpiezaFlojo: 'Fracciones' })).toEqual({ flojo: [], empieza: ['Fracciones'], resto: 0 })
  })
})

describe('CE7b · destinatarios de la última entrega', () => {
  it('clavesDeDestinatarios arma las claves de miembros e invitaciones, sin repetir', async () => {
    const { clavesDeDestinatarios } = await import('@/lib/elegir-alumnos')
    expect(clavesDeDestinatarios([{ user_id: 'u1', invitation_id: null }, { user_id: null, invitation_id: 7 }, { user_id: 'u1', invitation_id: null }, { user_id: null, invitation_id: null }])).toEqual(['u:u1', 'i:7'])
    expect(clavesDeDestinatarios([])).toEqual([])
  })
})
