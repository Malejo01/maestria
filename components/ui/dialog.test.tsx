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

describe('EQC15.3 · la X sigue a la vista al deslizar', () => {
  const abrir = (props: { showCloseButton?: boolean; onScroll?: () => void } = {}) => {
    render(
      <Dialog open>
        <DialogContent {...props}>
          <DialogTitle>Título</DialogTitle>
          <DialogDescription>Detalle</DialogDescription>
          <button>Acción</button>
        </DialogContent>
      </Dialog>,
    )
    return screen.getByRole('dialog')
  }
  const deslizar = (dialogo: HTMLElement, px: number) => {
    dialogo.scrollTop = px
    fireEvent.scroll(dialogo)
  }

  it('acompaña el deslizamiento con fondo propio, y vuelve arriba', () => {
    const dialogo = abrir()
    const x = screen.getByRole('button', { name: 'Cerrar' })
    deslizar(dialogo, 300)
    expect(x.style.transform).toBe('translateY(300px)')
    expect(x.hasAttribute('data-desplazada')).toBe(true)
    deslizar(dialogo, 0)
    expect(x.style.transform).toBe('')
    expect(x.hasAttribute('data-desplazada')).toBe(false)
  })

  it('sigue última en el orden de foco y no suma nada al contenido', () => {
    const dialogo = abrir()
    expect(dialogo.lastElementChild).toBe(screen.getByRole('button', { name: 'Cerrar' }))
    expect(dialogo.children).toHaveLength(4)
  })

  it('respeta el onScroll de quien lo usa y showCloseButton={false}', () => {
    const onScroll = vi.fn()
    const dialogo = abrir({ showCloseButton: false, onScroll })
    deslizar(dialogo, 100)
    expect(onScroll).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull()
  })
})
