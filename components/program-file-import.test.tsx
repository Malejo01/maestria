// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ProgramFileImport } from './program-file-import'
import { NO_SE_PUDO_LEER } from '@/lib/lectura-programa'
import { LECTURA_DE_ARCHIVO as T } from '@/lib/textos'
import { useToast } from '@/hooks/use-toast'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * I4: cuando la lectura falla, el docente ve qué pasó y qué puede hacer, con
 * los otros dos caminos del wizard como botones en el mismo lugar.
 */
vi.mock('@/hooks/use-toast', () => ({ useToast: vi.fn(() => ({ toast: vi.fn() })) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function montar() {
  const alternativas = { escribirlo: vi.fn(), planOficial: vi.fn() }
  render(<ProgramFileImport onUnitsSuggested={vi.fn()} alternativas={alternativas} />)
  return alternativas
}

function elegir(archivo: File) {
  fireEvent.change(screen.getByLabelText(/Tu temario/), { target: { files: [archivo] } })
}

function archivoDe(nombre: string, tipo: string, bytes: number): File {
  const archivo = new File(['x'], nombre, { type: tipo })
  Object.defineProperty(archivo, 'size', { value: bytes })
  return archivo
}

/** Un cuerpo de progreso que manda estas líneas y después, si `queda`, no termina nunca. */
function progreso(lineas: object[], queda = false): Response {
  const codificador = new TextEncoder()
  const cuerpo = new ReadableStream<Uint8Array>({
    start(controlador) {
      for (const linea of lineas) controlador.enqueue(codificador.encode(`${JSON.stringify(linea)}\n`))
      if (!queda) controlador.close()
    },
  })
  return new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } })
}

describe('ProgramFileImport — selector (LS8)', () => {
  it('con abrirSelector abre el selector de archivos al aparecer, y no lee nada solo', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const abrir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    const { rerender } = render(<ProgramFileImport onUnitsSuggested={vi.fn()} abrirSelector={1} />)
    expect(abrir).toHaveBeenCalledTimes(1)
    // El mismo ticket no vuelve a abrir; uno nuevo sí.
    rerender(<ProgramFileImport onUnitsSuggested={vi.fn()} abrirSelector={1} />)
    expect(abrir).toHaveBeenCalledTimes(1)
    rerender(<ProgramFileImport onUnitsSuggested={vi.fn()} abrirSelector={2} />)
    expect(abrir).toHaveBeenCalledTimes(2)
    expect((abrir.mock.instances[0] as HTMLInputElement).id).toBe('program-file')
    // Leer (el gasto de IA) sigue siendo un toque aparte.
    expect((screen.getByRole('button', { name: 'Leer el archivo' }) as HTMLButtonElement).disabled).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
    abrir.mockRestore()
  })

  it('sin abrirSelector no abre nada', () => {
    const abrir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    render(<ProgramFileImport onUnitsSuggested={vi.fn()} />)
    expect(abrir).not.toHaveBeenCalled()
    abrir.mockRestore()
  })

  it('elegir el archivo no dispara la lectura: hace falta «Leer el archivo»', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    expect((screen.getByRole('button', { name: 'Leer el archivo' }) as HTMLButtonElement).disabled).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('ProgramFileImport — fallas con salida (I4)', () => {
  it('más de 5 MB: dice cuánto pesa, qué hacer, y no sube nada', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    montar()
    elegir(archivoDe('escaneo.pdf', 'application/pdf', 7.2 * 1024 * 1024))
    expect(screen.getByText(/Tu archivo pesa 7,2 MB y el máximo es 5 MB\. Si es un escaneo, sacale una foto/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Leer el archivo' }) as HTMLButtonElement).disabled).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('no se pudo leer: el mensaje y los otros dos caminos, que funcionan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso([{ etapa: 'leyendo' }, { etapa: 'error', error: NO_SE_PUDO_LEER, status: 422 }])))
    const alternativas = montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))

    expect(await screen.findByText(NO_SE_PUDO_LEER)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Escribirlo yo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Usar el plan oficial' }))
    expect(alternativas.escribirlo).toHaveBeenCalledTimes(1)
    expect(alternativas.planOficial).toHaveBeenCalledTimes(1)
  })

  it('sin novedades a los 45 s: el mismo mensaje, sin esperar a que el servidor corte', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso([{ etapa: 'leyendo' }], true)))
    montar()
    elegir(archivoDe('foto.jpg', 'image/jpeg', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(screen.getByText('Leyendo el archivo…')).toBeTruthy())

    expect(screen.queryByText(NO_SE_PUDO_LEER)).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000)
    })
    expect(await screen.findByText(NO_SE_PUDO_LEER)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Escribirlo yo' })).toBeTruthy()
  })

  it('LS240b · un latido del servidor rearma el vigía de 45 s y no muestra nada nuevo; sin más latidos, a los 45 s se rinde', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const codificador = new TextEncoder()
    let enviar: (linea: object) => void = () => {}
    const cuerpo = new ReadableStream<Uint8Array>({
      start(controlador) {
        enviar = (linea) => controlador.enqueue(codificador.encode(`${JSON.stringify(linea)}\n`))
        enviar({ etapa: 'leyendo' })
      },
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } })))
    montar()
    elegir(archivoDe('foto.jpg', 'image/jpeg', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(screen.getByText('Leyendo el archivo…')).toBeTruthy())
    const pasosAntes = screen.getAllByRole('listitem').length

    // A los 40 s llega un latido: a los 80 s (40 + 40) todavía espera; sin el latido ya se habría rendido a los 45.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(40_000)
    })
    await act(async () => {
      enviar({ etapa: 'latido' })
      await vi.advanceTimersByTimeAsync(40_000)
    })
    expect(screen.queryByText(NO_SE_PUDO_LEER)).toBeNull()
    expect(screen.getAllByRole('listitem').length).toBe(pasosAntes)
    // Sin más latidos, pasados 45 s desde el último, se rinde como siempre.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6_000)
    })
    expect(await screen.findByText(NO_SE_PUDO_LEER)).toBeTruthy()
  })

  it('CA1 · mientras lee hay un aviso con role="status", a los 5 s cambia, y el botón apunta a él; al fallar desaparece', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let rechazar: (e: Error) => void = () => {}
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((_, no) => { rechazar = no })))
    montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    const aviso = await screen.findByText(T.leyendoPrograma)
    expect(aviso.getAttribute('role')).toBe('status')
    const boton = screen.getByRole('button', { name: 'Leer el archivo' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-describedby')).toBe(aviso.id)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100)
    })
    expect(screen.getByText(T.yaCasi).id).toBe(aviso.id)
    // Una sola región viva con texto mientras lee (la lista de pasos no se anuncia a la vez).
    const vivas = [...document.querySelectorAll('[role="status"], [aria-live="polite"], [aria-live="assertive"]')].filter((e) => (e.textContent ?? '').trim() !== '')
    expect(vivas).toHaveLength(1)
    expect(screen.queryByText(T.leyendoPrograma)).toBeNull()
    await act(async () => {
      rechazar(new Error('boom'))
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.queryByText(T.yaCasi)).toBeNull()
    expect(screen.queryByText(T.leyendoPrograma)).toBeNull()
  })

  it('el progreso de una foto dice que la lee la IA (mientras lee; al terminar se pliega)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso([{ etapa: 'leyendo' }, { etapa: 'leyendo-con-ia' }], true)))
    montar()
    elegir(archivoDe('foto.jpg', 'image/jpeg', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    expect(await screen.findByText('Es una imagen: la estoy leyendo. Puede tardar un poco.')).toBeTruthy()
  })
})

