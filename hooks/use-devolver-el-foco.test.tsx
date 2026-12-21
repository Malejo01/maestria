// @vitest-environment jsdom
import { StrictMode, useEffect, useRef, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useDevolverElFoco } from './use-devolver-el-foco'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function Capa({ activa, alAbrir }: { activa: boolean; alAbrir?: boolean }) {
  const boton = useRef<HTMLButtonElement>(null)
  useDevolverElFoco(activa)
  // Como las capas reales: el foco entra en un efecto, después de que el hook recordó quién lo tenía.
  useEffect(() => {
    if (activa && alAbrir) boton.current?.focus()
  }, [activa, alAbrir])
  return activa ? <button ref={boton} data-testid="adentro">adentro</button> : null
}

function Pantalla() {
  const [abierta, setAbierta] = useState(false)
  return (
    <>
      <button onClick={() => setAbierta(true)}>abrir</button>
      <button onClick={() => setAbierta(false)}>cerrar</button>
      <Capa activa={abierta} alAbrir />
    </>
  )
}

describe('useDevolverElFoco · LS400', () => {
  it('al cerrar la capa, el foco vuelve al botón que la abrió', () => {
    render(<Pantalla />)
    const abrir = screen.getByRole('button', { name: 'abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    expect(document.activeElement).toBe(screen.getByTestId('adentro'))
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    expect(document.activeElement).toBe(abrir)
  })

  it('no le roba el foco a un control que ya lo tiene al cerrar', () => {
    function P() {
      const [abierta, setAbierta] = useState(true)
      return (
        <>
          <button>origen</button>
          <button onClick={() => setAbierta(false)}>otro</button>
          <Capa activa={abierta} />
        </>
      )
    }
    render(<P />)
    const otro = screen.getByRole('button', { name: 'otro' })
    otro.focus()
    fireEvent.click(otro)
    expect(document.activeElement).toBe(otro)
  })

  it('si el botón que abrió ya no existe, no falla', () => {
    function P() {
      const [fase, setFase] = useState<'cerrada' | 'abierta' | 'fin'>('cerrada')
      return (
        <>
          {fase === 'cerrada' && <button onClick={() => setFase('abierta')}>abrir</button>}
          {fase === 'abierta' && <button onClick={() => setFase('fin')}>terminar</button>}
          <Capa activa={fase === 'abierta'} />
        </>
      )
    }
    render(<P />)
    const abrir = screen.getByRole('button', { name: 'abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(document.activeElement).toBe(document.body)
  })

  it('al desmontarse la capa abierta también devuelve el foco', () => {
    function P({ montada }: { montada: boolean }) {
      return (
        <>
          <button>origen</button>
          {montada && <Capa activa />}
        </>
      )
    }
    const { rerender } = render(<P montada={false} />)
    const origen = screen.getByRole('button', { name: 'origen' })
    origen.focus()
    rerender(<P montada />)
    ;(screen.getByTestId('adentro') as HTMLButtonElement).focus()
    rerender(<P montada={false} />)
    expect(document.activeElement).toBe(origen)
  })
})

describe('useDevolverElFoco · CP6', () => {
  it('si el botón que abrió se reemplazó por otro nodo con el mismo data-foco-id, el foco va al reemplazo', () => {
    function P() {
      const [fase, setFase] = useState<'cerrada' | 'abierta' | 'fin'>('cerrada')
      return (
        <>
          {fase !== 'fin' && <button key="a" data-foco-id="tarea-7" onClick={() => setFase('abierta')}>abrir</button>}
          {fase === 'abierta' && <button onClick={() => setFase('fin')}>terminar</button>}
          {fase === 'fin' && <button key="b" data-foco-id="tarea-7">abrir</button>}
          <Capa activa={fase === 'abierta'} />
        </>
      )
    }
    render(<P />)
    const abrir = screen.getByRole('button', { name: 'abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(abrir.isConnected).toBe(false)
    const nuevo = screen.getByRole('button', { name: 'abrir' })
    expect(nuevo).not.toBe(abrir)
    expect(document.activeElement).toBe(nuevo)
  })

  it('si el botón perdió el foco antes de abrirse la capa (se deshabilitó), igual se lo devuelve al cerrar', () => {
    function P() {
      const [fase, setFase] = useState<'cerrada' | 'espera' | 'abierta'>('cerrada')
      return (
        <>
          <button onClick={() => setFase('espera')}>abrir</button>
          <button onClick={() => setFase('abierta')}>cargo</button>
          <button onClick={() => setFase('cerrada')}>cerrar</button>
          <Capa activa={fase === 'abierta'} />
        </>
      )
    }
    render(<P />)
    const abrir = screen.getByRole('button', { name: 'abrir' }) as HTMLButtonElement
    abrir.focus()
    fireEvent.click(abrir)
    // Como el navegador cuando el botón se deshabilita al empezar: el foco queda en <body> (jsdom no lo hace solo).
    abrir.blur()
    expect(document.activeElement).toBe(document.body)
    fireEvent.click(screen.getByRole('button', { name: 'cargo' }))
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    expect(document.activeElement).toBe(abrir)
  })

  it('un control enfocado hace mucho no recibe el foco cuando se abre sola una capa (el recorrido)', () => {
    function P() {
      const [abierta, setAbierta] = useState(false)
      return (
        <>
          <button>viejo</button>
          <button onClick={() => setAbierta(true)}>auto</button>
          <button onClick={() => setAbierta(false)}>cerrar</button>
          <Capa activa={abierta} />
        </>
      )
    }
    render(<P />)
    const viejo = screen.getByRole('button', { name: 'viejo' })
    viejo.focus()
    viejo.blur()
    expect(document.activeElement).toBe(document.body)
    // Pasa mucho tiempo y la capa se abre sola, sin gesto.
    const ahora = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(ahora + 60_000)
    fireEvent.click(screen.getByRole('button', { name: 'auto' }))
    fireEvent.click(screen.getByRole('button', { name: 'cerrar' }))
    expect(document.activeElement).not.toBe(viejo)
    expect(document.activeElement).toBe(document.body)
  })

  it('con varios nodos con el mismo data-foco-id prefiere el visible y escapa el id', () => {
    function P() {
      const [fase, setFase] = useState<'cerrada' | 'abierta' | 'fin'>('cerrada')
      return (
        <>
          {fase !== 'fin' && <button data-foco-id={'t"7'} onClick={() => setFase('abierta')}>abrir</button>}
          {fase === 'abierta' && <button onClick={() => setFase('fin')}>terminar</button>}
          {fase === 'fin' && (
            <>
              <button data-testid="oculto" hidden data-foco-id={'t"7'}>oculto</button>
              <button data-testid="visible" data-foco-id={'t"7'}>visible</button>
            </>
          )}
          <Capa activa={fase === 'abierta'} />
        </>
      )
    }
    render(<P />)
    const abrir = screen.getByRole('button', { name: 'abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.click(screen.getByRole('button', { name: 'terminar' }))
    expect(document.activeElement).toBe(screen.getByTestId('visible'))
  })
})

describe('useDevolverElFoco · CP6b', () => {
  // La capa se monta tarde (chunk dinámico): el botón ya perdió el foco y el control se enfocó justo antes.
  function PantallaTardia({ modo }: { modo: 'cerrada' | 'abierta' }) {
    return (
      <>
        <button data-testid="empezar">empezar</button>
        {modo === 'abierta' && <Capa activa alAbrir />}
      </>
    )
  }

  it('la capa que monta con el foco ya en body recuerda el control enfocado justo antes', () => {
    const { rerender } = render(<PantallaTardia modo="cerrada" />)
    const empezar = screen.getByTestId('empezar') as HTMLButtonElement
    empezar.focus()
    empezar.blur()
    expect(document.activeElement).toBe(document.body)
    rerender(<PantallaTardia modo="abierta" />)
    expect(document.activeElement).toBe(screen.getByTestId('adentro'))
    rerender(<PantallaTardia modo="cerrada" />)
    expect(document.activeElement).toBe(empezar)
  })

  it('con StrictMode el foco vuelve igual al control de origen', () => {
    const { rerender } = render(
      <StrictMode>
        <PantallaTardia modo="cerrada" />
      </StrictMode>,
    )
    const empezar = screen.getByTestId('empezar') as HTMLButtonElement
    empezar.focus()
    empezar.blur()
    rerender(
      <StrictMode>
        <PantallaTardia modo="abierta" />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(screen.getByTestId('adentro'))
    rerender(
      <StrictMode>
        <PantallaTardia modo="cerrada" />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(empezar)
  })

  it('StrictMode: la capa que toma el foco en un useEffect posterior igual devuelve el foco al cerrar de verdad', () => {
    const { rerender } = render(
      <StrictMode>
        <PantallaTardia modo="cerrada" />
      </StrictMode>,
    )
    const empezar = screen.getByTestId('empezar') as HTMLButtonElement
    empezar.focus()
    empezar.blur()
    expect(document.activeElement).toBe(document.body)
    rerender(
      <StrictMode>
        <PantallaTardia modo="abierta" />
      </StrictMode>,
    )
    // El cleanup simulado no se llevó lo recordado: al cerrar de verdad todavía hay a quién devolverle el foco.
    rerender(
      <StrictMode>
        <PantallaTardia modo="cerrada" />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(empezar)
  })

  it('un pointerdown posterior sobre A gana a un foco viejo en B (Safari/Firefox de Mac no enfocan al hacer clic)', () => {
    const { rerender } = render(
      <>
        <button data-testid="a">a</button>
        <button data-testid="b">b</button>
        <PantallaTardia modo="cerrada" />
      </>,
    )
    const a = screen.getByTestId('a')
    const b = screen.getByTestId('b')
    const t0 = performance.now()
    const spy = vi.spyOn(performance, 'now').mockReturnValue(t0)
    b.focus()
    b.blur()
    spy.mockReturnValue(t0 + 3_000)
    fireEvent.pointerDown(a)
    spy.mockReturnValue(t0 + 4_000)
    const abrir = (modo: 'cerrada' | 'abierta') => (
      <>
        <button data-testid="a">a</button>
        <button data-testid="b">b</button>
        <PantallaTardia modo={modo} />
      </>
    )
    rerender(abrir('abierta'))
    rerender(abrir('cerrada'))
    expect(document.activeElement).toBe(a)
  })

  it('un control tocado o enfocado hace 11 s no se usa', () => {
    const { rerender } = render(<PantallaTardia modo="cerrada" />)
    const empezar = screen.getByTestId('empezar') as HTMLButtonElement
    const t0 = performance.now()
    const spy = vi.spyOn(performance, 'now').mockReturnValue(t0)
    fireEvent.pointerDown(empezar)
    spy.mockReturnValue(t0 + 11_000)
    rerender(<PantallaTardia modo="abierta" />)
    rerender(<PantallaTardia modo="cerrada" />)
    expect(document.activeElement).toBe(document.body)
  })

  it('un foco de hace 5 s todavía vale', () => {
    const { rerender } = render(<PantallaTardia modo="cerrada" />)
    const empezar = screen.getByTestId('empezar') as HTMLButtonElement
    empezar.focus()
    empezar.blur()
    const ahora = performance.now()
    vi.spyOn(performance, 'now').mockReturnValue(ahora + 5_000)
    rerender(<PantallaTardia modo="abierta" />)
    rerender(<PantallaTardia modo="cerrada" />)
    expect(document.activeElement).toBe(empezar)
  })
})
