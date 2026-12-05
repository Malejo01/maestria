// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Recorrido } from './recorrido'
import { iniciarRecorrido, leerRecorrido, almacenDeSesion } from '@/lib/recorrido'
import { RECORRIDO as T } from '@/lib/textos'

const ubicacion = { camino: '/teacher', consulta: 'seccion=alumnos' }
vi.mock('next/navigation', () => ({
  usePathname: () => ubicacion.camino,
  useSearchParams: () => new URLSearchParams(ubicacion.consulta),
}))

const PASO = { ruta: '/teacher?seccion=alumnos', objetivo: 'alumno', texto: 'Tocá «+ Alumno» y escribí su nombre.' }

/** jsdom no maqueta: el botón «se ve» sólo si se le da una caja. */
function boton(objetivo: string, visible = true) {
  const b = document.createElement('button')
  b.textContent = 'Alumno'
  b.setAttribute('data-recorrido', objetivo)
  b.getBoundingClientRect = () =>
    ({ top: 100, left: 40, width: visible ? 90 : 0, height: visible ? 44 : 0, right: 130, bottom: 144, x: 40, y: 100, toJSON: () => ({}) }) as DOMRect
  document.body.appendChild(b)
  return b
}

beforeEach(() => {
  ubicacion.camino = '/teacher'
  ubicacion.consulta = 'seccion=alumnos'
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

describe('Recorrido (AM7)', () => {
  it('encuentra el objetivo por data-recorrido, lo marca y lleva el foco al globo', async () => {
    const objetivo = boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog', { name: T.etiquetaDelGlobo })
    expect(globo.textContent).toContain(PASO.texto)
    expect(screen.getByRole('button', { name: T.entendido })).toBeTruthy()
    expect(document.activeElement).toBe(globo)
    expect(document.querySelector('[data-recorrido-marca]')).toBeTruthy()
    expect(objetivo.isConnected).toBe(true)
  })

  it('Escape cierra el recorrido y lo borra', async () => {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog')
    fireEvent.keyDown(globo, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('«Entendido» pasa al paso siguiente y, en el último, termina', async () => {
    boton('alumno')
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO, { ...PASO, objetivo: 'otro', texto: 'Segundo paso.' }]))
    expect((await screen.findByRole('dialog')).textContent).toContain(T.paso(1, 2))
    fireEvent.click(screen.getByRole('button', { name: T.entendido }))
    // El segundo objetivo no está: pasa a «no lo vemos».
    await waitFor(() => expect(leerRecorrido(almacenDeSesion())?.indice).toBe(1))
    boton('otro')
    expect((await screen.findByRole('dialog')).textContent).toContain('Segundo paso.')
    fireEvent.click(screen.getByRole('button', { name: T.entendido }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('si el objetivo no aparece, lo dice y ofrece seguir', async () => {
    render(<Recorrido segundosDeEspera={0.05} />)
    act(() => void iniciarRecorrido([PASO]))
    const globo = await screen.findByRole('dialog')
    expect(globo.textContent).toContain(T.noEncontrado.titulo)
    expect(document.querySelector('[data-recorrido-marca]')).toBeNull()
    expect(document.activeElement).toBe(globo)
    fireEvent.click(screen.getByRole('button', { name: T.noEncontrado.seguir }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(leerRecorrido(almacenDeSesion())).toBeNull()
  })

  it('un objetivo oculto no cuenta: se usa el que se ve', async () => {
    boton('alumno', false)
    const visible = boton('alumno', true)
    render(<Recorrido />)
    act(() => void iniciarRecorrido([PASO]))
    await screen.findByRole('dialog')
    expect(document.querySelector('[data-recorrido-marca]')).toBeTruthy()
    expect(visible.isConnected).toBe(true)
  })

  it('en otra pantalla no muestra nada, y sigue esperando donde corresponde', async () => {
    boton('alumno')
    ubicacion.consulta = 'seccion=tareas'
    render(<Recorrido segundosDeEspera={0.05} />)
    act(() => void iniciarRecorrido([PASO]))
    await new Promise((r) => setTimeout(r, 120))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(leerRecorrido(almacenDeSesion())).not.toBeNull()
  })

  it('sobrevive a la navegación: un recorrido ya iniciado aparece al llegar a su pantalla', async () => {
    iniciarRecorrido([PASO])
    boton('alumno')
    render(<Recorrido />)
    expect((await screen.findByRole('dialog')).textContent).toContain(PASO.texto)
  })
})
