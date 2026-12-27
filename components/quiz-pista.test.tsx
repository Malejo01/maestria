// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QuizPista } from './quiz-pista'
import { base } from '@/lib/pregunta-alumno.ejemplos'
import type { Question } from '@/lib/types'
import { ERRORES_API, PISTA, SESION_VENCIDA } from '@/lib/textos'

const pregunta = { ...base, id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B'], correctAnswer: 0 } as Question
const tarea = { assignmentId: 7, tipo: 'tarea' as const, pistasEnTareas: true }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('QuizPista en una tarea (AS3)', () => {
  it('muestra el botón y el aviso, y después de pedirla queda la pista sin botón', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ pista: 'Releé el enunciado.' })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    expect(screen.getByText('Podés pedir una pista por pregunta. No te baja la nota.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(/Releé el enunciado/)).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Pedir una pista/ })).toBeNull()
  })

  it('si el servidor dice que ya la pidió (409), avisa y no deja pedir otra', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status: 409 })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText('Ya pediste la pista de esta pregunta.')).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Pedir una pista/ })).toBeNull()
  })

  it('no aparece en un diagnóstico, sin la 063, ni después de responder', () => {
    const { container, rerender } = render(<QuizPista question={pregunta} contexto={{ ...tarea, tipo: 'diagnostico' }} respondida={false} />)
    expect(container.textContent).toBe('')
    rerender(<QuizPista question={pregunta} contexto={{ ...tarea, pistasEnTareas: false }} respondida={false} />)
    expect(container.textContent).toBe('')
    rerender(<QuizPista question={pregunta} contexto={tarea} respondida={true} />)
    expect(container.textContent).toBe('')
  })
})

describe('QuizPista · reintento, pista general y leyenda (AS7a)', () => {
  const pedir = () => fireEvent.click(screen.getByRole('button', { name: /Pedir una pista|Probar de nuevo/ }))

  it('después de un error reintentable el botón dice «Probar de nuevo» y vuelve a pedir', async () => {
    const f = vi.fn()
    f.mockResolvedValueOnce(Response.json({ error: 'x' }, { status: 500 }))
    f.mockResolvedValueOnce(Response.json({ pista: 'Releé el enunciado.' }))
    vi.stubGlobal('fetch', f)
    render(<QuizPista question={{ ...pregunta, id: 'r1' }} contexto={{ ...tarea, assignmentId: 21 }} respondida={false} />)
    pedir()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy())
    pedir()
    await waitFor(() => expect(screen.getByText(/Releé el enunciado/)).toBeTruthy())
  })

  it('un fallo de red o una respuesta que no es JSON también se puede reintentar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('red') }))
    render(<QuizPista question={{ ...pregunta, id: 'r2' }} contexto={{ ...tarea, assignmentId: 22 }} respondida={false} />)
    pedir()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy())
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { status: 307 })))
    pedir()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Probar de nuevo' })).toBeTruthy())
  })

  it.each([401, 403, 409, 422, 429])('con %i no hay botón para insistir', async (status) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status })))
    render(<QuizPista question={{ ...pregunta, id: 'r3' }} contexto={{ ...tarea, assignmentId: 23 }} respondida={false} />)
    pedir()
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull())
  })

  it('AS8: «no hay pistas» sólo si el servidor manda el motivo; otro 403 o un 429 muestran lo que dice el servidor', async () => {
    for (const [status, cuerpo, esperado] of [
      [403, { error: 'En este cuestionario no hay pistas.', motivo: 'sin_pistas' }, PISTA.sinPistasEnTareas],
      [403, { error: 'Esta función es exclusiva del panel docente.' }, 'Esta función es exclusiva del panel docente.'],
      [403, {}, PISTA.error],
      [429, { error: 'Llegaste al tope por ahora. Probá en una hora.' }, 'Llegaste al tope por ahora. Probá en una hora.'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => Response.json(cuerpo, { status })))
      const { unmount } = render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
      fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
      const aviso = await waitFor(() => screen.getByText(esperado))
      expect(aviso.className).toContain('cuerpo-s')
      expect(aviso.className).toContain('text-texto')
      expect(aviso.className).not.toContain('text-texto-suave')
      unmount()
    }
  })

  it('la pista general de estrategia lleva su línea', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ pista: 'Descartá opciones.', general: true })))
    render(<QuizPista question={{ ...pregunta, id: 'r4' }} contexto={{ ...tarea, assignmentId: 24 }} respondida={false} />)
    pedir()
    await waitFor(() => expect(screen.getByText(PISTA.general)).toBeTruthy())
  })

  it('la leyenda sólo se ve en la primera pregunta de la tarea', () => {
    const ctx = { ...tarea, assignmentId: 25 }
    const { rerender } = render(<QuizPista question={{ ...pregunta, id: 'a' }} contexto={ctx} respondida={false} />)
    expect(screen.getByText(PISTA.avisoEnTareas)).toBeTruthy()
    rerender(<QuizPista question={{ ...pregunta, id: 'b' }} contexto={ctx} respondida={false} />)
    expect(screen.queryByText(PISTA.avisoEnTareas)).toBeNull()
    expect(screen.getByRole('button', { name: /Pedir una pista/ })).toBeTruthy()
  })
})

