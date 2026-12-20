// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { responderConError, simularSesionVencida, esperarQueSeAsiente } from '@/tests/ayudas/sesion-vencida'

const T = PAGINA_DEL_GRUPO.tareas.masErradas

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const responder = (cuerpo: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 })))

describe('CL3 · PreguntasDeLaTarea', () => {
  it('lista con h4, el conteo en texto y la correcta', async () => {
    responder({ preguntas: [{ indice: 2, consigna: 'Cuánto es 2+2', tema: 'Sumas', erraron: 3, de: 4, correcta: 'B) cuatro' }] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('heading', { level: 4, name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.cuantos(3, 4))).toBeTruthy()
    expect(screen.getByText('La erraron 3 de 4 en el primer intento')).toBeTruthy()
    expect(screen.getByText(T.correcta('B) cuatro'))).toBeTruthy()
    expect(screen.getByText('Cuánto es 2+2')).toBeTruthy()
    expect(screen.getByText(T.tema('Sumas'))).toBeTruthy()
  })

  it('vacío: su texto', async () => {
    responder({ preguntas: [] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.vacio)).toBeTruthy()
  })

  it('mientras carga no dibuja nada visible (no empuja lo de abajo): solo la región status vacía, ya montada', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(container.textContent).toBe('')
    expect(container.querySelector('section')).toBeNull()
    const region = container.querySelector('[role="status"]')!
    expect(region.className).toContain('empty:sr-only')
    expect(region.childElementCount).toBe(0)
  })

  it('CL6b · la región ya existía antes del error (el mismo nodo) y «Probar de nuevo» limpia el error mientras reintenta', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((_, rechazar) => setTimeout(() => rechazar(new Error('x')), 0))))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const region = container.querySelector('[role="status"]')!
    expect(await screen.findByText(T.error)).toBeTruthy()
    expect(container.querySelector('[role="status"]')).toBe(region)
    expect(region.contains(screen.getByText(T.error))).toBe(true)
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    fireEvent.click(screen.getByRole('button', { name: T.probarDeNuevo }))
    expect(screen.queryByText(T.error)).toBeNull()
    expect(screen.queryByRole('button', { name: T.probarDeNuevo })).toBeNull()
    expect(region.textContent).toBe('')
  })

  it('error: su texto', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.error)).toBeTruthy()
  })

  it('error: dentro de la sección con su título, región status siempre montada y «Probar de nuevo» repite el pedido', async () => {
    responderConError(500, { error: 'Se cayó' })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('heading', { level: 4, name: T.titulo })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(T.error)
    const boton = screen.getByRole('button', { name: T.probarDeNuevo })
    expect(boton.className).toContain('min-h-11')
    responder({ preguntas: [{ indice: 1, consigna: 'Otra', tema: null, erraron: 2, de: 3, correcta: null }] })
    fireEvent.click(boton)
    expect(await screen.findByText('Otra')).toBeTruthy()
    expect(screen.queryByText(T.error)).toBeNull()
    expect(container.querySelector('[role="status"]')?.textContent).toBe('')
  })

  it('sesión vencida: no pinta el error (ya lo dice la franja global)', async () => {
    const avisada = simularSesionVencida()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByText(T.error)).toBeNull()
  })

  describe('CM3 · armar un repaso', () => {
    const p = (indice: number, tema: string | null, clave?: string) => ({ indice, consigna: `C${indice}`, tema, erraron: 2, de: 3, correcta: 'A) x', ...(clave ? { clave } : {}) })

    it('el botón es un enlace con (N), lleva a Armar con las claves y los temas, y no pide nada al tocarlo', async () => {
      responder({ preguntas: [p(1, 'Sumas', '12:1'), p(2, 'Sumas', '12:2'), p(3, 'Restas', '12:3')], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      const enlace = await screen.findByRole('link', { name: T.armarRepaso(3) })
      expect(enlace.textContent).toBe('Armar un repaso con estas (3)')
      const q = new URL(enlace.getAttribute('href') as string, 'http://x').searchParams
      expect(q.get('seccion')).toBe('tareas')
      expect(q.get('materia')).toBe('7')
      expect(q.getAll('preguntas')).toEqual(['12:1', '12:2', '12:3'])
      expect(q.getAll('temas')).toEqual(['Sumas', 'Restas'])
      expect((enlace.className)).toContain('min-h-11')
      expect((fetch as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(1)
    })
    it('cuenta solo las que tienen clave', async () => {
      responder({ preguntas: [p(1, 'A', '12:1'), p(2, 'B')], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      expect(await screen.findByRole('link', { name: T.armarRepaso(1) })).toBeTruthy()
    })
    it('no aparece con 0 claves, con repaso null, en el vacío ni en el error', async () => {
      responder({ preguntas: [p(1, 'A')], repaso: { materiaId: 7 } })
      const a = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText('C1')
      expect(screen.queryByRole('link')).toBeNull()
      a.unmount()
      responder({ preguntas: [p(1, 'A', '12:1')], repaso: null })
      const b = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText('C1')
      expect(screen.queryByRole('link')).toBeNull()
      b.unmount()
      responder({ preguntas: [], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText(T.vacio)
      expect(screen.queryByRole('link')).toBeNull()
    })
    it('en el error no hay botón', async () => {
      responderConError(500, { error: 'Se cayó' })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText(T.error)
      expect(screen.queryByRole('link')).toBeNull()
    })
  })

  it('CN3 · la incorrecta más elegida va después de «La correcta», en nota y sin nombres; sin masElegida no aparece', async () => {
    responder({ preguntas: [
      { indice: 1, consigna: 'Capital', tema: null, erraron: 4, de: 5, correcta: 'A) Lima', masElegida: { texto: 'París', veces: 3 } },
      { indice: 2, consigna: 'Otra', tema: null, erraron: 2, de: 5, correcta: 'A) X' },
    ] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const linea = await screen.findByText(T.masElegida('París', 3, 4))
    expect(linea.textContent).toBe('Eligieron «París»: 3 de las 4 que se equivocaron')
    const fila = linea.closest('p')!
    expect(fila.className).toContain('nota')
    expect(fila.className).toContain('text-texto')
    expect(fila.querySelector('svg.text-flojo[aria-hidden="true"]')).toBeTruthy()
    expect(screen.getByText(T.correcta('A) Lima')).closest('p')!.querySelector('svg.text-logrado[aria-hidden="true"]')).toBeTruthy()
    const correcta = screen.getByText(T.correcta('A) Lima'))
    expect(correcta.compareDocumentPosition(linea) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelectorAll('[data-mas-elegida]')).toHaveLength(1)
    expect(container.querySelector('p.line-clamp-2')).toBeTruthy()
  })
})
