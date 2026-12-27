// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ProgresoPorUnidad, QueCambio, TemasAReforzar } from './progreso-por-unidad'
import { ofrecidosPorElCambio } from '@/lib/que-cambio'
import { AUTODIDACTA_PROGRESO as P } from '@/lib/textos'

afterEach(cleanup)

const unidades = [
  { id: 'u1', name: 'Unidad 1', topics: [{ name: 'Fracciones' }, { name: 'Decimales' }] },
  { id: 'u2', name: 'Unidad 2', topics: [{ name: 'Geometría' }] },
]
const estados = [
  { tema: 'Fracciones', estado: 'reforzar' as const, correctas: 0, total: 2 },
  { tema: 'Decimales', estado: 'sabido' as const, correctas: 3, total: 3 },
  { tema: 'Geometría', estado: 'sin_datos' as const, correctas: 0, total: 1 },
]

describe('BI2 · ProgresoPorUnidad', () => {
  it('agrupa por unidad con resumen, rótulos sin nota y cuántas faltan', () => {
    render(<ProgresoPorUnidad unidades={unidades} estados={estados} />)
    expect(screen.getByText('Unidad 1')).toBeTruthy()
    expect(screen.getByText('1 de 2 temas en Bien')).toBeTruthy()
    expect(screen.getByText('A reforzar')).toBeTruthy()
    expect(screen.getByText('Bien')).toBeTruthy()
    expect(screen.getByText('Sin datos')).toBeTruthy()
    expect(screen.getByText('Te falta 1 respuesta para saber cómo vas')).toBeTruthy()
    expect(screen.queryByText(/%/)).toBeNull()
    expect(screen.queryByText(/Qué cambió/)).toBeNull()
  })
  it('LS23: las unidades arrancan cerradas, con su resumen y un ícono que indica que se abren', () => {
    const { container } = render(<ProgresoPorUnidad unidades={unidades} estados={estados} />)
    const ds = container.querySelectorAll<HTMLDetailsElement>('details[data-unidad]')
    expect(ds).toHaveLength(2)
    ds.forEach((d) => {
      expect(d.open).toBe(false)
      expect(d.querySelector('summary svg')).toBeTruthy()
    })
    expect(ds[0].querySelector('summary')?.textContent).toContain('1 de 2 temas en Bien')
    expect(ds[1].querySelector('summary')?.textContent).toContain('1 tema sin datos')
  })
  it('muestra qué cambió, o que sigue igual', () => {
    render(<QueCambio cambios={[{ tema: 'Fracciones', de: 'flojo', a: 'regular', mejoro: true }]} />)
    expect(screen.getByText('Fracciones pasó de «A reforzar» a «Regular»')).toBeTruthy()
    cleanup()
    render(<QueCambio cambios={[]} />)
    expect(screen.getByText(/siguen igual/)).toBeTruthy()
    cleanup()
    render(<QueCambio cambios={[{ tema: 'Decimales', de: 'bien', a: 'regular', mejoro: false }, { tema: 'Geometría', de: 'sin_datos', a: 'flojo', mejoro: false }]} />)
    expect(screen.getByText('Decimales bajó de «Bien» a «Regular». Con otra práctica lo recuperás.')).toBeTruthy()
    expect(screen.getByText('Ya sabemos cómo vas en Geometría: A reforzar')).toBeTruthy()
  })
  it('la región de aviso está siempre montada, vacía sin cambios', () => {
    render(<QueCambio cambios={null} />)
    const r = screen.getByRole('status')
    expect(r.textContent).toBe('')
  })
})

