// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ERRORES, FICHA_PEDAGOGICA, GRUPO } from '@/lib/textos'
import { FICHA_VACIA } from '@/lib/fichas'
import { FichaPedagogica } from '@/components/docente/ficha-pedagogica'
import { LinkDeGrupo } from '@/components/entrada/link-de-grupo'
import { ResumenDePago } from '@/components/pagos/resumen-de-pago'
import { FeedbackButton } from '@/components/feedback-button'
import { MisAulas } from '@/components/alumno/mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'

/**
 * LS483 · Se cae la red a mitad de algo. El navegador rechaza el `fetch` con `TypeError: Failed to fetch` (o el tope de LS442 lo
 * aborta con «No pudimos conectarnos…»). En cada cliente que escribe: el aviso es el de sin conexión (nunca el texto técnico),
 * el botón se destraba para reintentar y lo escrito queda.
 */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/materias',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const SIN_RED = () => Promise.reject(new TypeError('Failed to fetch'))
const TECNICO = /failed to fetch|typeerror|http \d/i

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  toast.mockClear()
  olvidarLecturas()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS483 · ficha pedagógica: guardar sin red', () => {
  it('avisa que no hay conexión, destraba «Guardar» y deja lo escrito', async () => {
    vi.stubGlobal('fetch', vi.fn(SIN_RED))
    const { container } = render(<FichaPedagogica url="/api/teacher/fichas?alumno=u1" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />)
    const region = container.querySelector('[data-estado-del-guardado]') as HTMLElement
    const boton = screen.getByRole('button', { name: FICHA_PEDAGOGICA.guardar }) as HTMLButtonElement
    fireEvent.click(boton)
    await waitFor(() => expect(region.textContent).toBe(ERRORES.sinConexion))
    expect(region.textContent).not.toMatch(TECNICO)
    expect(boton.disabled).toBe(false)
    expect((screen.getByDisplayValue('Ana') as HTMLInputElement).value).toBe('Ana')
  })

  it('un rechazo del servidor sigue diciendo «No se pudo guardar»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    const { container } = render(<FichaPedagogica url="/x" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />)
    fireEvent.click(screen.getByRole('button', { name: FICHA_PEDAGOGICA.guardar }))
    await waitFor(() => expect((container.querySelector('[data-estado-del-guardado]') as HTMLElement).textContent).toBe(FICHA_PEDAGOGICA.fallo))
  })

  it('un pedido que el tope de red abortó (mensaje de sin conexión) también dice sin conexión', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error(ERRORES.sinConexion))))
    const { container } = render(<FichaPedagogica url="/x" nombreInicial="Ana" inicial={FICHA_VACIA} materias={[]} />)
    fireEvent.click(screen.getByRole('button', { name: FICHA_PEDAGOGICA.guardar }))
    await waitFor(() => expect((container.querySelector('[data-estado-del-guardado]') as HTMLElement).textContent).toBe(ERRORES.sinConexion))
  })
})

describe('LS483 · unirse desde el link del grupo, sin red', () => {
  it('dice que no hay conexión, destraba «Entrar al grupo» y conserva el nombre', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') throw new TypeError('Failed to fetch')
        return new Response(JSON.stringify({ classroom: { id: 1, name: '4.º A', subject_name: 'Matemática', nivel: null, grado: null, teacher_name: 'Profe' }, viewer: null, pendientes: [] }), { status: 200 })
      }),
    )
    render(<LinkDeGrupo codigo="ABC234" />)
    const campo = (await screen.findByLabelText(GRUPO.nombre.etiqueta)) as HTMLInputElement
    await userEvent.type(campo, 'Valen Pérez')
    const boton = screen.getByRole('button', { name: GRUPO.entrar }) as HTMLButtonElement
    await userEvent.click(boton)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(ERRORES.sinConexion)
    expect(aviso.textContent).not.toMatch(TECNICO)
    await waitFor(() => expect((screen.getByRole('button', { name: GRUPO.entrar }) as HTMLButtonElement).disabled).toBe(false))
    expect(campo.value).toBe('Valen Pérez')
  })
})

describe('LS483 · iniciar el pago, sin red', () => {
  const pase = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as PedidoDePago
  const resumen = { conCheckout: true, cobro: { descripcion: 'Pase', montoLista: 6000, monto: 6000, dias: 0, pedido: pase }, codigo: null }

  it('el checkout que no sale muestra el aviso de conexión y «Pagar» vuelve a andar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (String(url).includes('/api/pagos/checkout')) throw new TypeError('Failed to fetch')
        return new Response(JSON.stringify(resumen), { status: 200 })
      }),
    )
    const { container, findByText } = render(<ResumenDePago pedido={pase} />)
    await findByText('Pagar con Mercado Pago')
    fireEvent.click(container.querySelector('[data-declaracion-adulto] input') as HTMLInputElement)
    const boton = (await findByText('Pagar con Mercado Pago')).closest('button') as HTMLButtonElement
    fireEvent.click(boton)
    await waitFor(() => expect(container.textContent).toContain(ERRORES.sinConexion))
    expect(container.textContent).not.toMatch(TECNICO)
    expect((((await findByText('Pagar con Mercado Pago')).closest('button')) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('LS483 · reporte de error, sin red', () => {
  it('conserva lo escrito, avisa la conexión y deja reenviar', async () => {
    window.localStorage.setItem('algo-no-anduvo', '1')
    vi.stubGlobal('fetch', vi.fn(SIN_RED))
    render(<FeedbackButton />)
    fireEvent.click(document.querySelector('button[aria-controls]') as HTMLButtonElement)
    const campo = (await screen.findByRole('textbox')) as HTMLTextAreaElement
    fireEvent.change(campo, { target: { value: 'La pregunta 3 tiene dos respuestas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toBe(ERRORES.sinConexion)
    expect(campo.value).toBe('La pregunta 3 tiene dos respuestas')
    expect((screen.getByRole('button', { name: 'Enviar reporte' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('LS483 · unirse a un grupo desde «Mis aulas», sin red', () => {
  it('avisa la conexión, destraba el botón y deja el código en el campo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/classrooms/join') throw new TypeError('Failed to fetch')
        return { ok: true, status: 200, json: async () => ({ classrooms: [], viewer: { isGuest: false, displayName: 'Sofía de Prueba' } }) }
      }),
    )
    render(<MisAulas />)
    await waitFor(() => expect(document.getElementById('join-code')).not.toBeNull())
    const campo = document.getElementById('join-code') as HTMLInputElement
    fireEvent.change(campo, { target: { value: 'ABC234' } })
    fireEvent.submit(campo.closest('form') as HTMLFormElement)
    await waitFor(() => expect(toast).toHaveBeenCalled())
    expect(toast.mock.calls[0][0].description).toBe(ERRORES.sinConexion)
    expect(JSON.stringify(toast.mock.calls[0][0])).not.toMatch(TECNICO)
    expect(campo.value).toBe('ABC234')
    expect((campo.closest('form')?.querySelector('button[type="submit"]') as HTMLButtonElement | null)?.disabled ?? false).toBe(false)
  })
})
