// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ArchivoDelPrograma } from './archivo-del-programa'
import { ACEPTA_PROGRAMA, PESO_MAXIMO_BYTES, avisoDePesoDelPrograma } from '@/lib/lectura-programa'
import { AUTODIDACTA, LECTURA_DE_PROGRAMA } from '@/lib/textos'

afterEach(cleanup)

function elegir(input: HTMLInputElement, archivo: File) {
  Object.defineProperty(input, 'files', { value: [archivo], configurable: true })
  fireEvent.change(input)
}

describe('ArchivoDelPrograma (BK1)', () => {
  it('ofrece PDF, Word y fotos', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} />)
    const accept = container.querySelector('input')!.getAttribute('accept')!
    for (const x of ['.pdf', '.docx', '.doc', '.jpg', '.png', '.webp', 'image/jpeg']) expect(accept).toContain(x)
  })

  it('un archivo dentro del tope se entrega', () => {
    const onElegido = vi.fn()
    const onAviso = vi.fn()
    const { container } = render(<ArchivoDelPrograma onElegido={onElegido} onAviso={onAviso} />)
    const foto = new File(['x'], 'programa.jpg', { type: 'image/jpeg' })
    elegir(container.querySelector('input')!, foto)
    expect(onElegido).toHaveBeenCalledWith(foto)
    expect(onAviso).not.toHaveBeenCalled()
  })

  it('uno de más de 5 MB no se sube y avisa con el peso de verdad', () => {
    const onElegido = vi.fn()
    const onAviso = vi.fn()
    const { container } = render(<ArchivoDelPrograma onElegido={onElegido} onAviso={onAviso} />)
    const grande = new File(['x'], 'programa.pdf', { type: 'application/pdf' })
    Object.defineProperty(grande, 'size', { value: PESO_MAXIMO_BYTES + 1 })
    elegir(container.querySelector('input')!, grande)
    expect(onElegido).not.toHaveBeenCalled()
    expect(onAviso).toHaveBeenCalledTimes(1)
    expect(onAviso.mock.calls[0][0]).toContain('5 MB')
  })
})

describe('BK1 · lo que ofrece la subida', () => {
  it('el tope de 5 MB: justo en el tope entra, un byte más avisa', () => {
    expect(avisoDePesoDelPrograma(PESO_MAXIMO_BYTES)).toBeNull()
    expect(avisoDePesoDelPrograma(PESO_MAXIMO_BYTES + 1)).toContain('5 MB')
  })
  it('los textos dicen una imagen y ACEPTA_PROGRAMA la admite', () => {
    expect(AUTODIDACTA.programa).toContain('JPG, PNG o WEBP')
    expect(LECTURA_DE_PROGRAMA.etiquetaSuperior).toContain('JPG, PNG o WEBP')
    expect(LECTURA_DE_PROGRAMA.botonSuperior).toContain('imagen')
    expect(ACEPTA_PROGRAMA).toContain('image/webp')
  })
})
