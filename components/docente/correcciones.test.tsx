// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from './correcciones'
import { CUENTA_EN_LA_NOTA, ENSAYO } from '@/lib/textos'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ensayo = (id: number, sugerencia: EnsayoParaCorregir['sugerencia'] = null): EnsayoParaCorregir =>
  ({
    respuestaId: id,
    alumno: 'Alumna',
    grupo: 'Grupo',
    tarea: 'Tarea',
    consigna: 'Explicá',
    respuesta: 'Texto',
    guia: null,
    rubrica: [{ criterio: 'Claridad' }, { criterio: 'Ejemplos' }],
    sugerencia,
  }) as unknown as EnsayoParaCorregir

// L17-a · Con otra pendiente del mismo alumno en la tarea el aviso es el parcial: la segunda es de otra persona.
const deOtro = (id: number): EnsayoParaCorregir => ({ ...ensayo(id), alumno: 'Otra' })
const sug = { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: 'bien' }, { criterio: 'Ejemplos', nivel: 'parcial', devolucion: '' }], nota: 8, devolucion: 'Buen trabajo' }
const res = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })
const AVISO = /Sugerencia de MaestrIA/

describe('BM2a · «Corregir respuestas»', () => {
  it('sin sugerencia no aparece «Sugerencia de MaestrIA»', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('una «sugerencia» vacía o incompleta tampoco cuenta como sugerida', () => {
    render(<Correcciones inicial={[ensayo(1, { criterios: [], nota: 0, devolucion: '' })]} />)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  it('con una sugerencia guardada, el aviso sí está', () => {
    render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    expect(screen.getByText(AVISO)).toBeTruthy()
  })

  it('«Sugerir nota» no corre sola; al apretarlo, recién después aparece el aviso', async () => {
    const fetchMock = vi.fn(async () => res({ sugerencia: sug }))
    vi.stubGlobal('fetch', fetchMock)
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir nota' }))
    expect(await screen.findByText(AVISO)).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('EQB9.7 · con una sugerencia ya cargada, el botón dice «Sugerir de nuevo»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ sugerencia: sug })))
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir nota' }))
    expect(await screen.findByRole('button', { name: 'Sugerir de nuevo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Sugerir nota' })).toBeNull()
  })

  it('al confirmar, queda un mensaje de listo en una región role=status que ya estaba montada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), deOtro(2)]} />)
    const region = container.querySelector('[role="status"]')
    expect(region).toBeTruthy()
    expect(region?.textContent).toBe('')
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmar y pasar al siguiente' })[0])
    await waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toBe('Listo: el alumno ya la ve.'))
    expect(container.querySelector('[role="status"]')).toBe(region)
  })

  it('confirmando la última, el mensaje de listo queda junto al estado vacío', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }))
    expect((await screen.findByRole('status')).textContent).toBe('Listo: el alumno ya la ve.')
  })

  it('EQB2.3 · con la nota del intento, el aviso la dice con coma y nombra al alumno', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 8.6 })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), deOtro(2)]} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmar y pasar al siguiente' })[0])
    await waitFor(() => expect(container.querySelector('[data-aviso-de-correccion]')?.textContent).toBe('Listo: la tarea de Alumna quedó en 8,6 sobre 10. Ya la ve.'))
  })

  it('EQB3.3 · los ensayos de una misma pregunta van juntos: la consigna una sola vez y «Faltan 2 de 2»', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1), ensayo(2)]} />)
    expect(screen.getAllByText('Explicá')).toHaveLength(1)
    expect(container.querySelector('[data-faltan]')?.textContent).toBe('Faltan 2 de 2')
  })

  it('EQB3.3 · cada tarjeta plegable lleva aria-expanded y aria-controls; solo la primera empieza abierta', () => {
    render(<Correcciones inicial={[ensayo(1), ensayo(2)]} />)
    const botones = screen.getAllByRole('button', { expanded: true }).concat(screen.getAllByRole('button', { expanded: false }))
    expect(botones).toHaveLength(2)
    const [abierta, cerrada] = [document.querySelector('[data-ensayo="1"] button[aria-expanded]')!, document.querySelector('[data-ensayo="2"] button[aria-expanded]')!]
    expect(abierta.getAttribute('aria-expanded')).toBe('true')
    expect(cerrada.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(cerrada.getAttribute('aria-controls')!)?.hidden).toBe(true)
    fireEvent.click(cerrada)
    expect(cerrada.getAttribute('aria-expanded')).toBe('true')
  })

  it('EQB3.3 · confirmar y pasar al siguiente abre la próxima con el foco en su primer control y baja el contador', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 8 })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), ensayo(2)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pasar al siguiente' }))
    await waitFor(() => expect(container.querySelector('[data-faltan]')?.textContent).toBe('Falta 1 de 2'))
    expect(document.querySelector('[data-ensayo="2"] button[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-ensayo="2"] input')))
    // La última ya no tiene «siguiente».
    expect(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' })).toBeTruthy()
  })

  it('EQB3.3 · preguntas distintas quedan en grupos distintos', () => {
    const otra = { ...ensayo(2), consigna: 'Comparás' } as EnsayoParaCorregir
    const { container } = render(<Correcciones inicial={[ensayo(1), otra]} />)
    expect(container.querySelectorAll('[data-pregunta]')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Confirmar y mostrar al alumno' })).toHaveLength(2)
  })

  it('EQB3.3b · dos homónimos (otro grupo o tarea con el mismo nombre y consigna) no se mezclan', () => {
    const otro = { ...ensayo(2), grupoId: 9, tareaId: 9 } as unknown as EnsayoParaCorregir
    const { container } = render(<Correcciones inicial={[{ ...ensayo(1), grupoId: 1, tareaId: 1 } as unknown as EnsayoParaCorregir, otro]} />)
    expect(container.querySelectorAll('[data-pregunta]')).toHaveLength(2)
  })

  it('EQB3.3b · distinta guía o criterios con la misma consigna tampoco se mezclan', () => {
    const otro = { ...ensayo(2), rubrica: [{ criterio: 'Otro' }] } as unknown as EnsayoParaCorregir
    const { container } = render(<Correcciones inicial={[ensayo(1), otro]} />)
    expect(container.querySelectorAll('[data-pregunta]')).toHaveLength(2)
  })

  it('EQB3.3b · una sola región viva propia: el contador es texto común', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1), ensayo(2)]} />)
    expect(container.querySelector('[data-faltan]')?.getAttribute('role')).toBeNull()
  })

  it('EQB3.3b · al confirmar la última de una pregunta, el foco va al encabezado de la que sigue; si no hay más, al aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 8 })))
    const otra = { ...ensayo(2), consigna: 'Comparás' } as EnsayoParaCorregir
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never), otra]} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirmar y mostrar al alumno' })[0])
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('[data-titulo-de-pregunta="2"]')))
  })

  it('EQB3.3b · sin más preguntas, el foco va a la región del aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 8 })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }))
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('[data-aviso-de-correccion]')))
  })
})

