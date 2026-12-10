/**
 * LS113 · Lo que repiten los tests de «sesión vencida» de las pantallas que leen con `pedirJson` (LS95b y LS95c):
 * una lectura que responde 401 `sesion_vencida` no debe pintar `CargaFallida` ni sumar un segundo aviso a la franja global.
 *
 * Uso, en un test de jsdom:
 *   const avisada = simularSesionVencida()
 *   render(<Pantalla />)
 *   await esperarQueSeAsiente(avisada)
 *   expect(...)   // lo que queda en pantalla
 */
import { expect, vi } from 'vitest'
import { act, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'

/** Vacía la memoria de lecturas y hace que todo `fetch` responda con ese estado y ese cuerpo JSON. */
export function responderConError(estado: number, cuerpo: unknown): void {
  olvidarLecturas()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado })))
}

/**
 * El servidor contesta 401 `sesion_vencida`. Devuelve la promesa del aviso global: `pedirJson` lo dispara justo antes de
 * devolver el error, así que esperarla garantiza que la pantalla ya recibió la respuesta. Hay que llamarla ANTES de
 * dibujar, para que el oyente esté puesto cuando salga el evento.
 */
export function simularSesionVencida(): Promise<void> {
  responderConError(401, { error: 'sesion_vencida' })
  return new Promise<void>((resolver) => window.addEventListener(EVENTO_SESION_VENCIDA, () => resolver(), { once: true }))
}

/** Espera a que la pantalla haya pedido, a que salga el aviso y a que React asiente el estado: ahí se afirma. */
export async function esperarQueSeAsiente(avisada: Promise<void>): Promise<void> {
  await waitFor(() => expect(fetch).toHaveBeenCalled())
  await avisada
  await act(async () => {})
}
