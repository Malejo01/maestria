// @vitest-environment jsdom
import { useEffect, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FocoTrasQuitar } from './foco-tras-quitar'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { dejarPasar } from '@/tests/lib/turnos'

afterEach(cleanup)

const esperar = (ms = 0) => act(async () => { await dejarPasar(ms) })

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

describe('LS502 · la lista entera se reemplaza por un estado vacío', () => {
  function Pantalla() {
    const [hay, setHay] = useState(true)
    return (
      <main id="contenido">
        <FocoTrasQuitar />
        <div className="pagina">
          {hay ? (
            <div className="lista">
              <ul>
                <li>
                  Alumno
                  <button type="button" onClick={() => setHay(false)}>
                    Quitar al único
                  </button>
                </li>
              </ul>
            </div>
          ) : (
            <div className="vacio">
              <h2>Todavía no tenés alumnos</h2>
              <button type="button">Agregar alumno</button>
            </div>
          )}
          <div className="ayuda">
            <a href="#ayuda">¿Cómo funciona esto?</a>
          </div>
        </div>
      </main>
    )
  }

  it('al quitar la última fila el foco va al encabezado del estado vacío, no al link de otro bloque', async () => {
    render(<Pantalla />)
    await clic('Quitar al único')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Todavía no tenés alumnos' }))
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
})

describe('LS468c · menores del revisor de LS468b', () => {
  let sacarFila: () => void = () => {}
  const Remonta = ({ moverFoco = false }: { moverFoco?: boolean }) => {
    const [k, setK] = useState(0)
    const [titulo, setTitulo] = useState<HTMLHeadingElement | null>(null)
    useEffect(() => {
      if (moverFoco && k > 0) titulo?.focus()
    }, [k, moverFoco, titulo])
    return (
      <main id="contenido">
        <FocoTrasQuitar />
        <h2 ref={setTitulo} tabIndex={-1}>
          Pantalla
        </h2>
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

  it('remonte por key: si la pantalla mueve el foco, queda donde lo puso la pantalla', async () => {
    render(<Remonta moverFoco />)
    await clic('Pregunta')
    await esperar(150)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Pantalla' }))
  })

  it('remonte por key: si nadie lo movió, el foco va al reemplazo (el mismo lugar) y nunca al hermano ni a body', async () => {
    render(<Remonta />)
    await clic('Pregunta')
    await esperar(150)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Pregunta' }))
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Hermano' }))
  })

  it('«Aprobar» se cambia por «Deshacer» en el mismo lugar: el foco va a «Deshacer»', async () => {
    function Fila() {
      const [aprobada, setAprobada] = useState(false)
      return (
        <main id="contenido">
          <FocoTrasQuitar />
          <ul>
            <li>
              {aprobada ? (
                <button type="button" key="deshacer" data-deshacer="1" onClick={() => setAprobada(false)}>
                  Deshacer
                </button>
              ) : (
                <button type="button" key="aprobar" data-aprobar="1" onClick={() => setAprobada(true)}>
                  Aprobar
                </button>
              )}
            </li>
            <li>
              <button type="button">Otra</button>
            </li>
          </ul>
        </main>
      )
    }
    render(<Fila />)
    await clic('Aprobar')
    await esperar(150)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Deshacer' }))
  })

  it('una fila se va y entra otra del mismo tag con el mismo id: el foco va a la que tiene su id', async () => {
    document.body.innerHTML =
      '<main id="contenido"><ul><li id="a"><button id="ver-1">Uno</button></li><li id="b"><button>Dos</button></li></ul></main>'
    const desconectar = (await import('@/lib/foco-tras-quitar')).conectarFocoTrasQuitar(document)
    const ul = document.querySelector('ul') as HTMLElement
    const uno = document.getElementById('ver-1') as HTMLElement
    uno.focus()
    fireEvent.click(uno)
    await act(async () => {
      // El polling quita la fila 1 y la trae de nuevo al final, con otra fila entre medio.
      ul.removeChild(document.getElementById('a') as HTMLElement)
      const nueva = document.createElement('li')
      nueva.innerHTML = '<button id="ver-1">Uno de nuevo</button>'
      ul.appendChild(nueva)
    })
    await esperar(150)
    expect(document.activeElement).toBe(document.getElementById('ver-1'))
    expect(document.activeElement?.textContent).toBe('Uno de nuevo')
    desconectar()
  })

  it('sin un reemplazo claro (entra otro tag), el destino es el de siempre: el siguiente', async () => {
    render(<Lista />)
    await clic('Quitar 0')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 1' }))
  })

  it('un botón que se deshabilita durante el pedido y suelta el foco: cuando la fila se va, el foco va al hermano', async () => {
    function Pedido() {
      const [filas, setFilas] = useState([0, 1])
      const [pendiente, setPendiente] = useState(false)
      return (
        <main id="contenido">
          <FocoTrasQuitar />
          <ul>
            {filas.map((n) => (
              <li key={n}>
                <button
                  type="button"
                  disabled={pendiente && n === 0}
                  onClick={() => {
                    setPendiente(true)
                    sacarFila = () => setFilas((l) => l.filter((x) => x !== 0))
                  }}
                >
                  Quitar {n}
                </button>
              </li>
            ))}
          </ul>
        </main>
      )
    }
    render(<Pedido />)
    const b = screen.getByRole('button', { name: 'Quitar 0' })
    b.focus()
    await act(async () => {
      fireEvent.click(b)
    })
    // El navegador suelta el foco del botón apagado: focusout sin relatedTarget (jsdom no lo dispara solo).
    // jsdom no suelta el foco de un botón apagado: se simula lo que hacen Chrome y Firefox (el foco pasa a body, focusout sin relatedTarget).
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => document.body })
    await act(async () => {
      fireEvent.focusOut(b)
    })
    await esperar(30)
    delete (document as unknown as Record<string, unknown>).activeElement
    await act(async () => sacarFila())
    await esperar(300)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 1' }))
  })

  it('un ancestro con aria-busy tampoco hace olvidar el control', async () => {
    function Ocupada() {
      const [filas, setFilas] = useState([0, 1])
      return (
        <main id="contenido">
          <FocoTrasQuitar />
          <ul aria-busy="true">
            {filas.map((n) => (
              <li key={n}>
                <button type="button" onClick={() => {
                  sacarFila = () => setFilas((l) => l.filter((x) => x !== 0))
                }}>
                  Quitar {n}
                </button>
              </li>
            ))}
          </ul>
        </main>
      )
    }
    render(<Ocupada />)
    const b = screen.getByRole('button', { name: 'Quitar 0' })
    b.focus()
    await act(async () => {
      fireEvent.click(b)
    })
    await act(async () => {
      b.blur()
    })
    await esperar(30)
    await act(async () => sacarFila())
    await esperar(300)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quitar 1' }))
  })

  it('un combobox propio (SelectTrigger) sí se recuerda: si se va, el foco va al hermano', async () => {
    document.body.innerHTML =
      '<main id="contenido"><ul><li><button role="combobox" id="c0">Elegir</button></li><li><button id="h">Hermano</button></li></ul></main>'
    const { conectarFocoTrasQuitar } = await import('@/lib/foco-tras-quitar')
    const desconectar = conectarFocoTrasQuitar(document)
    const c = document.getElementById('c0') as HTMLElement
    c.focus()
    await act(async () => {
      c.closest('li')?.remove()
    })
    await esperar(150)
    expect(document.activeElement).toBe(document.getElementById('h'))
    desconectar()
  })

  describe('cada regla de LS468b por separado', () => {
    const base = () => {
      document.body.innerHTML =
        '<main id="contenido"><ul id="lista"><li><button id="v0">Ver 0</button></li><li><button id="v1">Ver 1</button></li></ul></main>'
      return import('@/lib/foco-tras-quitar').then((m) => m.conectarFocoTrasQuitar(document))
    }

    it('un role=option suelto, sin el wrapper de Radix, no se recuerda', async () => {
      document.body.innerHTML =
        '<main id="contenido"><ul><li role="option" tabindex="0" id="o0">Uno</li><li><button id="h">Hermano</button></li></ul></main>'
      const { conectarFocoTrasQuitar } = await import('@/lib/foco-tras-quitar')
      const desconectar = conectarFocoTrasQuitar(document)
      const o = document.getElementById('o0') as HTMLElement
      o.focus()
      await act(async () => o.remove())
      await esperar(150)
      expect(document.activeElement).toBe(document.body)
      desconectar()
    })

    it('un toque en vacío (solo mouseDown, sin blur) hace olvidar el control', async () => {
      const desconectar = await base()
      const v0 = document.getElementById('v0') as HTMLElement
      v0.focus()
      fireEvent.click(v0)
      fireEvent.mouseDown(document.getElementById('lista') as HTMLElement)
      await act(async () => v0.closest('li')?.remove())
      await esperar(150)
      expect(document.activeElement).toBe(document.body)
      desconectar()
    })

    it('un foco que se va solo (blur, sin mouseDown) hace olvidar el control', async () => {
      const desconectar = await base()
      const v0 = document.getElementById('v0') as HTMLElement
      v0.focus()
      fireEvent.click(v0)
      await act(async () => v0.blur())
      await esperar(30)
      await act(async () => v0.closest('li')?.remove())
      await esperar(150)
      expect(document.activeElement).toBe(document.body)
      desconectar()
    })
  })
})
