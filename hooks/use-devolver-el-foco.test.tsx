// @vitest-environment jsdom
import { useEffect, useRef, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useDevolverElFoco } from './use-devolver-el-foco'

afterEach(cleanup)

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