describe('ProgramFileImport — leer y listo (AS8b · I7)', () => {
  const listo = [
    { etapa: 'leyendo' },
    { etapa: 'leido' },
    { etapa: 'ordenando' },
    { etapa: 'listo', resultado: { units: [{ name: 'Unidad 1', topics: [{ name: 'Fracciones' }] }], summary: { unitCount: 1, topicCount: 1 } } },
  ]

  it('sin archivo dice qué hacer, y con archivo ya no hace falta decirlo', () => {
    vi.stubGlobal('fetch', vi.fn())
    montar()
    expect(screen.getByText('Elegí el archivo y tocá «Leer el archivo».')).toBeTruthy()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    expect(screen.queryByText('Elegí el archivo y tocá «Leer el archivo».')).toBeNull()
  })

  it('leído: la lista de pasos se pliega en «Listo», el botón pasa a «Leer de nuevo» y no se repite el conteo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso(listo)))
    montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))

    expect(await screen.findByText('Listo: 1 unidad y 1 tema.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Leer de nuevo' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Leer el archivo' })).toBeNull()
    expect(screen.queryByText('Subiendo el archivo…')).toBeNull()
    expect(screen.queryByText('Leyendo el archivo…')).toBeNull()
    expect(screen.queryByText(/Encontramos/)).toBeNull()
  })

  it('al elegir otro archivo después de leer, el resumen se limpia y el botón vuelve a «Leer el archivo»', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso(listo)))
    montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await screen.findByRole('button', { name: 'Leer de nuevo' })
    elegir(archivoDe('otro.pdf', 'application/pdf', 1000))
    expect(screen.getByRole('button', { name: 'Leer el archivo' })).toBeTruthy()
    expect(screen.queryByText(/^Listo:/)).toBeNull()
  })
})

describe('ProgramFileImport · LS124b · el progreso entra en una región que ya estaba', () => {
  it('la región viva existe antes del primer renglón y es el mismo nodo después', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso([{ etapa: 'leyendo' }], true)))
    const { container } = render(<ProgramFileImport onUnitsSuggested={vi.fn()} />)
    const region = container.querySelector('[data-progreso-de-lectura]') as HTMLElement
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.textContent).toBe('')
    elegir(archivoDe('foto.jpg', 'image/jpeg', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(region.textContent).toContain('Leyendo el archivo…'))
    expect(container.querySelector('[data-progreso-de-lectura]')).toBe(region)
  })
})

