// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

// El diálogo real trae el asistente de materia: acá sólo importa cuándo se pide y si ya llegó.
const diálogo = vi.hoisted(() => {
  let abrir: () => void = () => {}
  const puerta = new Promise<void>((resolver) => {
    abrir = resolver
  })
  return { pedidos: 0, puerta, abrir }
})
vi.mock('@/components/docente/subir-programa', async () => {
  diálogo.pedidos += 1
  await diálogo.puerta
  return { SubirPrograma: () => null }
})
vi.mock('next/dynamic', () => ({ default: () => () => null }))

import { precargarSubirPrograma, propsDelBotonDeSubir, useSubirProgramaCargando } from './subir-programa-diferido'

describe('subir-programa-diferido · LS99 · se precarga y avisa mientras baja', () => {
  it('no pide el diálogo hasta que se acerca el puntero o se enfoca el botón', async () => {
    expect(diálogo.pedidos).toBe(0)
    const props = propsDelBotonDeSubir(false)
    expect(props.onPointerEnter).toBe(precargarSubirPrograma)
    expect(props.onFocus).toBe(precargarSubirPrograma)
    props.onPointerEnter()
    await waitFor(() => expect(diálogo.pedidos).toBe(1))
  })

  it('`aria-busy` sólo mientras baja', () => {
    expect(propsDelBotonDeSubir(true)['aria-busy']).toBe(true)
    expect(propsDelBotonDeSubir(false)['aria-busy']).toBeUndefined()
  })

  it('el gancho dice «cargando» desde que se pidió hasta que llegó el diálogo, y no antes de pedirlo', async () => {
    const { result, rerender } = renderHook(({ activo }) => useSubirProgramaCargando(activo), { initialProps: { activo: false } })
    expect(result.current).toBe(false)
    rerender({ activo: true })
    expect(result.current).toBe(true)
    await act(async () => {
      diálogo.abrir()
    })
    await waitFor(() => expect(result.current).toBe(false))
  })
})
