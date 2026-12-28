// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Caparazon, type QuienEntro } from './caparazon'
import { useAppStore } from '@/lib/store'
import { MIS_ALUMNOS, MIS_GRUPOS, vocabularioDe } from '@/lib/textos'

vi.mock('next/navigation', () => ({
  usePathname: () => '/teacher',
  useSearchParams: () => new URLSearchParams('seccion=materias'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/components/caparazon/campanita-docente', () => ({ CampanitaDocente: () => null }))
vi.mock('@/components/caparazon/menu-usuario', () => ({ MenuUsuario: () => null }))
vi.mock('@/components/caparazon/sesion-al-dia', () => ({ SesionAlDia: () => null }))
vi.mock('@/components/caparazon/aviso-de-reporte', () => ({ AvisoDeReporte: () => null }))
vi.mock('@/components/caparazon/buscador-perezoso', () => ({ BuscadorEnLaBarra: () => null, LupaDelBuscador: () => null }))

const docente = { nombre: 'Ana', email: 'a@x.com', rol: 'DOCENTE', esInvitado: false, esAdmin: false } as QuienEntro

let responder: (cuerpo: unknown) => Promise<void>
beforeEach(() => {
  useAppStore.setState({ materiasDelDocente: null, hayLa051DelDocente: false })
  const pendientes: ((r: Response) => void)[] = []
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => pendientes.push(r))))
  responder = async (cuerpo) => {
    await act(async () => {
      pendientes.splice(0).forEach((r) => r(new Response(JSON.stringify(cuerpo), { status: 200 })))
    })
  }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = () => render(<Caparazon quien={docente}>x</Caparazon>)
const visible = (texto: string) => {
  const enlace = screen.queryByText(texto)?.closest('a')
  return Boolean(enlace && !enlace.className.includes('invisible'))
}

describe('EQC8.1 · la acción de la barra entrando directo', () => {
  it('sin materias y con la 051, termina en «+ Alumno», sin mostrar antes «creá una materia»', async () => {
    montar()
    // El panel puede saber la cuenta antes que la barra, y sin saber de la 051 no se muestra nada.
    act(() => useAppStore.getState().setMateriasDelDocente(0))
    expect(screen.queryByText(MIS_ALUMNOS.crearMateriaPrimero)).toBeNull()
    expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(false)
    await responder({ programs: [], hayLa051: true })
    expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(true)
    expect(screen.queryByText(MIS_ALUMNOS.crearMateriaPrimero)).toBeNull()
  })

  it('sin materias y sin la 051, «creá una materia»', async () => {
    montar()
    await responder({ programs: [], hayLa051: false })
    expect(screen.getByText(MIS_ALUMNOS.crearMateriaPrimero)).toBeTruthy()
  })

  it('con materias, «+ Alumno» como siempre', async () => {
    montar()
    await responder({ programs: [{}] })
    expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(true)
  })

  it('si borra la última materia, se pregunta por la 051 y no queda el botón escondido', async () => {
    useAppStore.setState({ materiasDelDocente: 1 })
    montar()
    act(() => useAppStore.getState().setMateriasDelDocente(0))
    await responder({ programs: [], hayLa051: true })
    expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(true)
  })
})

describe('EQC8.1 · después de haber tenido materias', () => {
  it('al borrar la última no aparece «creá una materia» antes de saber de la 051', async () => {
    montar()
    await responder({ programs: [{}] })
    act(() => useAppStore.getState().setMateriasDelDocente(0))
    expect(screen.queryByText(MIS_ALUMNOS.crearMateriaPrimero)).toBeNull()
    await responder({ programs: [], hayLa051: true })
    expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(true)
  })
})

describe('EQC8.1 · si el pedido de materias no contesta', () => {
  it('a los pocos segundos el botón se muestra igual', () => {
    vi.useFakeTimers()
    try {
      montar()
      expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(false)
      act(() => void vi.advanceTimersByTime(5000))
      expect(visible(MIS_ALUMNOS.agregarCorto)).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('C501 · sin materia, «+ Curso» no compite', () => {
  const texto = vocabularioDe('curso')(MIS_GRUPOS.agregarCorto)
  const boton = () => screen.getByText(texto).closest('a')!
  const montarCurso = () => render(<Caparazon quien={{ ...docente, modalidad: 'curso' }}>x</Caparazon>)

  it('sin materia va como secundario', async () => {
    montarCurso()
    await responder({ programs: [], hayLa051: true })
    expect(visible(texto)).toBe(true)
    expect(boton().classList.contains('bg-accion')).toBe(false)
  })

  it('con materia sigue siendo el principal', async () => {
    montarCurso()
    await responder({ programs: [{}] })
    expect(boton().classList.contains('bg-accion')).toBe(true)
  })

  it('si el dato no llega, queda como está', () => {
    vi.useFakeTimers()
    try {
      montarCurso()
      act(() => void vi.advanceTimersByTime(5000))
      expect(boton().classList.contains('bg-accion')).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
