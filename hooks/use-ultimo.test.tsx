// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { useEffect } from 'react'
import { useUltimo } from './use-ultimo'

afterEach(cleanup)

describe('useUltimo', () => {
  it('un efecto declarado después lee el valor del render actual', () => {
    const leidos: number[] = []
    const { rerender } = renderHook(
      ({ n, clave }: { n: number; clave: string }) => {
        const ultimo = useUltimo(n)
        useEffect(() => {
          leidos.push(ultimo.current)
        }, [clave, ultimo])
      },
      { initialProps: { n: 1, clave: 'a' } },
    )
    rerender({ n: 2, clave: 'a' }) // cambia el valor, no la clave: el efecto no corre
    expect(leidos).toEqual([1])
    rerender({ n: 3, clave: 'b' }) // cambia la clave: corre y ve el valor más nuevo
    expect(leidos).toEqual([1, 3])
  })
})
