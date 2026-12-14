// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { Anuncio } from '@/components/sistema/anuncio'
import { useAnuncioDeCambio } from './use-anuncio-de-cambio'

/** Una pantalla que se refresca sola cada 10 s con lo que `servidor.datos` diga; cuenta cuántas veces cambió el texto de la región. */
const servidor: { datos: number | null } = { datos: null }

function Pantalla({ inicial }: { inicial?: boolean }) {
  const [valor, setValor] = useState<number | null>(null)
  useEffect(() => {
    const id = setInterval(() => setValor(servidor.datos), 10_000)
    return () => clearInterval(id)
  }, [])
  const texto = useAnuncioDeCambio(valor, {
    ...(inicial ? { inicial: (n: number) => `Hay ${n}` } : {}),
    cambio: (antes, ahora) => (ahora > antes ? `Llegó uno: ${ahora}` : null),
  })
  return <Anuncio texto={texto} />
}

beforeEach(() => {
  vi.useFakeTimers()
  servidor.datos = null
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** Registra cada vez que cambia el texto de la región (lo que un lector de pantalla anunciaría). */
function espiar(region: HTMLElement) {
  const cambios: string[] = []
  new MutationObserver(() => cambios.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true })
  return cambios
}
const refrescar = async () => act(async () => { await vi.advanceTimersByTimeAsync(10_000) })

describe('useAnuncioDeCambio', () => {
  it('dos refrescos con los mismos datos no anuncian nada nuevo; un cambio real lo anuncia una vez', async () => {
    servidor.datos = 2
    const { container } = render(<Pantalla />)
    const region = container.querySelector('[role="status"]') as HTMLElement
    const cambios = espiar(region)
    await refrescar() // primer dato: la pantalla ya se leyó al entrar
    await refrescar() // mismos datos
    await refrescar() // mismos datos
    expect(region.textContent).toBe('')
    expect(cambios).toEqual([])
    servidor.datos = 3
    await refrescar()
    await refrescar() // sigue en 3: no se repite
    await refrescar()
    expect(region.textContent).toBe('Llegó uno: 3')
    await act(async () => { await Promise.resolve() })
    expect(cambios.filter((c) => c === 'Llegó uno: 3')).toHaveLength(1)
  })

  it('con `inicial`, lo primero que llega se dice una vez y los refrescos iguales no lo repiten', async () => {
    servidor.datos = 2
    const { container } = render(<Pantalla inicial />)
    const region = container.querySelector('[role="status"]') as HTMLElement
    const cambios = espiar(region)
    await refrescar()
    await refrescar()
    await refrescar()
    expect(region.textContent).toBe('Hay 2')
    expect(cambios).toHaveLength(1)
  })

  it('un cambio que no vale la pena anunciar (cambio devuelve null) deja el texto como estaba', async () => {
    servidor.datos = 3
    const { container } = render(<Pantalla inicial />)
    const region = container.querySelector('[role="status"]') as HTMLElement
    await refrescar()
    servidor.datos = 1 // baja: cambio() devuelve null
    await refrescar()
    expect(region.textContent).toBe('Hay 3')
  })

  it('antes de que llegue el primer dato la región está vacía', () => {
    const { container } = render(<Pantalla inicial />)
    expect((container.querySelector('[role="status"]') as HTMLElement).textContent).toBe('')
  })
})
