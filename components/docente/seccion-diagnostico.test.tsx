// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { SeccionDiagnostico } from './seccion-diagnostico'
import { DIAGNOSTICO } from '@/lib/textos'
import { esperarQueSeAsiente, simularSesionVencida } from '@/tests/ayudas/sesion-vencida'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

beforeEach(() => olvidarLecturas())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const estado = {
  disponible: true,
  grupo: { classroomId: 1, materiaId: 13, materia: 'Matemática', unidades: [] },
  temasDificiles: [],
  diagnosticos: [
    {
      id: 1,
      modo: 'integral',
      creadoEl: '2026-11-19T12:00:00.000Z',
      cuestionarios: [{ id: 26, titulo: 'Diagnóstico integral · Matemática', unidadId: null, preguntas: 3, fuente: 'app', fecha: '2026-11-19T13:00:00.000Z' }],
      unidades: [],
      temas: [
        { temaId: 't1', nombre: 'Fracciones', unidadId: null, bien: 1, total: 1, estado: 'acerto', error: null },
        { temaId: 't2', nombre: 'Porcentajes', unidadId: null, bien: 0, total: 1, estado: 'fallo', error: null },
        { temaId: 't3', nombre: 'Estadística', unidadId: null, bien: 0, total: 1, estado: 'no_respondio', error: null },
      ],
    },
  ],
}

describe('SeccionDiagnostico · el chip del resultado (K7)', () => {
  it('anuncia sólo lo que muestra: ni "Dominado" ni "Flojo"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(estado), { status: 200 })))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    await screen.findByText('Fracciones')
    const seccion = document.querySelector('section')!
    expect(seccion.textContent).toContain('Acertó')
    expect(seccion.textContent).toContain('Falló')
    expect(seccion.textContent).toContain('No respondió')
    expect(seccion.textContent).not.toMatch(/Dominado|Flojo|Sin datos/)
  })
})

describe('SeccionDiagnostico · la válvula de la 028 (L0)', () => {
  it('sin la 028 el botón queda deshabilitado y dice por qué', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...estado, individualDisponible: false }), { status: 200 })))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    const boton = await screen.findByRole('button', { name: /Armar otro diagnóstico/ })
    expect(boton).toHaveProperty('disabled', true)
    expect(screen.getByText('Falta una actualización de la base para armar diagnósticos individuales')).toBeTruthy()
  })

  it('con la 028 se puede armar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...estado, individualDisponible: true }), { status: 200 })))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    const boton = await screen.findByRole('button', { name: /Armar otro diagnóstico/ })
    expect(boton).toHaveProperty('disabled', false)
  })
})

describe('SeccionDiagnostico · las acciones de cada cuestionario (L1)', () => {
  it('suma revisar y editar y ver como alumno a imprimir y cargar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...estado, individualDisponible: true }), { status: 200 })))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    const titulo = 'Diagnóstico integral · Matemática'
    expect(await screen.findByRole('button', { name: `Revisar y editar ${titulo}` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Ver ${titulo} como alumno` })).toBeTruthy()
    expect(screen.getByRole('link', { name: `Imprimir ${titulo}` }).getAttribute('href')).toBe('/teacher/diagnosticos/imprimir/26?alumno=u9')
    expect(screen.getByRole('link', { name: `Cargar los resultados de ${titulo} desde el papel` })).toBeTruthy()
  })
})

describe('SeccionDiagnostico · LS95 · un error de lectura no se lee como «no hay diagnóstico»', () => {
  it('con un 500 muestra que falló, con «Reintentar», y no desaparece la sección en silencio', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Se cayó' }), { status: 500 })))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    expect(await screen.findByText(/No pudimos cargar el diagnóstico/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })

  it('con la sesión vencida (401 sesion_vencida) no pinta el cartel: ya lo dice la franja global', async () => {
    const avisada = simularSesionVencida()
    const { container } = render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
    expect(screen.queryByText(/Tu sesión venció/)).toBeNull()
    expect(screen.queryByText(/No pudimos cargar el diagnóstico/)).toBeNull()
    expect(container.firstChild).toBeNull()
  })

  it('con la red caída también', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sin red')))
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    expect(await screen.findByText(/No pudimos cargar el diagnóstico/)).toBeTruthy()
  })

  it('«Reintentar» vuelve a leer y, si ahora llega, muestra la sección', async () => {
    const pedido = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Se cayó' }), { status: 500 }))
      .mockResolvedValue(new Response(JSON.stringify(estado), { status: 200 }))
    vi.stubGlobal('fetch', pedido)
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Fracciones')).toBeTruthy()
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull()
  })

  it('un 200 con «disponible: false» (sin la migración) sigue sin mostrar nada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ disponible: false }), { status: 200 })))
    const { container } = render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(container.textContent).toBe('')
  })
})

describe('SeccionDiagnostico · LS122 · «marcados» se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('marcar-temas') ? new Response(JSON.stringify({ ok: true }), { status: 200 }) : new Response(JSON.stringify(estado), { status: 200 }),
      ),
    )
    const { container } = render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    fireEvent.click(await screen.findByRole('button', { name: DIAGNOSTICO.resultado.marcar(1) }))
    const region = container.querySelector('[role="status"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    fireEvent.click(await screen.findByRole('button', { name: DIAGNOSTICO.resultado.marcarConfirmar }))
    await waitFor(() => expect(region.textContent).toBe(DIAGNOSTICO.resultado.marcados))
    expect(container.querySelector('[role="status"]')).toBe(region)
  })
})
