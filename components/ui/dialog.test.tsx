// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'

class RO { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', RO)

afterEach(cleanup)

function Controlado({ propio }: { propio?: (e: Event) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <>
      <button onClick={() => setAbierto(true)}>Abrir</button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent onCloseAutoFocus={propio}>
          <DialogTitle>Título</DialogTitle>
          <DialogDescription>Detalle</DialogDescription>
          <button onClick={() => setAbierto(false)}>Cerrar acá</button>
        </DialogContent>
      </Dialog>
    </>
  )
}

describe('LS17 · el foco vuelve a quien abrió el diálogo', () => {
  it('controlado y sin DialogTrigger: Escape devuelve el foco al botón', async () => {
    render(<Controlado />)
    const abrir = screen.getByRole('button', { name: 'Abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    await screen.findByRole('dialog')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(abrir))
  })

  it('con un botón «Cerrar» del propio diálogo también vuelve', async () => {
    render(<Controlado />)
    const abrir = screen.getByRole('button', { name: 'Abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar acá' }))
    await waitFor(() => expect(document.activeElement).toBe(abrir))
  })

  it('un onCloseAutoFocus propio que hace preventDefault manda', async () => {
    const propio = vi.fn((e: Event) => e.preventDefault())
    render(<Controlado propio={propio} />)
    const abrir = screen.getByRole('button', { name: 'Abrir' })
    abrir.focus()
    fireEvent.click(abrir)
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar acá' }))
    await waitFor(() => expect(propio).toHaveBeenCalled())
    await vaciarPromesas()
    expect(document.activeElement).not.toBe(abrir)
  })
})
