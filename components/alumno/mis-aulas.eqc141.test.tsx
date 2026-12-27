// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarVariosTemas } from './varios-temas-perezoso'
import { olvidarLecturas } from '@/lib/pedir-json'
import { CARGA_FALLIDA, CARGANDO, ETIQUETAS_ACCESIBLES, MIS_TAREAS_ALUMNO as T, PIEZA_QUE_NO_LLEGO } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

const importar = vi.hoisted(() => vi.fn())
vi.mock('@/components/alumno/cargar-varios-temas', () => ({ importarVariosTemas: importar }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))

const unidades = [{ id: 'u', name: 'Unidad', topics: [{ id: 't', name: 'Tema' }] }]
const aula = { id: 1, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 1, units: unidades, unidadesDePractica: unidades, programaPendiente: false, assignments: [] }
const modulo = { SubjectContent: () => <h4>Armador de práctica</h4> }
const boton = () => screen.findByRole('button', { name: ETIQUETAS_ACCESIBLES.conContexto(T.secciones.variosTemas, 'Matemática de Prueba') })
const quieto: (() => void)[] = []
const ahorro = (saveData: boolean) => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData } })
/**
 * El adelanto se anota en un efecto, y `findByRole` puede volver antes de que corra (pasaba 2 de cada 10 veces con la
 * máquina cargada): antes de «quedarse quieto» se le dan vueltas al bucle de eventos.
 */
async function pasarAQuieto() {
  await act(async () => void (await dejarPasar(0)))
  await act(async () => quieto.splice(0).forEach((f) => f()))
}

beforeEach(() => {
  olvidarLecturas()
  olvidarVariosTemas()
  importar.mockReset().mockResolvedValue(modulo)
  quieto.length = 0
  ahorro(false)
  vi.stubGlobal('requestIdleCallback', (f: () => void) => quieto.push(f))
  vi.stubGlobal('cancelIdleCallback', () => {})
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (String(url).includes('/api/student/classrooms') ? { classrooms: [aula], viewer: { isGuest: false, displayName: 'Sofi de Prueba' } } : {}),
    })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('MisAulas · EQC14.1, el armador de varios temas se baja aparte', () => {
  it('al entrar no se pide; con la página quieta se adelanta', async () => {
    render(<MisAulas />)
    await boton()
    expect(importar).not.toHaveBeenCalled()
    await waitFor(() => expect(quieto.length).toBeGreaterThan(0))
    await pasarAQuieto()
    expect(importar).toHaveBeenCalledTimes(1)
  })

  it('con el ahorro de datos no se adelanta', async () => {
    ahorro(true)
    render(<MisAulas />)
    await boton()
    await pasarAQuieto()
    expect(importar).not.toHaveBeenCalled()
  })

  it('al tocar, reserva el lugar y lo dice; el foco sigue en el botón', async () => {
    let llegar: (m: unknown) => void = () => {}
    importar.mockReturnValue(new Promise((r) => (llegar = r)))
    render(<MisAulas />)
    const b = await boton()
    b.focus()
    fireEvent.click(b)
    expect(document.querySelector('[data-varios-temas-espera]')?.className).toContain('min-h-80')
    await waitFor(() => expect(screen.getAllByRole('status').some((s) => s.textContent === CARGANDO.practica)).toBe(true))
    await act(async () => llegar(modulo))
    expect(await screen.findByRole('heading', { name: 'Armador de práctica' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(b))
  })

  it('si no llega lo dice, y «Reintentar» lo vuelve a pedir sin perder el foco', async () => {
    importar.mockRejectedValueOnce(new Error('sin red'))
    render(<MisAulas />)
    fireEvent.click(await boton())
    const reintentar = await screen.findByRole('button', { name: CARGA_FALLIDA.reintentar })
    expect(screen.getAllByRole('status').some((s) => s.textContent === CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.temas))).toBe(true)
    reintentar.focus()
    fireEvent.click(reintentar)
    expect(await screen.findByRole('heading', { name: 'Armador de práctica' })).toBeTruthy()
    expect(importar).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })
})
