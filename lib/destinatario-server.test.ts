/**
 * LS290 · Un invitado que crea su cuenta se lleva lo individual que tenía: las tareas para varios alumnos (052) también.
 * Si la fila de la lista quedara con el id del invitado, la tarea seguiría siendo «para varios» pero la cuenta nueva
 * ya no estaría en la lista y dejaría de verla.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sentencias: [] as string[], hay052: true, hay028: true }))
vi.mock('@/lib/db', () => {
  const texto = (strings: TemplateStringsArray) => strings.join('?').replace(/\s+/g, ' ').trim()
  const sql = Object.assign(
    async (strings: TemplateStringsArray) => {
      const t = texto(strings)
      m.sentencias.push(t)
      if (t.includes("to_regclass('classroom_assignment_alumnos')")) return [{ tabla: m.hay052 ? 'classroom_assignment_alumnos' : null, marca: m.hay052 }]
      if (t.includes('LIMIT 0') && !m.hay028) throw Object.assign(new Error('no existe'), { code: '42703' })
      return []
    },
    {
      transaction: async (consultas: Promise<unknown>[]) => Promise.all(consultas),
    },
  )
  return { sql }
})

// tieneLa052 recuerda el sí en el módulo: cada prueba lo carga de nuevo.
async function traspasarDeInvitadoACuenta(a: string, b: string) {
  vi.resetModules()
  return (await import('@/lib/destinatario-server')).traspasarDeInvitadoACuenta(a, b)
}

beforeEach(() => {
  m.sentencias = []
  m.hay052 = true
  m.hay028 = true
})

describe('LS290 · traspasarDeInvitadoACuenta', () => {
  it('con la 052, las listas de «tarea para varios» del invitado pasan a la cuenta y no queda fila con el invitado', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const lista = m.sentencias.filter((s) => s.includes('classroom_assignment_alumnos') && !s.includes('to_regclass'))
    expect(lista.some((s) => /UPDATE classroom_assignment_alumnos/.test(s))).toBe(true)
    expect(lista.some((s) => /DELETE FROM classroom_assignment_alumnos WHERE user_id =/.test(s))).toBe(true)
  })

  it('sin la 052 no toca esa tabla', async () => {
    m.hay052 = false
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.filter((s) => /classroom_assignment_alumnos/.test(s) && !s.includes('to_regclass'))).toEqual([])
  })

  it('sigue pasando las tareas y los diagnósticos individuales (028)', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => /UPDATE classroom_assignments SET solo_user_id/.test(s))).toBe(true)
    expect(m.sentencias.some((s) => /UPDATE diagnosticos SET user_id/.test(s))).toBe(true)
  })

  it('sin la 028 igual pasa la lista de la 052', async () => {
    m.hay028 = false
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => /UPDATE classroom_assignment_alumnos/.test(s))).toBe(true)
    expect(m.sentencias.some((s) => /UPDATE classroom_assignments SET solo_user_id/.test(s))).toBe(false)
  })
})
