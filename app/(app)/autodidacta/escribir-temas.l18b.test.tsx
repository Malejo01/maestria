// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/** L18-b · Los temas escritos se leen solos al salir del campo; si quedó texto sin usar, el aviso dice qué tocar. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
// Cuenta los montajes: un remontaje mientras se abre el selector de archivos pierde el click.
let montajesDelSelector = 0
vi.mock('@/components/autodidacta/archivo-del-programa', async () => {
  const { useEffect } = await import('react')
  return {
    ArchivoDelPrograma: ({ onElegido }: { onElegido: (f: File) => void }) => {
      useEffect(() => {
        montajesDelSelector += 1
      }, [])
      return (
        <button type="button" onClick={() => onElegido(new File(['x'], 'Antropologia.pdf', { type: 'application/pdf' }))}>
          Elegir programa de prueba
        </button>
      )
    },
  }
})

import { AutodidactaCliente as Pagina } from './autodidacta-cliente'
import { AUTODIDACTA } from '@/lib/textos'

const E = AUTODIDACTA.escribirTemas

beforeEach(() => {
  montajesDelSelector = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url === '/api/curriculum/parse-program'
          ? { units: [{ name: 'Unidad A', topics: [{ name: 'Del archivo' }, { name: 'Otro del archivo' }] }], extractionMethod: 'ai' }
          : { disponible: true, materias: [], archivadas: [] },
    })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function abrirElCampo() {
  render(<Pagina />)
  fireEvent.click(await screen.findByRole('button', { name: E.boton }))
  const campo = (await screen.findByLabelText(E.etiqueta)) as HTMLTextAreaElement
  campo.focus()
  return campo
}
const otroCampo = () => screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement

describe('L18-b · los temas al salir del campo', () => {
  it('se leen solos, sin tocar «Usar estos temas»', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    otroCampo().focus()
    expect(await screen.findByText(E.anotamos(1, 2))).toBeTruthy()
    expect(screen.queryByText(E.tocaUsar)).toBeNull()
  })

  it('con texto sin usar, el aviso dice que toque «Usar estos temas»', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    expect(screen.getByText(E.tocaUsar).id).toBe('crear-materia-falta')
    expect(screen.queryByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeNull()
  })

  it('si no se pudo leer, el error queda sin robar el foco y abajo se dice lo que falta', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites, derivadas, integrales, series' } })
    otroCampo().focus()
    expect(await screen.findByText(E.todoEnUnRenglon)).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(otroCampo()))
    expect(screen.queryByText(E.tocaUsar)).toBeNull()
    expect(screen.getByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeTruthy()
  })

  it('con un archivo ya leído, salir del campo no pisa la lectura ni lo desmarcado', async () => {
    const campo = await abrirElCampo()
    fireEvent.click(screen.getByRole('button', { name: 'Elegir programa de prueba' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Otro del archivo/ }))
    fireEvent.click(screen.getByRole('button', { name: E.boton }))
    const otra = (await screen.findByLabelText(E.etiqueta)) as HTMLTextAreaElement
    expect(campo).not.toBe(otra)
    otra.focus()
    fireEvent.change(otra, { target: { value: 'Límites\nDerivadas' } })
    otroCampo().focus()
    await vaciarPromesas()
    expect(screen.queryByText(E.anotamos(1, 2))).toBeNull()
    expect(screen.getByText(AUTODIDACTA.temasLeidos(1, 2))).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: /Otro del archivo/ }) as HTMLInputElement).checked).toBe(false)
  })

  it('leer al salir no remonta el selector de archivos; «Usar estos temas» sí lo limpia', async () => {
    const campo = await abrirElCampo()
    const selector = screen.getByRole('button', { name: 'Elegir programa de prueba' })
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    selector.focus()
    expect(await screen.findByText(E.anotamos(1, 2))).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Elegir programa de prueba' })).toBe(selector)
    expect(montajesDelSelector).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: E.usar }))
    await waitFor(() => expect(montajesDelSelector).toBe(2))
  })

  it('el campo vacío no reclama nada al salir', async () => {
    await abrirElCampo()
    otroCampo().focus()
    expect(screen.queryByText(E.sinTemas)).toBeNull()
    expect(screen.getByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeTruthy()
  })

  it('volver a salir sin cambios no deshace lo que se desmarcó', async () => {
    const campo = await abrirElCampo()
    fireEvent.change(campo, { target: { value: 'Límites\nDerivadas' } })
    otroCampo().focus()
    await screen.findByText(E.anotamos(1, 2))
    const casilla = screen.getByRole('checkbox', { name: /Derivadas/ }) as HTMLInputElement
    fireEvent.click(casilla)
    campo.focus()
    otroCampo().focus()
    expect((screen.getByRole('checkbox', { name: /Derivadas/ }) as HTMLInputElement).checked).toBe(false)
  })
})