describe('BI2 · «Practicar este tema»', () => {
  it('BI7d: la espera sale debajo del botón del tema apretado', () => {
    render(<TemasAReforzar temas={['Fracciones', 'Decimales']} puedePracticar ocupado onPracticar={() => {}} temaEnEspera="Decimales" />)
    const estado = screen.getByRole('status')
    // LS368: al empezar, el texto corto; el aviso de «hasta medio minuto» llega recién después de unos segundos (hooks/use-espera-larga.test.tsx).
    expect(estado.textContent).toContain('Armando tus preguntas…')
    expect(screen.getAllByRole('status')).toHaveLength(1)
  })
  it('cada tema a reforzar tiene su botón y practica ese tema', () => {
    const onPracticar = vi.fn()
    render(<TemasAReforzar temas={['Fracciones', 'Decimales']} puedePracticar ocupado={false} onPracticar={onPracticar} />)
    const botones = screen.getAllByRole('button', { name: /Practicar este tema/ })
    expect(botones).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Practicar este tema: Decimales' }))
    expect(onPracticar).toHaveBeenCalledWith('Decimales')
  })
  it('LS23: con más de 3 temas, los 3 primeros se ven y el resto va plegado', () => {
    const temas = ['A', 'B', 'C', 'D', 'E']
    const { container } = render(<TemasAReforzar temas={temas} puedePracticar ocupado={false} onPracticar={() => {}} />)
    const d = container.querySelector('details[data-otros-temas]') as HTMLDetailsElement
    expect(d.open).toBe(false)
    expect(d.querySelector('summary')?.textContent).toBe('Ver los otros 2 temas')
    expect(d.querySelectorAll('button')).toHaveLength(2)
    expect(container.querySelectorAll('ul')[0].querySelectorAll('button')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Practicar este tema: E' })).toBeTruthy()
  })
  it('LS23: el tema en espera dentro del resto abre el desplegable, y sigue abierto cuando la espera termina', () => {
    const temas = ['A', 'B', 'C', 'D', 'E']
    const { container, rerender } = render(<TemasAReforzar temas={temas} puedePracticar ocupado onPracticar={() => {}} temaEnEspera="E" />)
    const d = () => container.querySelector('details[data-otros-temas]') as HTMLDetailsElement
    expect(d().open).toBe(true)
    rerender(<TemasAReforzar temas={temas} puedePracticar ocupado={false} onPracticar={() => {}} temaEnEspera={null} />)
    expect(d().open).toBe(true)
  })
  it('LS23: con 3 temas o menos no hay desplegable', () => {
    const { container } = render(<TemasAReforzar temas={['A', 'B', 'C']} puedePracticar ocupado={false} onPracticar={() => {}} />)
    expect(container.querySelector('details')).toBeNull()
  })
  it('sin temas Flojo no dice «Sin datos»', () => {
    render(<TemasAReforzar temas={[]} puedePracticar ocupado={false} onPracticar={() => {}} />)
    expect(screen.getByText('Por ahora no tenés temas para reforzar.')).toBeTruthy()
    expect(screen.queryByText(/Todavía sin datos/)).toBeNull()
  })
  it('C407: sin cupo no hay botones ni se repite el motivo; los temas se siguen nombrando', () => {
    const { container } = render(<TemasAReforzar temas={['A', 'B', 'C', 'D']} puedePracticar={false} ocupado={false} onPracticar={() => {}} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(container.textContent).not.toContain('práctica')
    expect(Array.from(container.querySelectorAll('li'), (li) => li.textContent)).toEqual(['A', 'B', 'C', 'D'])
  })
  it('C407: un tema ya ofrecido arriba se nombra sin botón, también entre los plegados', () => {
    const { container } = render(<TemasAReforzar temas={['A', 'B', 'C', 'D', 'E']} yaOfrecidos={['A', 'D']} puedePracticar ocupado={false} onPracticar={() => {}} />)
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['B', 'C', 'E'].map((t) => P.practicarTemaDe(t)))
    expect(Array.from(container.querySelectorAll('li p'), (e) => e.textContent)).toEqual(['A', 'B', 'C', 'D', 'E'])
  })
  it('C407: con «Qué cambió» ofreciendo X, abajo X no tiene un segundo botón', () => {
    const cambios = [{ tema: 'Fracciones', de: 'sin_datos' as const, a: 'flojo' as const, mejoro: false }]
    render(
      <>
        <QueCambio cambios={cambios} onPracticar={() => {}} />
        <TemasAReforzar temas={['Fracciones', 'Decimales']} yaOfrecidos={ofrecidosPorElCambio(cambios)} puedePracticar ocupado={false} onPracticar={() => {}} />
      </>,
    )
    expect(screen.queryByRole('button', { name: P.practicarTemaDe('Fracciones') })).toBeNull()
    expect(screen.getByRole('button', { name: P.practicarTemaDe('Decimales') })).toBeTruthy()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })
  it('armando, se deshabilita', () => {
    render(<TemasAReforzar temas={['Fracciones']} puedePracticar ocupado onPracticar={() => {}} />)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('TemasAReforzar · contraste sobre el fondo de «flojo» (LS6)', () => {
  it('los textos que van dentro de la caja de «flojo» usan text-texto, no el suave (4,45:1 < 4,5:1)', () => {
    const { container, unmount } = render(<TemasAReforzar temas={[]} puedePracticar ocupado={false} onPracticar={() => {}} />)
    const vacio = container.querySelector('p')!
    expect(vacio.className).toContain('text-texto')
    expect(vacio.className).not.toContain('text-texto-suave')
    unmount()
    const sinCupo = render(<TemasAReforzar temas={['Fracciones']} puedePracticar={false} ocupado={false} onPracticar={() => {}} />)
    expect(sinCupo.container.querySelector('ul')!.className).not.toContain('text-texto-suave')
  })
})

describe('L25 · C435 · se lee qué botón es de qué tema', () => {
  it('cada tema es una fila con separador, en la lista y en los plegados', () => {
    const { container } = render(<TemasAReforzar temas={['A', 'B', 'C', 'D', 'E']} puedePracticar ocupado={false} onPracticar={() => {}} />)
    const listas = container.querySelectorAll('ul')
    expect(listas).toHaveLength(2)
    listas.forEach((ul) => {
      expect(ul.className).toContain('divide-y')
      expect(ul.className).toContain('divide-borde-fuerte')
      expect(ul.className).not.toContain('space-y')
    })
    container.querySelectorAll('li').forEach((li) => {
      for (const clase of ['flex', 'flex-col', 'py-2']) expect(li.classList.contains(clase)).toBe(true)
    })
  })
  it('un tema ya ofrecido arriba dice que se practica con ese botón, en text-texto', () => {
    const { container } = render(<TemasAReforzar temas={['A', 'B', 'C', 'D']} yaOfrecidos={['A', 'D']} puedePracticar ocupado={false} onPracticar={() => {}} />)
    const avisos = screen.getAllByText(P.yaArriba)
    expect(avisos.map((a) => a.closest('li')!.querySelector('p')!.textContent)).toEqual(['A', 'D'])
    avisos.forEach((a) => {
      expect(a.classList.contains('text-texto')).toBe(true)
      expect(a.className).not.toContain('text-texto-suave')
    })
    expect(container.querySelectorAll('button')).toHaveLength(2)
  })
  it('sin cupo no se dice', () => {
    render(<TemasAReforzar temas={['A', 'B']} yaOfrecidos={['A']} puedePracticar={false} ocupado={false} onPracticar={() => {}} />)
    expect(screen.queryByText(P.yaArriba)).toBeNull()
  })
})

describe('L25 · C436 · la primera devolución', () => {
  it('sin cambios y sin ningún tema con nivel: quedó anotado', () => {
    render(<QueCambio cambios={[]} sinNivelTodavia />)
    expect(screen.getByRole('status').textContent).toContain('Quedó anotado. Con otra práctica te decimos cómo vas en tus temas.')
    expect(screen.queryByText(P.sinCambios)).toBeNull()
  })
  it('sin cambios y con algún tema con nivel: siguen igual', () => {
    render(<QueCambio cambios={[]} />)
    expect(screen.getByText(P.sinCambios)).toBeTruthy()
    expect(screen.queryByText(P.sinNivelTodavia)).toBeNull()
  })
})