describe('EQB33.2 · el error de «Sugerir nota» va junto al botón', () => {
  it('es un alert dentro del mismo contenedor que el botón, y se va al reintentar con éxito', async () => {
    const fetchMock = vi.fn(async () => res({ error: 'x' }, 500))
    vi.stubGlobal('fetch', fetchMock)
    render(<Correcciones inicial={[ensayo(1)]} />)
    const boton = screen.getByRole('button', { name: 'Sugerir nota' })
    fireEvent.click(boton)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toBe(ENSAYO.correcciones.noSePudoSugerir)
    expect(boton.parentElement?.contains(aviso)).toBe(true)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    fetchMock.mockImplementation(async () => res({ sugerencia: sug }))
    fireEvent.click(boton)
    expect(await screen.findByText(AVISO)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('EQB34.2 · «Sugerir nota» con el teclado no pierde el foco', () => {
  const apretar = () => {
    const boton = screen.getByRole('button', { name: 'Sugerir nota' })
    boton.focus()
    // Sin `detail`: así llega el clic de Enter o Espacio.
    fireEvent.click(boton)
    return boton
  }

  it('con la sugerencia, el foco queda en la nota', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ sugerencia: sug })))
    render(<Correcciones inicial={[ensayo(1)]} />)
    apretar()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(ENSAYO.correcciones.nota)))
  })

  it('si falla, vuelve al botón aunque el navegador lo haya soltado al deshabilitarlo', async () => {
    let responder: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (responder = r))))
    render(<Correcciones inicial={[ensayo(1)]} />)
    const boton = apretar()
    boton.blur()
    responder(res({ error: 'x' }, 500))
    await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })

  it('si mientras tanto se fue a escribir a otro lado, no se le saca el foco', async () => {
    let responder: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (responder = r))))
    render(<Correcciones inicial={[ensayo(1)]} />)
    apretar()
    const otro = screen.getByLabelText(ENSAYO.correcciones.devolucionGeneral, { exact: false })
    otro.focus()
    responder(res({ sugerencia: sug }))
    await screen.findByText(AVISO)
    await waitFor(() => expect(document.activeElement).toBe(otro))
  })

  it('con el mouse no salta a la nota', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ sugerencia: sug })))
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sugerir nota' }), { detail: 1 })
    await screen.findByText(AVISO)
    await waitFor(() => expect(document.activeElement).not.toBe(screen.getByLabelText(ENSAYO.correcciones.nota)))
  })
})

