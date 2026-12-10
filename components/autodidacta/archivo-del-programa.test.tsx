// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

describe('ArchivoDelPrograma (LS34) · el botón en castellano', () => {
  it('el botón dice «Elegir el programa», abre el selector y el input queda oculto', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} />)
    const entrada = container.querySelector('input')!
    expect(entrada.className).toContain('sr-only')
    expect(screen.getByLabelText(AUTODIDACTA.elegirPrograma)).toBe(entrada)
    const alAbrir = vi.fn((e: Event) => e.preventDefault())
    entrada.addEventListener('click', alAbrir)
    fireEvent.click(screen.getByText(AUTODIDACTA.elegirPrograma))
    expect(alAbrir).toHaveBeenCalled()
  })

  it('sin archivo dice «Todavía no elegiste ningún archivo»; con uno, su nombre', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} />)
    expect(screen.getByText('Todavía no elegiste ningún archivo')).toBeTruthy()
    elegir(container.querySelector('input')!, new File(['x'], 'programa-historia.pdf', { type: 'application/pdf' }))
    expect(screen.getByText('programa-historia.pdf')).toBeTruthy()
    expect(screen.queryByText('Todavía no elegiste ningún archivo')).toBeNull()
  })

  it('un archivo que pasa el tope no queda como elegido', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} />)
    const grande = new File(['x'], 'enorme.pdf', { type: 'application/pdf' })
    Object.defineProperty(grande, 'size', { value: PESO_MAXIMO_BYTES + 1 })
    elegir(container.querySelector('input')!, grande)
    expect(screen.queryByText('enorme.pdf')).toBeNull()
    expect(screen.getByText('Todavía no elegiste ningún archivo')).toBeTruthy()
  })

  it('tiene hover y se apaga mientras se lee o se crea la materia', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} deshabilitado describedBy="titulo" />)
    const entrada = container.querySelector('input')!
    expect(entrada.disabled).toBe(true)
    expect(entrada.getAttribute('aria-describedby')).toContain('titulo')
    const etiqueta = screen.getByText(AUTODIDACTA.elegirPrograma)
    expect(etiqueta.className).toContain('hover:border-texto')
    expect(etiqueta.className).toContain('peer-disabled:opacity-50')
    expect(etiqueta.className).toContain('peer-focus-visible:ring-2')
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

describe('ArchivoDelPrograma (LS34b) · el nombre se anuncia', () => {
  it('el nombre del archivo está en una región aria-live="polite" que describe al input', () => {
    const { container } = render(<ArchivoDelPrograma onElegido={() => {}} onAviso={() => {}} />)
    const entrada = container.querySelector('input')!
    const region = screen.getByText(AUTODIDACTA.sinArchivo)
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(entrada.getAttribute('aria-describedby')).toContain(region.id)
    elegir(entrada, new File(['x'], 'programa-historia.pdf', { type: 'application/pdf' }))
    // La misma región cambia de texto: es lo que el lector de pantalla anuncia.
    expect(screen.getByText('programa-historia.pdf')).toBe(region)
  })
})
