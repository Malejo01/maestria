// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { MIS_ALUMNOS as T } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

/** EQC10.6 · La planilla de «Mis alumnos»: primero la nota y el tema flojo, y cada celda bajo su encabezado. */
afterEach(async () => {
  cleanup()
  await new Promise<void>((r) => setTimeout(r, 0))
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

const alumno = {
  clave: 'alumno-a', userId: 'a', pendiente: null, nombre: 'Ana Ruiz', contexto: 'Física · 4.º B',
  materias: [{ id: 1, nombre: 'Física' }], chips: [], temaMasFlojo: 'Cinemática', ultimaVez: null,
  intentos: 2, practicas: 3, tareasEntregadas: 5, notaDeTareas: 7.5, correctas: 6, calificadas: 8,
}

async function planilla() {
  const cuerpo = { alumnos: [alumno], quitados: [], sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [{ id: 1, nombre: 'Física' }], hayLa051: true }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 })))
  render(<MisAlumnos agregarAbierto={false} onAgregarCambia={() => {}} onArmarTarea={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: /planilla/i }))
  return screen.getByRole('table', { name: T.planilla.titulo })
}

describe('EQC10.6 · la planilla de «Mis alumnos»', () => {
  it('el orden: nombre, nota de tareas, tema más flojo y el resto', async () => {
    const tabla = await planilla()
    expect(within(tabla).getAllByRole('columnheader').map((th) => th.textContent)).toEqual([
      'Alumno', 'Nota de tareas', 'Tema más flojo', 'Última actividad', 'Qué prepara', 'Prácticas', 'Tareas entregadas', 'Aciertos en práctica',
    ])
  })

  it('cada celda está bajo su encabezado', async () => {
    const tabla = await planilla()
    const titulos = within(tabla).getAllByRole('columnheader').map((th) => th.textContent as string)
    const fila = within(tabla).getAllByRole('row')[1]
    const celdas = Object.fromEntries(Array.from(fila.children).map((c, i) => [titulos[i], c.textContent]))
    expect(Object.keys(celdas)).toHaveLength(titulos.length)
    expect(celdas['Alumno']).toBe('Ana Ruiz')
    expect(celdas['Nota de tareas']).toContain('7,5')
    expect(celdas['Tema más flojo']).toContain('Cinemática')
    expect(celdas['Última actividad']).toBe('Todavía sin actividad')
    expect(celdas['Qué prepara']).toContain('Física · 4.º B')
    expect(celdas['Prácticas']).toBe('3')
    expect(celdas['Tareas entregadas']).toBe('5')
    expect(celdas['Aciertos en práctica']).toBe('6 de 8 (75 %)')
    expect(fila.children[0].getAttribute('scope')).toBe('row')
  })

  it('en el celular, «Cargar qué prepara y para cuándo» no va en la planilla', async () => {
    const tabla = await planilla()
    const enlace = within(tabla).getByRole('link', { name: T.cargarPreparacion })
    expect(enlace.parentElement!.className.split(' ')).toContain('max-sm:hidden')
  })
})
