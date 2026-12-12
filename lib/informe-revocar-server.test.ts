import { beforeEach, describe, expect, it, vi } from 'vitest'
import { linkVigente } from './informe-familia'

/**
 * LS328b · Al quitar a un alumno se revocan sus links del informe para la familia si ya no le queda ninguna
 * membresía activa con esa docente. El doble de la base modela esa condición sobre filas en memoria.
 */
const h = vi.hoisted(() => ({
  db: {
    miembros: [] as { grupoId: number; docenteId: string; userId: string; status: 'active' | 'removed' }[],
    informes: [] as { id: number; teacherId: string; alumnoId: string; revocadoEl: string | null; venceEl: string }[],
    falla: null as Error | null,
  },
  capturados: [] as unknown[],
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: (e: unknown) => void h.capturados.push(e) }))
vi.mock('@/lib/db', () => ({
  sql: async (strings: TemplateStringsArray, ...v: unknown[]) => {
    const t = strings.join('?')
    if (h.db.falla) throw h.db.falla
    if (!t.includes('UPDATE informes_compartidos')) throw new Error(`no reconocida: ${t}`)
    const [docente, alumno] = v as [string, string]
    // La misma condición que el SQL: ninguna membresía ACTIVA del alumno en grupos de la docente.
    const leQuedaAlgo = h.db.miembros.some((m) => m.docenteId === docente && m.userId === alumno && m.status === 'active')
    if (leQuedaAlgo) return []
    const tocados = h.db.informes.filter((i) => i.teacherId === docente && i.alumnoId === alumno && i.revocadoEl === null)
    for (const i of tocados) i.revocadoEl = 'ahora'
    return tocados.map((i) => ({ id: i.id }))
  },
}))

import { revocarInformesDelQuitado } from './informe-revocar-server'

const AHORA = new Date('2026-12-11T12:00:00Z')
const vigente = (id: number) => {
  const i = h.db.informes.find((x) => x.id === id)!
  return linkVigente({ venceEl: i.venceEl, revocadoEl: i.revocadoEl }, AHORA)
}

beforeEach(() => {
  h.db.falla = null
  h.capturados.length = 0
  h.db.miembros = [
    { grupoId: 1, docenteId: 'd1', userId: 'ana', status: 'removed' }, // quitada de su único grupo
    { grupoId: 1, docenteId: 'd1', userId: 'beto', status: 'removed' }, // quitado de un grupo...
    { grupoId: 2, docenteId: 'd1', userId: 'beto', status: 'active' }, // ...pero sigue en otro de la misma docente
    { grupoId: 3, docenteId: 'd2', userId: 'cami', status: 'removed' },
    { grupoId: 4, docenteId: 'd1', userId: 'cami', status: 'active' }, // activa con OTRA docente
  ]
  h.db.informes = [
    { id: 1, teacherId: 'd1', alumnoId: 'ana', revocadoEl: null, venceEl: '2027-01-01T00:00:00Z' },
    { id: 2, teacherId: 'd1', alumnoId: 'beto', revocadoEl: null, venceEl: '2027-01-01T00:00:00Z' },
    { id: 3, teacherId: 'd2', alumnoId: 'cami', revocadoEl: null, venceEl: '2027-01-01T00:00:00Z' },
  ]
})

describe('LS328b · revocar los informes de un alumno quitado', () => {
  it('quitado de su único grupo: sus links quedan revocados', async () => {
    expect(await revocarInformesDelQuitado('d1', 'ana')).toBe(1)
    expect(vigente(1)).toBe(false)
  })

  it('quitado de un grupo pero activo en otro de la misma docente: no se revoca', async () => {
    expect(await revocarInformesDelQuitado('d1', 'beto')).toBe(0)
    expect(vigente(2)).toBe(true)
  })

  it('lo que tiene con otra docente no cuenta: la membresía activa tiene que ser con ESTA docente', async () => {
    expect(await revocarInformesDelQuitado('d2', 'cami')).toBe(1)
    expect(vigente(3)).toBe(false)
  })

  it('un alumno ajeno o inexistente da lo mismo: 0 y no toca nada', async () => {
    expect(await revocarInformesDelQuitado('d1', 'nadie')).toBe(0)
    expect(await revocarInformesDelQuitado('d9', 'ana')).toBe(0)
    expect(vigente(1)).toBe(true)
  })

  it('«Volver a sumar» no resucita el link: la revocación no se deshace', async () => {
    await revocarInformesDelQuitado('d1', 'ana')
    h.db.miembros.find((m) => m.userId === 'ana')!.status = 'active' // volver a sumar
    expect(vigente(1)).toBe(false)
    // y un segundo quitar no vuelve a tocar lo ya revocado
    h.db.miembros.find((m) => m.userId === 'ana')!.status = 'removed'
    expect(await revocarInformesDelQuitado('d1', 'ana')).toBe(0)
  })

  it('si falla, no lanza y avisa a Sentry', async () => {
    h.db.falla = Object.assign(new Error('caída'), { code: '57P01' })
    await expect(revocarInformesDelQuitado('d1', 'ana')).resolves.toBe(0)
    expect(h.capturados).toHaveLength(1)
  })

  it('sin la 047 (no existe la tabla) no hace nada y no avisa', async () => {
    h.db.falla = Object.assign(new Error('no existe'), { code: '42P01' })
    await expect(revocarInformesDelQuitado('d1', 'ana')).resolves.toBe(0)
    expect(h.capturados).toHaveLength(0)
  })
})
