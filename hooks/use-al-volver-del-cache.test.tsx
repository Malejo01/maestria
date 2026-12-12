// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useAlVolverDelCache } from './use-al-volver-del-cache'

afterEach(cleanup)

function Probe({ alVolver }: { alVolver: () => void }) {
  useAlVolverDelCache(alVolver)
  return null
}
const mostrar = (persisted: boolean) => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }))

describe('useAlVolverDelCache · LS377', () => {
  it('avisa cuando la página vuelve del caché del navegador', () => {
    const alVolver = vi.fn()
    render(<Probe alVolver={alVolver} />)
    mostrar(true)
    expect(alVolver).toHaveBeenCalledTimes(1)
  })

  it('no avisa en una carga normal (persisted false)', () => {
    const alVolver = vi.fn()
    render(<Probe alVolver={alVolver} />)
    mostrar(false)
    expect(alVolver).not.toHaveBeenCalled()
  })

  it('al desmontar deja de escuchar', () => {
    const alVolver = vi.fn()
    const { unmount } = render(<Probe alVolver={alVolver} />)
    unmount()
    mostrar(true)
    expect(alVolver).not.toHaveBeenCalled()
  })
})
