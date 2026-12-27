/** EQB7.2 · leerFichaInicial: mismo resultado y las lecturas independientes arrancan todas antes de que la ficha termine. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  ficha: vi.fn(),
  prep: vi.fn(),
  pedag: vi.fn(),
  diag: vi.fn(),
  grupos: vi.fn(),
  tareas: vi.fn(),
  la075: vi.fn(),
}))
vi.mock('@/lib/alumnos-docente-server', () => ({ leerFichaAlumno: m.ficha }))
vi.mock('@/lib/fichas-server', () => ({ leerPreparacionDe: m.prep, leerFicha: m.pedag }))
vi.mock('@/lib/diagnostico-estado-server', () => ({ leerEstadoDelDiagnostico: m.diag }))
vi.mock('@/lib/mandar-a-alumno-server', () => ({ leerGruposParaMandar: m.grupos, leerTareasParaMandar: m.tareas }))
vi.mock('@/lib/links-personales-server', () => ({ tieneLa075: m.la075 }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { leerFichaInicial } from './ficha-inicial-server'

const DOC = { id: 'd1', email: null }

beforeEach(() => {
  vi.clearAllMocks()
  m.ficha.mockResolvedValue({ userId: 'a1', sinCuenta: true, grupoParaMarcar: 7 })
  m.prep.mockResolvedValue({ hayLa051: true, grupos: [{ id: 7 }] })
  m.pedag.mockResolvedValue({ perfil: 'x' })
  m.diag.mockResolvedValue({ disponible: false })
  m.grupos.mockResolvedValue({ disponible: true, permitido: true, grupos: [] })
  m.tareas.mockResolvedValue([{ id: 1 }])
  m.la075.mockResolvedValue(true)
})

describe('leerFichaInicial', () => {
  it('arma lo mismo de siempre', async () => {
    const r = await leerFichaInicial(DOC, 'a1')
    expect(r).toMatchObject({
      ficha: { userId: 'a1' },
      hayLa051: true,
      grupos: [{ id: 7 }],
      pedagogica: { perfil: 'x' },
      diagnostico: { disponible: false },
      mandar: { disponible: true, tareas: [{ id: 1 }] },
      linkPersonal: { classroomId: 7 },
    })
  })

  it('las lecturas no esperan a la ficha', async () => {
    let soltar!: (v: unknown) => void
    m.ficha.mockReturnValue(new Promise((r) => (soltar = r)))
    const promesa = leerFichaInicial(DOC, 'a1')
    await vi.waitFor(() => {
      expect(m.prep).toHaveBeenCalled()
      expect(m.pedag).toHaveBeenCalled()
      expect(m.diag).toHaveBeenCalled()
      expect(m.grupos).toHaveBeenCalled()
    })
    soltar({ userId: 'a1', sinCuenta: false, grupoParaMarcar: null })
    expect((await promesa)?.linkPersonal).toBeNull()
    expect(m.la075).not.toHaveBeenCalled()
  })

  it('alumno ajeno: null', async () => {
    m.ficha.mockResolvedValue(null)
    expect(await leerFichaInicial(DOC, 'a1')).toBeNull()
  })

  it('una lectura que falla queda sin dato y la ficha sigue', async () => {
    m.diag.mockRejectedValue(new Error('x'))
    const r = await leerFichaInicial(DOC, 'a1')
    expect(r?.diagnostico).toBeUndefined()
    expect(r?.ficha).toBeTruthy()
  })
})

describe('EQC8.4 · el link personal es del grupo de la tarea pendiente', () => {
  it('no del primer grupo', async () => {
    m.ficha.mockResolvedValue({ userId: 'a1', sinCuenta: true, grupoParaMarcar: 7, tareaPendiente: { classroomId: 8 } })
    const inicial = await leerFichaInicial(DOC, 'a1')
    expect(inicial?.linkPersonal).toEqual({ classroomId: 8 })
  })
})
