// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MisAlumnos } from './mis-alumnos'
import { MIS_ALUMNOS } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { instalarAvisoDeSesionVencida, olvidarLaInstalacion } from '@/lib/sesion-vencida'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

/**
 * LS64 · «Mis alumnos»: el docente quita a los que nunca respondieron con un DELETE/POST de `fetch` directo y la lista se
 * vuelve a leer. Si justo había una lectura de la lista en vuelo (una recarga por «refrescarCon»), la relectura no puede
 * unirse a esa lectura de ANTES de quitarlos: los volvería a mostrar. Datos ficticios.
 */
const original = window.fetch
const fila = (userId: string, nombre: string, intentos: number) => ({
  clave: `alumno-${userId}`, userId, pendiente: null, nombre, contexto: 'Matemática', materias: [{ id: 1, nombre: 'Matemática' }],
  chips: [], temaMasFlojo: null, ultimaVez: intentos ? '2026-11-18T12:00:00Z' : null, intentos, tareasEntregadas: 0, correctas: 0, calificadas: 0,
})
const base = { sugerencia: null, resumen: { temaFlojo: null, tareasEstaSemana: 0 }, materias: [{ id: 1, nombre: 'Matemática', nivel: 'Secundario', grado: '3er Año' }], quitados: [] }
const conTodos = { ...base, alumnos: [fila('a', 'Ana Ruiz', 3), fila('b', 'Beto Gómez', 0), fila('c', 'Cami Sosa', 0)] }
const sinLosQuitados = { ...base, alumnos: [fila('a', 'Ana Ruiz', 3)] }
const json = (c: unknown) => new Response(JSON.stringify(c), { status: 200, headers: { 'Content-Type': 'application/json' } })

let lecturas: ((c: unknown) => void)[]
let escribio: boolean

beforeEach(() => {
  olvidarLecturas()
  olvidarLaInstalacion()
  lecturas = []
  escribio = false
  window.fetch = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(entrada)
    if (init?.method === 'POST' && url.includes('quitar-sin-respuestas')) {
      escribio = true
      return json({ quitados: 2 })
    }
    if (url.startsWith('/api/teacher/alumnos')) {
      // Antes de la escritura la lectura queda colgada (la suelta el test); después, el servidor ya no los tiene.
      if (escribio) return json(sinLosQuitados)
      return new Promise<Response>((resolver) => lecturas.push((c) => resolver(json(c))))
    }
    return json({})
  }) as unknown as typeof fetch
  instalarAvisoDeSesionVencida()
})
afterEach(async () => {
  cleanup()
  // Deja pasar lo que quedó pendiente de lo desmontado antes de restaurar `fetch`; no espera ningún resultado.
  await new Promise<void>((r) => setTimeout(r, 0))
  window.fetch = original
})

describe('LS64 · mis alumnos después de quitar a los que no respondieron', () => {
  it('una recarga que salió antes y vuelve después no los devuelve a la lista', async () => {
    const props = { agregarAbierto: false, onAgregarCambia: () => {}, onArmarTarea: () => {} }
    const { rerender } = render(<MisAlumnos {...props} refrescarCon={0} />)
    await waitFor(() => expect(lecturas).toHaveLength(1))
    lecturas[0](conTodos) // carga inicial
    fireEvent.click(await screen.findByRole('button', { name: MIS_ALUMNOS.sinRespuestas.boton(2) }))

    // Una recarga (el panel cambió) sale ANTES de quitarlos y queda en vuelo.
    rerender(<MisAlumnos {...props} refrescarCon={1} />)
    await waitFor(() => expect(lecturas).toHaveLength(2))

    fireEvent.click(screen.getByRole('button', { name: MIS_ALUMNOS.sinRespuestas.confirmar(2) }))
    await waitFor(() => expect(escribio).toBe(true))
    lecturas[1](conTodos) // la recarga vieja vuelve con los tres: es de antes de quitarlos
    await waitFor(() => expect(screen.queryByText('Beto Gómez')).toBeNull(), { timeout: 3000 })
    expect(screen.getByText('Ana Ruiz')).toBeTruthy()
  })
})
