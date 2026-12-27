// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { AgendarExamen, AvisoDeAgendar } from './agendar-examen'
import { AUTODIDACTA as T } from '@/lib/textos'

afterEach(cleanup)
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

describe('AgendarExamen (CG1)', () => {
  it('con fecha futura: un link «Agendar en mi calendario» a la ruta de la materia, que baja el archivo', () => {
    render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} />)
    const link = screen.getByRole('link', { name: T.calendario.boton })
    expect(link.getAttribute('href')).toBe('/api/autodidacta/7/calendario')
    expect(link.hasAttribute('download')).toBe(true)
    expect(screen.queryByText(T.calendario.ayuda)).toBeNull()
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

describe('AvisoDeAgendar (CK2 · L18-a): la fecha cambió', () => {
  const region = (c: HTMLElement) => c.querySelector('[role="status"]') as HTMLElement

  it('sin fechaCambiada, la región está vacía; con ella, el texto nuevo en la misma región', () => {
    const { container, rerender } = render(<AvisoDeAgendar fechaExamen={enDias(20)} />)
    const montada = region(container)
    expect(montada.textContent).toBe('')
    rerender(<AvisoDeAgendar fechaExamen={enDias(20)} fechaCambiada />)
    expect(region(container)).toBe(montada)
    expect(montada.textContent).toBe(T.calendario.agendarDeNuevo)
  })

  it('CK7a · fechaNueva (desde «¿Cómo te fue?») no dice «de nuevo», y va en cuerpo-s text-texto', () => {
    render(<AvisoDeAgendar fechaExamen={enDias(20)} fechaNueva />)
    const texto = screen.getByText(T.calendario.agendarNueva)
    expect(texto.className).toContain('cuerpo-s')
    expect(texto.className).toMatch(/text-texto(\s|$)/)
    expect(screen.queryByText(T.calendario.agendarDeNuevo)).toBeNull()
  })

  it('sin botón para agendar (sin fecha, pasado, invitado, vista previa) no dice nada', () => {
    const casos = [
      <AvisoDeAgendar key="b" fechaExamen={null} fechaCambiada />,
      <AvisoDeAgendar key="c" fechaExamen={enDias(-3)} fechaCambiada />,
      <AvisoDeAgendar key="d" fechaExamen={enDias(20)} fechaCambiada vistaPrevia />,
      <AvisoDeAgendar key="e" fechaExamen={enDias(20)} fechaCambiada conCuenta={false} />,
    ]
    for (const caso of casos) {
      const { container, unmount } = render(caso)
      expect(region(container).textContent).toBe('')
      unmount()
    }
  })

  it('el botón no lleva texto de aviso ni región viva', () => {
    const { container } = render(<AgendarExamen materiaId={7} fechaExamen={enDias(20)} />)
    const link = screen.getByRole('link', { name: T.calendario.boton })
    expect(link.textContent).toBe(T.calendario.boton)
    expect(link.className).toContain('min-h-11')
    expect(container.querySelector('p, [aria-live], [role="status"], [role="alert"]')).toBeNull()
  })
})

describe('CG7b · agendar-examen: el botón', () => {
  it('el botón va en columna, alineado a la izquierda', () => {
    const { container } = render(<AgendarExamen materiaId={3} fechaExamen="2099-01-01" className="basis-full" />)
    const raiz = container.querySelector('[data-agendar-examen]')
    expect(raiz?.className).toContain('flex-col')
    expect(raiz?.className).toContain('items-start')
    expect(raiz?.className).toContain('basis-full')
  })
})
