// @vitest-environment jsdom
import { useEffect, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FocoTrasQuitar } from './foco-tras-quitar'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

afterEach(cleanup)

const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })

function Lista({ inicial = 3, confirmar = false }: { inicial?: number; confirmar?: boolean }) {
  const [items, setItems] = useState(Array.from({ length: inicial }, (_, i) => i))
  const [aQuitar, setAQuitar] = useState<number | null>(null)
  const quitar = (n: number) => setItems((l) => l.filter((x) => x !== n))
  return (
    <main id="contenido">
      <FocoTrasQuitar />
      <section aria-labelledby="titulo">
        <h2 id="titulo">Alumnos</h2>
        <ul>
          {items.map((n) => (
            <li key={n}>
              Alumno {n}
              <button type="button" onClick={() => (confirmar ? setAQuitar(n) : quitar(n))}>
                Quitar {n}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Dialog open={aQuitar !== null} onOpenChange={(a) => !a && setAQuitar(null)}>
        <DialogContent>
          <DialogTitle>¿Quitar?</DialogTitle>
          <button
            type="button"
            onClick={() => {
              // Como las pantallas reales: la fila se va (cuando termina el pedido) y el diálogo se cierra.
              if (aQuitar !== null) quitar(aQuitar)
              setAQuitar(null)
            }}
          >
            Sí, quitar
          </button>
        </DialogContent>
      </Dialog>
    </main>
  )
}

const clic = async (nombre: string) => {
  const b = screen.getByRole('button', { name: nombre })
  b.focus()
  await act(async () => {
    fireEvent.click(b)
  })
  await esperar(80)
}

describe('LS468 · el foco después de quitar el control tocado', () => {
  it('quitar uno del medio: el foco va al siguiente', async () => {
    render(<Lista />)
    await clic('Quitar 1')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 2' }))
  })

  it('quitar el último: va al anterior', async () => {
    render(<Lista />)
    await clic('Quitar 2')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 1' }))
  })

  it('quitar el único: va al encabezado de la lista', async () => {
    render(<Lista inicial={1} />)
    await clic('Quitar 0')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Alumnos' }))
  })

  it('con un diálogo de confirmación en el medio, el foco también termina en el siguiente (no en body)', async () => {
    render(<Lista confirmar />)
    await clic('Quitar 0')
    await clic('Sí, quitar')
    await esperar(150)
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 1' }))
  })

  it('si la persona ya pasó el foco a otro control, no se lo pisa', async () => {
    render(
      <>
        <button type="button">Otro</button>
        <Lista />
      </>,
    )
    const quitar = screen.getByRole('button', { name: 'Quitar 0' })
    quitar.focus()
    await act(async () => {
      fireEvent.click(quitar)
      screen.getByRole('button', { name: 'Otro' }).focus()
    })
    await esperar(80)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Otro' }))
  })

  it('si el foco ya estaba en otro control cuando se fue el botón tocado, no lo mueve', async () => {
    render(<Lista />)
    screen.getByRole('button', { name: 'Quitar 2' }).focus()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Quitar 0' }))
    })
    await esperar(80)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 2' }))
  })
})

describe('LS468b · solo actúa si el control quitado tenía el foco', () => {
  let sacar: () => void = () => {}
  function Filas() {
    const [items, setItems] = useState([0, 1, 2])
    useEffect(() => {
      sacar = () => setItems((l) => l.slice(1))
    }, [])
    return (
      <main id="contenido">
        <FocoTrasQuitar />
        <button type="button" onClick={() => setItems((l) => l.slice(1))}>
          Sacar primera
        </button>
        <ul>
          {items.map((n) => (
            <li key={n}>
              <button type="button">Ver {n}</button>
            </li>
          ))}
        </ul>
      </main>
    )
  }

  it('«Ver» tocado, clic en un lugar vacío y la fila se va por otro lado: el foco no se mueve', async () => {
    render(<Filas />)
    const ver = screen.getByRole('button', { name: 'Ver 0' })
    ver.focus()
    fireEvent.click(ver)
    fireEvent.mouseDown(document.querySelector('ul') as HTMLElement)
    ;(document.activeElement as HTMLElement).blur()
    await act(async () => sacar())
    await esperar(120)
    expect(document.activeElement).toBe(document.body)
  })

  it('un ítem de un popup (Radix, role option) no se recuerda: al irse no mueve el foco', async () => {
    document.body.innerHTML = '<main id="contenido"><div data-radix-popper-content-wrapper><div role="listbox"><div role="option" tabindex="0" id="op">Uno</div></div></div></main>'
    render(<FocoTrasQuitar />)
    const op = document.getElementById('op') as HTMLElement
    op.focus()
    op.parentElement!.parentElement!.remove()
    await esperar(120)
    expect(document.activeElement).toBe(document.body)
  })

  it('remonte por key: no mueve el foco a un hermano', async () => {
    function Remonta() {
      const [k, setK] = useState(0)
      return (
        <main id="contenido">
          <FocoTrasQuitar />
          <ul>
            <li key={k}>
              <button type="button" onClick={() => setK((x) => x + 1)}>
                Pregunta
              </button>
            </li>
            <li>
              <button type="button">Hermano</button>
            </li>
          </ul>
        </main>
      )
    }
    render(<Remonta />)
    await clic('Pregunta')
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Hermano' }))
  })
})
