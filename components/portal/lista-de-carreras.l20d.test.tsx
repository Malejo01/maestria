// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ListaDeCarreras, type PasoDelPortal } from './lista-de-carreras'
import { FocoTrasQuitar } from '@/components/sistema/foco-tras-quitar'
import type { CarreraDelPortal } from '@/lib/portal-institucion'
import { PORTAL } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

afterEach(cleanup)

const materia = (slug: string) => ({ slug, nombre: `Materia ${slug}`, unidades: 1, temas: 2 })
const carreras = [
  { nombre: 'Carrera A', anios: [{ anio: 1, materias: [materia('a1')] }, { anio: 2, materias: [materia('a2')] }] },
  { nombre: 'Carrera B', anios: [{ anio: 1, materias: [materia('b1')] }] },
] as unknown as CarreraDelPortal[]

function Portal({ inicial = { carrera: null, anio: null } }: { inicial?: PasoDelPortal }) {
  const [paso, setPaso] = useState<PasoDelPortal>(inicial)
  return (
    <main id="contenido" tabIndex={-1}>
      <FocoTrasQuitar />
      <h1>Instituto Demo</h1>
      <ListaDeCarreras slug="instituto-demo" carreras={carreras} paso={paso} alCambiar={setPaso} alElegir={() => {}} />
    </main>
  )
}

const titulo = () => screen.getByRole('heading', { level: 2 })
const conFocoEnElTitulo = (texto: string) =>
  waitFor(() => {
    expect(titulo().textContent).toBe(texto)
    expect(document.activeElement).toBe(titulo())
  })

describe('ListaDeCarreras · L20-d · al cambiar de paso el foco va al título', () => {
  it('al entrar no se mueve el foco', async () => {
    render(<Portal />)
    await vaciarPromesas()
    expect(document.activeElement).toBe(document.body)
  })

  it('de carrera a año, de año a materias y de vuelta', async () => {
    const user = userEvent.setup()
    render(<Portal />)
    await user.click(screen.getByRole('button', { name: /Carrera A/ }))
    await conFocoEnElTitulo(PORTAL.pasos.anio)
    expect(titulo().getAttribute('tabindex')).toBe('-1')
    await user.click(screen.getByRole('button', { name: PORTAL.portada.anio(2) }))
    await conFocoEnElTitulo(PORTAL.pasos.dondeEstas('Carrera A', PORTAL.portada.anio(2)))
    await user.click(screen.getByRole('button', { name: PORTAL.pasos.volverA('anio') }))
    await conFocoEnElTitulo(PORTAL.pasos.anio)
    await user.click(screen.getByRole('button', { name: PORTAL.pasos.volverA('carrera') }))
    await conFocoEnElTitulo(PORTAL.pasos.carrera)
  })

  it('con un solo año se salta a las materias y el foco va a su título', async () => {
    const user = userEvent.setup()
    render(<Portal />)
    await user.click(screen.getByRole('button', { name: /Carrera B/ }))
    await conFocoEnElTitulo(PORTAL.pasos.dondeEstas('Carrera B', PORTAL.portada.anio(1)))
  })
})