describe('QuizPista · la IA no responde (BA3)', () => {
  it('la pista no aparece: sin error, sin botón y sin pedir de nuevo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x', codigo: 'ia_no_disponible', motivo: 'ia_no_disponible' }, { status: 503 })))
    const { container } = render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(container.textContent).toBe(''))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByText(PISTA.error)).toBeNull()
  })
})

describe('QuizPista · LS118b · la región viva existe antes del texto', () => {
  it('la región está desde el primer render, vacía, y la pista entra en ese mismo nodo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ pista: 'Releé el enunciado.' })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    // LS118b2 · Tailwind 4 pone el margen del `space-y` en todo hijo que no es el último: una región vacía y última se lo sumaría al hermano anterior. El contenedor usa flex + gap (la región absoluta no cuenta).
    expect(region.parentElement?.className).not.toMatch(/space-y/)
    expect(region.parentElement?.className).toMatch(/flex-col/)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(/Releé el enunciado/)).toBeTruthy())
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain('Releé el enunciado.')
  })

  it('el aviso (409) también entra en la región que ya estaba', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status: 409 })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    const region = screen.getByRole('status')
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText('Ya pediste la pista de esta pregunta.')).toBeTruthy())
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toContain('Ya pediste la pista de esta pregunta.')
  })
})

describe('QuizPista · la pantalla es de otra persona (EQC6.1)', () => {
  it('manda de quién es y no dice que ya la pidió', async () => {
    window.sessionStorage.setItem('maestria:viewer-id', 'guest_ana')
    const f = vi.fn(async (..._args: unknown[]) => Response.json({ error: ERRORES_API.entroOtraPersona, codigo: 'resultado_de_otra_cuenta' }, { status: 409 }))
    vi.stubGlobal('fetch', f)
    render(<QuizPista question={{ ...pregunta, id: 'o1' }} contexto={{ ...tarea, assignmentId: 31 }} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(ERRORES_API.entroOtraPersona)).toBeTruthy())
    expect(screen.queryByText(PISTA.yaPedida)).toBeNull()
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string).duenio).toBe('guest_ana')
    window.sessionStorage.clear()
  })
})

describe('QuizPista · el dueño de la tarea (EQC6.2)', () => {
  it('manda el que dio el servidor, no el que la pestaña recuerda', async () => {
    window.sessionStorage.setItem('maestria:viewer-id', 'guest_beto')
    const f = vi.fn(async (..._args: unknown[]) => Response.json({ pista: 'Releé el enunciado.' }))
    vi.stubGlobal('fetch', f)
    render(<QuizPista question={{ ...pregunta, id: 'o2' }} contexto={{ ...tarea, assignmentId: 32, duenio: 'guest_ana' }} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(/Releé el enunciado/)).toBeTruthy())
    expect(JSON.parse((f.mock.calls[0][1] as RequestInit).body as string).duenio).toBe('guest_ana')
    window.sessionStorage.clear()
  })
})

describe('QuizPista · EQD4.4 · la sesión venció', () => {
  it('lo dice, sin hablar de algo que no escribió', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: SESION_VENCIDA.sinGuardar, codigo: 'sesion_vencida' }, { status: 401 })))
    render(<QuizPista question={{ ...pregunta, id: 'sv' }} contexto={{ ...tarea, assignmentId: 31 }} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(SESION_VENCIDA.titulo)).toBeTruthy())
  })
})
