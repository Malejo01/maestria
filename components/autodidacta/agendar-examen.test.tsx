// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AgendarExamen } from './agendar-examen'
import { AUTODIDACTA as T } from '@/lib/textos'

afterEach(cleanup)
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

describe('AgendarExamen (CG1)', () => {
  it('con fecha futura: un link «Agendar en mi calendario» a la ruta de la materia, que baja el archivo', () => {
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} />)
    const link = screen.getByRole('link', { name: T.calendario.boton })
    expect(link.getAttribute('href')).toBe('/api/autodidacta/7/calendario')
    expect(link.hasAttribute('download')).toBe(true)
    expect(screen.getByText(T.calendario.ayuda)).toBeTruthy()
  })
  it('el nombre accesible es el texto visible y mide al menos 44 px (min-h-11)', () => {
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} />)
    const link = screen.getByRole('link', { name: T.calendario.boton })
    expect(link.textContent).toBe(T.calendario.boton)
    expect(link.className).toContain('min-h-11')
  })
  it('el día del examen todavía se dibuja', () => {
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(0)} />)
    expect(screen.queryByRole('link', { name: T.calendario.boton })).toBeTruthy()
  })
  it('no se dibuja en el portal, sin fecha, con el examen pasado ni en vista previa de docente, ni a un invitado', () => {
    const casos = [
      <AgendarExamen key="a" materiaId={7} fechaExamen={enDias(20)} portal />,
      <AgendarExamen key="b" materiaId={7} fechaExamen={null} />,
      <AgendarExamen key="c" materiaId={7} fechaExamen={enDias(-3)} />,
      <AgendarExamen key="d" materiaId={7} fechaExamen={enDias(20)} vistaPrevia />,
      <AgendarExamen key="e" materiaId={7} fechaExamen={enDias(20)} conCuenta={false} />,
    ]
    for (const caso of casos) {
      const { container, unmount } = render(caso)
      expect(container.innerHTML).toBe('')
      unmount()
    }
  })
})

describe('AgendarExamen (CK2): la fecha cambió', () => {
  it('sin fechaCambiada, la ayuda de siempre; con ella, el texto nuevo', () => {
    const { unmount } = render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} />)
    expect(screen.getByText(T.calendario.ayuda)).toBeTruthy()
    expect(screen.queryByText(T.calendario.agendarDeNuevo)).toBeNull()
    unmount()
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} fechaCambiada />)
    expect(screen.getByText(T.calendario.agendarDeNuevo)).toBeTruthy()
    expect(screen.queryByText(T.calendario.ayuda)).toBeNull()
  })
  it('CK7a · fechaNueva (desde «¿Cómo te fue?») no dice «de nuevo», y los recordatorios van en cuerpo-s text-texto', () => {
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} fechaCambiada fechaNueva />)
    const texto = screen.getByText(T.calendario.agendarNueva)
    expect(texto.className).toContain('cuerpo-s')
    expect(texto.className).toMatch(/text-texto(\s|$)/)
    expect(screen.queryByText(T.calendario.agendarDeNuevo)).toBeNull()
  })
  it('el botón no cambia y no hay región viva', () => {
    const { container } = render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} fechaCambiada />)
    const link = screen.getByRole('link', { name: T.calendario.boton })
    expect(link.textContent).toBe(T.calendario.boton)
    expect(link.className).toContain('min-h-11')
    expect(container.querySelector('[aria-live],[role="status"],[role="alert"]')).toBeNull()
  })
  it('con fechaCambiada tampoco se dibuja en el portal, sin fecha, pasado, invitado ni vista previa', () => {
    const casos = [
      <AgendarExamen key="a" materiaId={7} fechaExamen={enDias(20)} fechaCambiada portal />,
      <AgendarExamen key="b" materiaId={7} fechaExamen={null} fechaCambiada />,
      <AgendarExamen key="c" materiaId={7} fechaExamen={enDias(-3)} fechaCambiada />,
      <AgendarExamen key="d" materiaId={7} fechaExamen={enDias(20)} fechaCambiada vistaPrevia />,
      <AgendarExamen key="e" materiaId={7} fechaExamen={enDias(20)} fechaCambiada conCuenta={false} />,
    ]
    for (const caso of casos) {
      const { container, unmount } = render(caso)
      expect(container.innerHTML).toBe('')
      unmount()
    }
  })
})

describe('CG7b · agendar-examen: el botón y su ayuda', () => {
  it('el botón y la ayuda van en columna, alineados a la izquierda', () => {
    const { container } = render(<AgendarExamen materiaId={3} fechaExamen="2099-01-01" className="basis-full" />)
    const raiz = container.querySelector('[data-agendar-examen]')
    expect(raiz?.className).toContain('flex-col')
    expect(raiz?.className).toContain('items-start')
    expect(raiz?.className).toContain('basis-full')
  })
})
