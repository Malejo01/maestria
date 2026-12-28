// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { pedirJson, refresh } = vi.hoisted(() => ({ pedirJson: vi.fn(), refresh: vi.fn() }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { PonerLaFecha } from './poner-la-fecha'
import { AUTODIDACTA as A, AUTODIDACTA_SIN_FECHA as T } from '@/lib/textos'

const props = { materiaId: 57, fechaExamen: null, portal: false, vistaPrevia: false, invitado: false, conResultados: false }
const boton = () => screen.getByRole('button', { name: T.boton }) as HTMLButtonElement
const campo = () => screen.getByLabelText(A.fechaExamen) as HTMLInputElement
const elegirYGuardar = () => {
  fireEvent.change(campo(), { target: { value: '2027-02-12' } })
  fireEvent.click(boton())
}

beforeEach(() => {
  // L21-d: las fechas que se eligen abajo (febrero y marzo de 2027) tienen que ser futuras el día que se corra.
  vi.setSystemTime(new Date('2026-12-27T15:00:00Z'))
  pedirJson.mockReset()
  refresh.mockReset()
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

describe('L13.1-a · «¿Cuándo rendís?»', () => {
  it('con cuenta y sin fecha: título, detalle, ancla y campo de 44 px sin fecha puesta', () => {
    const { container } = render(<PonerLaFecha {...props} />)
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.detalle)).toBeTruthy()
    expect(container.querySelector('#fecha-del-examen')).toBeTruthy()
    expect(campo().value).toBe('')
    expect(campo().className).toContain('min-h-11')
    expect(campo().min).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it.each([
    ['en el portal', { portal: true }],
    ['en la vista previa del docente', { vistaPrevia: true }],
    ['sin cuenta', { invitado: true }],
    ['con fecha', { fechaExamen: '2027-02-12' }],
  ])('no se ve %s', (_caso, extra) => {
    const { container } = render(<PonerLaFecha {...props} {...extra} />)
    expect(container.innerHTML).toBe('')
  })

  it('con la mesa del instituto, la pista con el rango; no precarga ni limita la fecha', () => {
    render(<PonerLaFecha {...props} proximaMesa={{ tipo: 'mesa', nombre: 'Mesa de febrero', desde: '2099-02-08', hasta: '2099-02-19' }} />)
    expect(screen.getByText(T.mesa('Mesa de febrero', '8 de febrero', '19 de febrero'))).toBeTruthy()
    expect(campo().value).toBe('')
    expect(campo().max.startsWith('2099')).toBe(false)
  })

  it('el botón es secundario sin resultados y principal con resultados', () => {
    render(<PonerLaFecha {...props} />)
    expect(boton().className).toContain('border-borde-control')
    cleanup()
    render(<PonerLaFecha {...props} conResultados />)
    expect(boton().className).toContain('bg-accion')
  })

  it('guardar llama al PATCH una vez, vuelve a leer y dice hasta cuándo va el plan', async () => {
    pedirJson.mockResolvedValue({ data: { fechaExamen: '2027-02-12', pase: null, resultado: 'sin-pase' } })
    const alGuardar = vi.fn()
    const { rerender } = render(<PonerLaFecha {...props} alGuardar={alGuardar} />)
    elegirYGuardar()
    await waitFor(() => expect(alGuardar).toHaveBeenCalledTimes(1))
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson.mock.calls[0][0]).toBe('/api/autodidacta/57')
    expect(pedirJson.mock.calls[0][1].method).toBe('PATCH')
    expect(JSON.parse(pedirJson.mock.calls[0][1].body)).toEqual({ fechaExamen: '2027-02-12' })
    expect(refresh).toHaveBeenCalledTimes(1)
    // La materia se vuelve a leer y llega con fecha: queda el aviso, sin el formulario.
    rerender(<PonerLaFecha {...props} fechaExamen="2027-02-12" alGuardar={alGuardar} />)
    const linea = screen.getByText(T.listo('12/2/2027'))
    expect(screen.queryByRole('button', { name: T.boton })).toBeNull()
    // El foco va a la línea «Listo: …» (así se lee), no al título que sigue preguntando; visible y sin repetirla en otra región.
    expect(document.activeElement).toBe(linea)
    expect(linea.getAttribute('tabindex')).toBe('-1')
    expect(linea.getAttribute('aria-hidden')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    // Si después cambia la fecha desde otro lado, el aviso viejo se va.
    rerender(<PonerLaFecha {...props} fechaExamen="2027-03-01" alGuardar={alGuardar} />)
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
  })

  it('C428 · bajo «Listo: …» ofrece agendar el examen', async () => {
    pedirJson.mockResolvedValue({ data: { fechaExamen: '2027-02-12', pase: null, resultado: 'sin-pase' } })
    const { container, rerender } = render(<PonerLaFecha {...props} />)
    expect(container.querySelector('[data-agendar-examen]')).toBeNull()
    elegirYGuardar()
    const aviso = await screen.findByText(A.calendario.agendarPrimera)
    const link = screen.getByRole('link', { name: A.calendario.boton })
    expect(link.getAttribute('href')).toBe('/api/autodidacta/57/calendario')
    // El foco cae en «Listo»: la descripción hace que se lea también el pedido de agendar.
    const listo = screen.getByText(T.listo('12/2/2027'))
    expect(aviso.id).not.toBe('')
    expect(listo.getAttribute('aria-describedby')).toBe(aviso.id)
    expect(aviso.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // La pantalla ya lo ofrece en otro lado (cambió la fecha): acá no se repite.
    rerender(<PonerLaFecha {...props} fechaExamen="2027-02-12" sinAgendar />)
    expect(container.querySelector('[data-agendar-examen]')).toBeNull()
    expect(screen.queryByText(A.calendario.agendarPrimera)).toBeNull()
    expect(screen.getByText(T.listo('12/2/2027')).getAttribute('aria-describedby')).toBeNull()
  })

  it('con un error lo dice, marca el campo y le devuelve el foco', async () => {
    pedirJson.mockResolvedValue({ error: 'No pudimos cambiar la fecha.' })
    render(<PonerLaFecha {...props} />)
    elegirYGuardar()
    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos cambiar la fecha.')
    await waitFor(() => expect(document.activeElement).toBe(campo()))
    expect(campo().getAttribute('aria-invalid')).toBe('true')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('«Todavía no sé» la esconde, también al volver en la misma sesión, y el foco va al título de la página', () => {
    const { container } = render(
      <>
        <h1>Materia</h1>
        <PonerLaFecha {...props} />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: T.todaviaNo }))
    expect(container.querySelector('#fecha-del-examen')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Materia' }))
    cleanup()
    render(<PonerLaFecha {...props} />)
    expect(screen.queryByRole('heading', { name: T.titulo })).toBeNull()
    cleanup()
    render(<PonerLaFecha {...props} materiaId={58} />)
    expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy()
  })

  it('llegando desde la lista (#fecha-del-examen) se ve aunque la haya cerrado, y el foco cae en el campo', () => {
    window.sessionStorage.setItem('maestria:sin-fecha:57', '1')
    window.history.replaceState(null, '', '/autodidacta/57#fecha-del-examen')
    render(<PonerLaFecha {...props} />)
    expect(document.activeElement).toBe(campo())
  })
})
