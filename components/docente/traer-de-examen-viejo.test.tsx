// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TraerDeExamenViejo } from './traer-de-examen-viejo'
import { EXAMEN_VIEJO as T } from '@/lib/textos'

const candidata = {
  numero: 1,
  tema: 'Sumas',
  revisar: ['sin_clave'],
  pregunta: { type: 'multiple_choice', question: '¿2+2?', explanation: '', options: ['3', '4'], correctAnswer: 0, topic: 'Sumas', topicName: 'Sumas' },
}
const llamadas: { url: string; init?: RequestInit }[] = []

beforeEach(() => {
  llamadas.length = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url === '/api/teacher/programs') return json({ programs: [{ id: 7, subjectName: 'Matemática' }] })
      if (url.endsWith('/leer')) return json({ candidatas: [candidata], salteadas: [{ numero: 2, motivo: 'Es de un tipo que no se puede traer' }], temas: ['Sumas'] })
      return json({ resultados: [{ estado: 'guardada', yaEstaba: false, verificacion: 'mal', revisar: true }] })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TraerDeExamenViejo (BB1): subir → editar → aceptar → al banco', () => {
  it('el recorrido entero con la IA simulada', async () => {
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    const entrada = container.querySelector('input[type=file]') as HTMLInputElement
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'examen.png', { type: 'image/png' })] } })
    fireEvent.click(await screen.findByRole('button', { name: T.leer }))

    // La revisión: avisa que falta la clave y deja editar.
    await screen.findByText(T.revisar.sin_clave)
    expect(screen.getByText(/Es de un tipo que no se puede traer/)).toBeTruthy()
    fireEvent.change(screen.getByDisplayValue('¿2+2?'), { target: { value: '¿Cuánto es 2+2?' } })
    fireEvent.change(screen.getByLabelText(T.campos.correcta), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: T.aceptar(1) }))

    await screen.findByText(T.resultado.paraRevisar(1))
    const aceptar = llamadas.find((l) => l.url.endsWith('/aceptar'))!
    const cuerpo = JSON.parse(String(aceptar.init!.body))
    expect(cuerpo.materiaId).toBe(7)
    expect(cuerpo.preguntas[0]).toMatchObject({ question: '¿Cuánto es 2+2?', correctAnswer: 1, options: ['3', '4'], topicName: 'Sumas' })
    await waitFor(() => expect(screen.getByRole('link', { name: T.resultado.verBanco }).getAttribute('href')).toBe('/teacher/banco'))
  })
  it('BB5 · archivo que no sirve: aviso pegado al campo y el botón apagado; sin materia, la nota', async () => {
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    const entrada = container.querySelector('input[type=file]') as HTMLInputElement
    expect(entrada.getAttribute('accept')).toBe('.pdf,.doc,.docx,image/jpeg,image/png')
    expect((screen.getByRole('button', { name: T.leer }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'planilla.xlsx')] } })
    expect((await screen.findByRole('alert')).textContent).toBe(T.errores.archivo)
    expect(screen.getByText('planilla.xlsx')).toBeTruthy()
    expect((screen.getByRole('button', { name: T.leer }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(entrada, { target: { files: [new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'grande.pdf')] } })
    expect((await screen.findByRole('alert')).textContent).toBe(T.errores.pesa)
    fireEvent.change(entrada, { target: { files: [new File(['x'], 'examen.pdf')] } })
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('BB5 · con la materia sin elegir, la nota está junto al botón apagado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ programs: [{ id: 7, subjectName: 'A' }, { id: 8, subjectName: 'B' }] }), { status: 200 })))
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'B' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'e.pdf')] } })
    expect(screen.getByText(T.elegirLaMateria)).toBeTruthy()
    expect((screen.getByRole('button', { name: T.leer }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByRole('combobox', { name: T.materia }), { target: { value: '8' } })
    expect(screen.queryByText(T.elegirLaMateria)).toBeNull()
    expect((screen.getByRole('button', { name: T.leer }) as HTMLButtonElement).disabled).toBe(false)
  })
  it('lo que se destilda no se manda', async () => {
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'e.png', { type: 'image/png' })] } })
    fireEvent.click(await screen.findByRole('button', { name: T.leer }))
    fireEvent.click(await screen.findByLabelText(T.incluir))
    expect((screen.getByRole('button', { name: T.aceptar(0) }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('BD7: dos materias con el mismo nombre se distinguen por nivel y año', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ programs: [
      { id: 1, subject_name: 'Matemática', nivel: 'Secundario', grado: '3er Año' },
      { id: 2, subject_name: 'Matemática', nivel: 'Secundario', grado: '5to Año' },
    ] }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
    render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática · 3.º Sec.' })
    expect(screen.getByRole('option', { name: 'Matemática · 5.º Sec.' })).toBeTruthy()
  })
})

describe('TraerDeExamenViejo · LS124b · la región viva es una y está siempre montada', () => {
  it('el mismo nodo anuncia la lectura, la revisión y el resultado', async () => {
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    const region = container.querySelector('[data-anuncio-del-examen]') as HTMLElement
    expect(region.textContent).toBe('')
    fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [new File(['x'], 'examen.png', { type: 'image/png' })] } })
    fireEvent.click(await screen.findByRole('button', { name: T.leer }))
    await waitFor(() => expect(region.textContent).toBe(T.resumen(1, 1)))
    expect(container.querySelector('[data-anuncio-del-examen]')).toBe(region)
    fireEvent.click(screen.getByRole('button', { name: T.aceptar(1) }))
    await waitFor(() => expect(region.textContent).toBe(T.resultado.titulo))
    expect(container.querySelector('[data-anuncio-del-examen]')).toBe(region)
  })
})

describe('L27 · C445 · el examen viejo', () => {
  const elegir = (container: HTMLElement, archivo: File) => fireEvent.change(container.querySelector('input[type=file]') as HTMLInputElement, { target: { files: [archivo] } })

  it('un archivo de 0 bytes dice que está vacío', async () => {
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    elegir(container, new File([], 'vacio.pdf', { type: 'application/pdf' }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.errores.vacio)
    expect((screen.getByRole('button', { name: T.leer }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('si falla la lectura, el foco vuelve a «Leer el examen»', async () => {
    let responder: (r: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url === '/api/teacher/programs'
          ? Promise.resolve(new Response(JSON.stringify({ programs: [{ id: 7, subjectName: 'Matemática' }] }), { status: 200 }))
          : new Promise<Response>((r) => (responder = r)),
      ),
    )
    const { container } = render(<TraerDeExamenViejo />)
    await screen.findByRole('option', { name: 'Matemática' })
    elegir(container, new File(['x'], 'examen.pdf', { type: 'application/pdf' }))
    const boton = screen.getByRole('button', { name: T.leer })
    boton.focus()
    fireEvent.click(boton)
    // El navegador suelta el foco de un botón apagado; jsdom no, así que se imita.
    const otro = document.body.appendChild(document.createElement('input'))
    otro.focus()
    otro.blur()
    otro.remove()
    expect(document.activeElement).toBe(document.body)
    responder(new Response(JSON.stringify({ error: T.errores.ilegible }), { status: 422 }))
    expect((await screen.findByRole('alert')).textContent).toBe(T.errores.ilegible)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: T.leer })))
  })
})
