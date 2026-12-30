import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS6 · «Recordarle»: la tarea pendiente del alumno. El doble de `sql` aplica a mano los filtros
 * que el SQL real hace en la base (docente, diagnóstico, ya empezada): lo que se prueba en serio acá
 * es la regla de destinatarios (028 y 052) que corre en JS.
 */
interface Tarea {
  id: number
  docente: string
  diagnostico?: boolean
  empezadaPor?: string[]
  soloUserId?: string | null
  materia?: number
  /** 052: usuarios de la lista; undefined = no es «para varios». */
  paraVarios?: string[]
}

const { db } = vi.hoisted(() => ({ db: { tareas: [] as Tarea[], con052: true } }))

vi.mock('@/lib/db', () => ({
  sql: async (_s: TemplateStringsArray, ...values: unknown[]) => {
    const [docente, userId] = values as [string, string]
    return db.tareas
      .filter((t) => t.docente === docente && !t.diagnostico && !(t.empezadaPor ?? []).includes(userId))
      .map((t) => ({ id: t.id, title: `Tarea ${t.id}`, due_at: null, join_code: 'ABC234', materia_id: t.materia ?? 9, solo_user_id: t.soloUserId ?? null, solo_invitacion_id: null }))
  },
}))

vi.mock('@/lib/destinatarios-server', () => ({
  conDestinatarios: async (filas: { id: number }[]) =>
    db.con052
      ? filas.map((f) => {
          const t = db.tareas.find((x) => x.id === f.id)
          return t?.paraVarios ? { ...f, para_varios: true, destinatarios: t.paraVarios.map((u) => ({ user_id: u, invitation_id: null })) } : f
        })
      : filas,
}))

import { leerTareaPendiente } from './alumnos-docente-server'

const base = { docente: 'd1' }

describe('leerTareaPendiente', () => {
  beforeEach(() => {
    db.tareas = []
    db.con052 = true
  })

  it('una tarea del grupo sin hacer cuenta', async () => {
    db.tareas = [{ id: 1, ...base }]
    expect(await leerTareaPendiente('d1', 'ana')).toMatchObject({ tarea: 'Tarea 1', codigo: 'ABC234', asignacionId: expect.any(Number) })
  })
  it('una tarea de la 052 para otros alumnos no cuenta; para este, sí', async () => {
    db.tareas = [{ id: 1, ...base, paraVarios: ['beto', 'cami'] }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
    db.tareas = [{ id: 1, ...base, paraVarios: ['ana', 'beto'] }]
    expect(await leerTareaPendiente('d1', 'ana')).not.toBeNull()
  })
  it('una tarea para varios con la lista vacía no la ve nadie', async () => {
    db.tareas = [{ id: 1, ...base, paraVarios: [] }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
  })
  it('una tarea individual (solo_user_id) de otro no cuenta', async () => {
    db.tareas = [{ id: 1, ...base, soloUserId: 'beto' }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
    db.tareas = [{ id: 1, ...base, soloUserId: 'ana' }]
    expect(await leerTareaPendiente('d1', 'ana')).not.toBeNull()
  })
  it('sin la 052 se ve como antes (del grupo)', async () => {
    db.con052 = false
    db.tareas = [{ id: 1, ...base, paraVarios: ['beto'] }]
    expect(await leerTareaPendiente('d1', 'ana')).not.toBeNull()
  })
  it('de otro docente no cuenta', async () => {
    db.tareas = [{ id: 1, docente: 'd2' }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
  })
  it('un diagnóstico no cuenta', async () => {
    db.tareas = [{ id: 1, ...base, diagnostico: true }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
  })
  it('una ya empezada no cuenta', async () => {
    db.tareas = [{ id: 1, ...base, empezadaPor: ['ana'] }]
    expect(await leerTareaPendiente('d1', 'ana')).toBeNull()
  })
  it('elige la primera visible, saltando las de otros', async () => {
    db.tareas = [{ id: 2, ...base, paraVarios: ['beto'] }, { id: 1, ...base }]
    expect(await leerTareaPendiente('d1', 'ana')).toMatchObject({ tarea: 'Tarea 1' })
  })
})

describe('EQC9.3 · pendientes en dos materias', () => {
  it('trae la más reciente de cada otra materia; dos de la misma materia cuentan una', async () => {
    db.tareas = [{ id: 3, ...base, materia: 9 }, { id: 2, ...base, materia: 9 }, { id: 1, ...base, materia: 10 }]
    const r = await leerTareaPendiente('d1', 'ana')
    expect(r).toMatchObject({ tarea: 'Tarea 3', otras: [{ tarea: 'Tarea 1', hasta: null }] })
    expect(r?.otras).toHaveLength(1)
  })

  it('con una sola materia, como antes', async () => {
    db.tareas = [{ id: 2, ...base, materia: 9 }, { id: 1, ...base, materia: 9 }]
    expect((await leerTareaPendiente('d1', 'ana'))?.otras).toBeUndefined()
  })
})
