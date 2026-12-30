import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { vistaDelGrupo } from './vista-del-grupo-server'

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'u1', displayName: 'Ana', isGuest: true }),
}))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({
  pendientesDelGrupo: vi.fn().mockResolvedValue([{ id: 7, nombre: 'Juan' }]),
}))

const grupo = { id: 3, name: '3° A', status: 'active', subject_name: 'Matemática', nivel: 'Secundario', grado: '3°', icon_name: null, color_name: null, teacher_name: 'Irina' }

beforeEach(() => vi.mocked(sql).mockReset())

describe('AM8 · la vista del grupo que lee el servidor', () => {
  it('un código que no tiene 6 caracteres es un 400, sin tocar la base', async () => {
    const r = await vistaDelGrupo('AB')
    expect(r).toMatchObject({ ok: false, status: 400 })
    expect(sql).not.toHaveBeenCalled()
  })

  it('un código que no existe es un 404', async () => {
    vi.mocked(sql).mockResolvedValueOnce([] as never)
    expect(await vistaDelGrupo('ABC234')).toMatchObject({ ok: false, status: 404 })
  })

  it('un grupo cerrado es un 403', async () => {
    vi.mocked(sql).mockResolvedValueOnce([{ ...grupo, status: 'closed' }] as never)
    expect(await vistaDelGrupo('ABC234')).toMatchObject({ ok: false, status: 403 })
  })

  it('un grupo abierto devuelve el grupo, quién mira y los alumnos esperando', async () => {
    vi.mocked(sql).mockResolvedValueOnce([grupo] as never).mockResolvedValueOnce([] as never).mockResolvedValueOnce([{ uno: 1 }] as never)
    const r = await vistaDelGrupo('abc234')
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.vista.classroom.subject_name).toBe('Matemática')
      expect(r.vista.viewer).toEqual({ id: 'u1', displayName: 'Ana', isGuest: true })
      expect(r.vista.pendientes).toEqual([{ id: 7, nombre: 'Juan' }])
      expect(r.vista.yaEsta).toBe(false)
    }
  })

  it('quien ya es miembro no ve la lista de pendientes', async () => {
    vi.mocked(sql).mockResolvedValueOnce([grupo] as never).mockResolvedValueOnce([{ '?column?': 1 }] as never)
    const r = await vistaDelGrupo('ABC234')
    expect(r.ok && r.vista.pendientes).toEqual([])
    expect(r.ok && r.vista.yaEsta).toBe(true)
  })

  it('EQC6.1 · un invitado que no es miembro de ningún grupo se marca: nadie le puede dar un link personal', async () => {
    vi.mocked(sql).mockResolvedValueOnce([grupo] as never).mockResolvedValueOnce([] as never).mockResolvedValueOnce([] as never)
    const r = await vistaDelGrupo('ABC234')
    expect(r.ok && r.vista.viewer?.sinGrupo).toBe(true)
    // EQC6.2: un grupo cerrado no sirve para volver a entrar.
    expect((vi.mocked(sql).mock.calls[2][0] as unknown as string[]).join('?')).toContain("c.status <> 'closed'")
  })

  it('si la base falla devuelve 500 y no lanza', async () => {
    vi.mocked(sql).mockRejectedValueOnce(new Error('caída'))
    expect(await vistaDelGrupo('ABC234')).toMatchObject({ ok: false, status: 500 })
  })
})

describe('EQB31.1 · el curso cerrado se nombra como curso', () => {
  it.each([
    ['curso', 'Ese curso está cerrado por el docente.'],
    ['particular', 'Ese grupo está cerrado por el docente.'],
    [null, 'Ese grupo está cerrado por el docente.'],
  ])('%s', async (modalidad, error) => {
    vi.mocked(sql).mockResolvedValueOnce([{ ...grupo, status: 'closed', modalidad }] as never)
    expect(await vistaDelGrupo('ABC234')).toEqual({ ok: false, status: 403, error })
  })
})

describe('EQF5 · la docente abre el link de su propio grupo', () => {
  it('se marca como suyo, sin la lista de alumnos por entrar; el id de la docente no sale', async () => {
    vi.mocked(getViewer).mockResolvedValueOnce({ id: 'doc', displayName: 'Irina', isGuest: false } as never)
    vi.mocked(sql).mockResolvedValueOnce([{ ...grupo, teacher_id: 'doc' }] as never).mockResolvedValueOnce([] as never)
    const r = await vistaDelGrupo('ABC234')
    expect(r).toMatchObject({ ok: true, vista: { esSuyo: true, pendientes: [] } })
    expect(JSON.stringify(r)).not.toContain('teacher_id')
  })

  it('para otra persona no dice nada', async () => {
    vi.mocked(sql).mockResolvedValueOnce([{ ...grupo, teacher_id: 'doc' }] as never).mockResolvedValueOnce([] as never).mockResolvedValueOnce([{ uno: 1 }] as never)
    const r = await vistaDelGrupo('ABC234')
    expect(r.ok && 'esSuyo' in r.vista).toBe(false)
    expect(JSON.stringify(r)).not.toContain('teacher_id')
  })
})