describe('EQC13.1 · el botón apagado dice por qué', () => {
  const boton = () => screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }) as HTMLButtonElement
  const motivo = () => document.getElementById(boton().getAttribute('aria-describedby') ?? '')?.textContent

  it('sin criterios ni nota, y después solo sin criterios', () => {
    render(<Correcciones inicial={[ensayo(1)]} />)
    expect(motivo()).toBe('Para confirmar, marcá cada criterio y escribí la nota.')
    fireEvent.change(screen.getByRole('textbox', { name: /^Nota/ }), { target: { value: '7' } })
    expect(motivo()).toBe('Para confirmar, marcá cada criterio.')
    expect(boton().disabled).toBe(true)
  })

  it('encendido no lleva motivo', () => {
    render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    expect(boton().disabled).toBe(false)
    expect(boton().getAttribute('aria-describedby')).toBeNull()
  })
})

describe('EQD5.1 (1) · ya estaba corregida con otra cosa', () => {
  const quedo = { nota: 6, devolucion: 'Lo que ya estaba', criterios: [{ criterio: 'Claridad', nivel: 'parcial', devolucion: 'falta' }] }

  it('lo dice, muestra lo que quedó y no saca la tarjeta hasta que ella lo lee', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: false, yaCorregida: true, correccion: quedo, nota: 6 })))
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(ENSAYO.correcciones.yaEstabaCorregida)
    expect(aviso.textContent).toContain('Lo que ya estaba')
    expect(aviso.textContent).toContain('falta')
    expect(screen.queryByRole('button', { name: 'Confirmar y mostrar al alumno' })).toBeNull()
    expect(container.querySelector('[data-ensayo="1"]')).not.toBeNull()
    // El botón que se tocó ya no está: el foco no se pierde.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: ENSAYO.correcciones.sacarDeLaLista })))
    fireEvent.click(screen.getByRole('button', { name: ENSAYO.correcciones.sacarDeLaLista }))
    await waitFor(() => expect(container.querySelector('[data-ensayo="1"]')).toBeNull())
  })
})

describe('EQD6.1 · se abre con la tarea pedida', () => {
  const de = (id: number, tareaId: number) => ({ ...ensayo(id), grupoId: 1, tareaId, tarea: `Tarea ${tareaId}`, alumno: `Alumna ${id}` }) as EnsayoParaCorregir
  const combo = () => screen.getByRole('combobox', { name: ENSAYO.correcciones.filtro.tarea }) as HTMLSelectElement

  it('arranca filtrada y se puede volver a «Todas»', () => {
    render(<Correcciones inicial={[de(1, 5), de(2, 6)]} tareaInicial="6" />)
    expect(combo().value).toBe('6')
    const escondida = () => screen.getByText('Alumna 1').closest('[data-pregunta]')!.hasAttribute('hidden')
    expect(escondida()).toBe(true)
    fireEvent.change(combo(), { target: { value: '' } })
    expect(escondida()).toBe(false)
  })

  it('una tarea ajena o que ya no está cae en «Todas»', () => {
    render(<Correcciones inicial={[de(1, 5), de(2, 6)]} tareaInicial="999" />)
    expect(combo().value).toBe('')
    expect(screen.getByText('Alumna 1').closest('[data-pregunta]')!.hasAttribute('hidden')).toBe(false)
  })
})

describe('EQD7.2 · antes de confirmar se lee cómo cuenta', () => {
  it('suma la nota sobre 10; sin nota, nada', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    const linea = () => container.querySelector('[data-cuenta-como]')!.textContent
    const nota = screen.getByRole('textbox', { name: /nota/i })
    const escribir = (v: string) => fireEvent.change(nota, { target: { value: v } })
    escribir(String(NOTA_DE_APROBACION))
    expect(linea()).toBe(CUENTA_EN_LA_NOTA.suma(NOTA_DE_APROBACION / 10))
    escribir('7,5')
    expect(linea()).toBe('Esta respuesta va a sumar tres cuartos de la pregunta en la nota.')
    escribir('0')
    expect(linea()).toBe(CUENTA_EN_LA_NOTA.suma(0))
    escribir('')
    expect(linea()).toBe('')
  })
})

describe('EQD7.2 (revisión) · se redondea como al guardar', () => {
  it('5,95 se guarda como 6 y por eso suma 0,6', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1, sug as never)]} />)
    fireEvent.change(screen.getByRole('textbox', { name: /nota/i }), { target: { value: '5,95' } })
    expect(container.querySelector('[data-cuenta-como]')!.textContent).toBe(CUENTA_EN_LA_NOTA.suma(0.6))
  })
})
