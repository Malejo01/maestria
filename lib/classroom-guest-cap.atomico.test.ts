/** LS327b · crear el invitado y contar el tope del grupo van juntos, bajo un candado por grupo. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { textos, resultado, transaction } = vi.hoisted(() => {
  const textos: { texto: string; valores: unknown[] }[] = []
  const resultado = { usuarioInsertado: true, miembroInsertado: true }
  const transaction = vi.fn(async (consultas: unknown[]) => {
    return consultas.map((c) => {
      const q = c as { texto: string }
      if (q.texto.includes('INSERT INTO users')) return resultado.usuarioInsertado ? [{ id: 'x' }] : []
      if (q.texto.includes('INSERT INTO classroom_members')) return resultado.miembroInsertado ? [{ user_id: 'x' }] : []
      return []
    })
  })
  return { textos, resultado, transaction }
})

vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const q = { texto: strings.join('?'), valores }
      textos.push(q)
      return q
    },
    { transaction },
  ),
}))

import { crearInvitadoEnGrupo } from './classroom-guest-cap'

beforeEach(() => {
  textos.length = 0
  transaction.mockClear()
  resultado.usuarioInsertado = true
  resultado.miembroInsertado = true
})

describe('crearInvitadoEnGrupo', () => {
  it('manda en UNA transacción: candado del grupo, alta condicional del invitado y de su membresía', async () => {
    const ok = await crearInvitadoEnGrupo({ classroomId: 2, guestId: 'guest_a', nombre: 'Alumno 1', limite: 60 })
    expect(ok).toBe(true)
    expect(transaction).toHaveBeenCalledTimes(1)
    const [lock, usuario, miembro] = transaction.mock.calls[0][0] as { texto: string; valores: unknown[] }[]
    expect(lock.texto).toContain('pg_advisory_xact_lock')
    expect(lock.valores.join('|')).toContain('2')
    expect(usuario.texto).toContain('INSERT INTO users')
    expect(usuario.texto).toMatch(/WHERE[\s\S]*COUNT\(\*\)[\s\S]*</)
    expect(usuario.valores).toContain(60)
    expect(miembro.texto).toContain('INSERT INTO classroom_members')
  })

  it('con el tope lleno no inserta y devuelve false', async () => {
    resultado.usuarioInsertado = false
    resultado.miembroInsertado = false
    expect(await crearInvitadoEnGrupo({ classroomId: 2, guestId: 'guest_a', nombre: 'A', limite: 60 })).toBe(false)
  })
})
