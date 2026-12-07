import { describe, expect, it } from 'vitest'
import {
  alternarVisibles,
  claveDeInvitacion,
  claveDeMiembro,
  contarElegidos,
  destinatariosDe,
  filtrarElegibles,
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