describe('ProgramFileImport · LS82 · al desmontarse corta lo que tenía en vuelo', () => {
  /** Una lectura que manda la primera etapa y queda esperando; `cancelado` dice si alguien cerró la lectura del cuerpo. */
  function lecturaColgada() {
    const cancelado = vi.fn()
    const señales: AbortSignal[] = []
    const codificador = new TextEncoder()
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.signal) señales.push(init.signal)
      const cuerpo = new ReadableStream<Uint8Array>({
        start(controlador) {
          controlador.enqueue(codificador.encode(`${JSON.stringify({ etapa: 'leyendo' })}\n`))
        },
        cancel: cancelado,
      })
      return new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } })
    })
    return { fetchMock, cancelado, señales }
  }

  it('desmontar con la lectura en curso aborta el pedido y cierra la lectura del cuerpo', async () => {
    const { fetchMock, cancelado, señales } = lecturaColgada()
    vi.stubGlobal('fetch', fetchMock)
    const onUnitsSuggested = vi.fn()
    const { unmount } = render(<ProgramFileImport onUnitsSuggested={onUnitsSuggested} />)
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(screen.getByText('Leyendo el archivo…')).toBeTruthy())
    expect(señales[0].aborted).toBe(false)

    unmount()
    expect(señales[0].aborted).toBe(true)
    await waitFor(() => expect(cancelado).toHaveBeenCalled())
    expect(onUnitsSuggested).not.toHaveBeenCalled()
  })

  it('el corte por desmontarse no es un fallo de lectura: no queda ningún aviso suelto ni estado que escribir', async () => {
    const { fetchMock } = lecturaColgada()
    vi.stubGlobal('fetch', fetchMock)
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<ProgramFileImport onUnitsSuggested={vi.fn()} />)
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(screen.getByText('Leyendo el archivo…')).toBeTruthy())
    unmount()
    await act(async () => {
      await dejarPasar(20)
    })
    expect(errores).not.toHaveBeenCalled()
    errores.mockRestore()
  })

  it('con el componente montado, sin desmontar, el pedido NO se corta (el corte es solo del desmontaje)', async () => {
    const { fetchMock, señales } = lecturaColgada()
    vi.stubGlobal('fetch', fetchMock)
    render(<ProgramFileImport onUnitsSuggested={vi.fn()} />)
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    await waitFor(() => expect(screen.getByText('Leyendo el archivo…')).toBeTruthy())
    expect(señales[0].aborted).toBe(false)
  })

  it('la guía en vuelo también se aborta al desmontarse, y no avisa nada después', async () => {
    const toast = vi.fn()
    vi.mocked(useToast).mockReturnValue({ toast } as unknown as ReturnType<typeof useToast>)
    const señalesDeLaGuia: AbortSignal[] = []
    const resultado = {
      units: [{ name: 'Unidad 1', topics: [{ name: 'Fracciones' }, { name: 'Decimales' }] }],
      sourceFileName: 'programa.pdf',
      sourceMimeType: 'application/pdf',
      sourceFileSizeBytes: 1000,
      lowConfidence: true,
      summary: { unitCount: 1, topicCount: 2 },
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/guide')) {
          if (init?.signal) señalesDeLaGuia.push(init.signal)
          return new Promise<Response>((_resolver, rechazar) => init?.signal?.addEventListener('abort', () => rechazar(new DOMException('abortado', 'AbortError'))))
        }
        return progreso([{ etapa: 'listo', resultado }])
      }),
    )
    const { unmount } = render(<ProgramFileImport onUnitsSuggested={vi.fn()} />)
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    fireEvent.click(await screen.findByRole('button', { name: T.guia.generar }))
    await waitFor(() => expect(señalesDeLaGuia).toHaveLength(1))
    expect(señalesDeLaGuia[0].aborted).toBe(false)

    unmount()
    expect(señalesDeLaGuia[0].aborted).toBe(true)
    await act(async () => {
      await dejarPasar(20)
    })
    expect(toast).not.toHaveBeenCalled()
  })
})

describe('EQC14.3 · el aviso de la lectura fallida queda a la vista con sus salidas', () => {
  it('se desliza hasta el aviso, con margen para el pie', async () => {
    const deslizar = vi.fn()
    Element.prototype.scrollIntoView = deslizar
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(progreso([{ etapa: 'leyendo' }, { etapa: 'error', error: NO_SE_PUDO_LEER, status: 422 }])))
    montar()
    elegir(archivoDe('programa.pdf', 'application/pdf', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Leer el archivo' }))
    const aviso = (await screen.findByText(NO_SE_PUDO_LEER)).closest('[role="alert"]') as HTMLElement
    await waitFor(() => expect(deslizar).toHaveBeenCalledWith({ block: 'nearest' }))
    expect(deslizar.mock.contexts.at(-1)).toBe(aviso)
    expect(aviso.className).toContain('scroll-mb-')
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
  })
})
