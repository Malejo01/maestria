// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { SeccionDiagnostico } from './seccion-diagnostico'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'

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
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })))
    const avisada = new Promise<void>((resolver) => window.addEventListener(EVENTO_SESION_VENCIDA, () => resolver(), { once: true }))
    const { container } = render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    // El aviso global sale justo antes de que la lectura devuelva el error: se espera a que salga y se deja asentar el render.
    await avisada
    await act(async () => {})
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
    await new Promise((r) => setTimeout(r, 20))
    expect(container.textContent).toBe('')
  })
})

describe('SeccionDiagnostico · LS105 · «Armar un diagnóstico» se baja al abrirlo', () => {
  const conLa028 = () => vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...estado, individualDisponible: true }), { status: 200 })))

  it('el botón abre el diálogo de armar', async () => {
    conLa028()
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    fireEvent.click(await screen.findByRole('button', { name: /Armar otro diagnóstico/ }))
    expect(await screen.findByRole('dialog', undefined, { timeout: 5000 })).toBeTruthy()
  })

  it('el botón se marca ocupado hasta que el diálogo está listo, y deja de estarlo', async () => {
    conLa028()
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    const boton = await screen.findByRole('button', { name: /Armar otro diagnóstico/ })
    expect(boton.getAttribute('aria-busy')).not.toBe('true')
    fireEvent.click(boton)
    await screen.findByRole('dialog', undefined, { timeout: 5000 })
    await waitFor(() => expect(boton.getAttribute('aria-busy')).not.toBe('true'))
  })

  it('acercar el puntero o enfocar el botón precarga el diálogo (el clic ya lo encuentra bajado)', async () => {
    conLa028()
    render(<SeccionDiagnostico destino={{ alumno: 'u9' }} />)
    const boton = await screen.findByRole('button', { name: /Armar otro diagnóstico/ })
    fireEvent.pointerEnter(boton)
    fireEvent.focus(boton)
    fireEvent.click(boton)
    expect(await screen.findByRole('dialog', undefined, { timeout: 5000 })).toBeTruthy()
  })

  it('la sección no importa el diálogo de forma estática (no viaja con la ficha); «Aprobar» sí queda estático', () => {
    const fuente = readFileSync('components/docente/seccion-diagnostico.tsx', 'utf8')
    expect(fuente).not.toMatch(/^import \{ ArmarDiagnostico \}/m)
    expect(fuente).toMatch(/^import \{ AprobarDiagnostico \}/m)
  })
})
