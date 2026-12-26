// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CADA_MS, EnVivo, segundosDesde, type DatosEnVivo } from './en-vivo'
import { PAGINA_DEL_GRUPO, PISTA } from '@/lib/textos'
import { avanzarRecorrido, cerrarRecorrido, iniciarRecorrido } from '@/lib/recorrido'

/** Tanda AO · AO1. La fila «1 2 3 …» en vivo. Datos ficticios. */
const T = PAGINA_DEL_GRUPO.tareas.enVivo

const casilla = (numero: number, extra: Partial<DatosEnVivo['alumnos'][0]['casillas'][0]> = {}) => ({
  numero,
  id: `q${numero}`,
  estado: 'sin_responder' as const,
  acierto: null,
  respuesta: null,
  correcta: null,
  pidioPista: false,
  ...extra,
})
const datos: DatosEnVivo = {
  tipo: 'tarea',
  conProgreso: true,
  preguntas: [1, 2, 3, 4].map((n) => ({ numero: n, id: `q${n}`, enunciado: `Enunciado ${n}` })),
  alumnos: [
    {
      userId: 'ana',
      nombre: 'Ana',
      estado: 'rindiendo',
      intento: 1,
      casillas: [
        casilla(1, { estado: 'respondida', acierto: true, respuesta: 'Opción A' }),
        casilla(2, { estado: 'respondida', acierto: false, respuesta: 'Opción C' }),
        casilla(3, { estado: 'abierta' }),
        casilla(4),
      ],
      abierta: { numero: 3, desde: new Date(Date.now() - 125_000).toISOString() },
      ultimaActividad: null,
    },
    { userId: 'beto', nombre: 'Beto', estado: 'sin_empezar', intento: null, casillas: [], abierta: null, ultimaActividad: null },
  ],
}

/** LS481 · Hay dos regiones vivas: la del resumen («N rindiendo ahora») y la de lo que cambió (data-en-vivo-anuncio). */
const resumenVivo = () => screen.getAllByRole('status').find((r) => !r.hasAttribute('data-en-vivo-anuncio')) as HTMLElement

const respuestaOk = (cuerpo: unknown, etag = '"v1"') => new Response(JSON.stringify(cuerpo), { status: 200, headers: { ETag: etag } })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('EnVivo (AO1)', () => {
  it('muestra a quien rinde con ✓/✗ dichos con palabras, la pregunta abierta y hace cuánto; a quien no empezó, no', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(datos)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.resumen(1))).toBeTruthy()
    expect(screen.getByRole('button', { name: T.casilla.correcta(1) })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.casilla.incorrecta(2) })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.casilla.abierta(3) })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.casilla.sinResponder(4) })).toBeTruthy()
    expect(screen.getByText(/Tiene abierta la pregunta 3 de 4, hace 2 min/)).toBeTruthy()
    expect(screen.queryByText('Beto')).toBeNull()
  })

  it('tocar un número muestra el enunciado y lo que respondió; tocar de nuevo lo cierra', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(datos)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    const dos = await screen.findByRole('button', { name: T.casilla.incorrecta(2) })
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(dos)
    expect(screen.getByText('Enunciado 2')).toBeTruthy()
    expect(screen.getByText('Opción C')).toBeTruthy()
    expect(screen.getByText(new RegExp(T.detalle.incorrecta))).toBeTruthy()
    expect(dos.getAttribute('aria-pressed')).toBe('true')
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(dos)
    expect(screen.queryByText('Enunciado 2')).toBeNull()
  })

  it('sin nadie rindiendo lo dice', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk({ ...datos, alumnos: [datos.alumnos[1]] })))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.nadie)).toBeTruthy()
  })

  it('vuelve a leer cada ~10 s con If-None-Match y, con 304, se queda con lo que tenía', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(respuestaOk(datos, '"v1"'))
      .mockResolvedValue(new Response(null, { status: 304, headers: { ETag: '"v1"' } }))
    vi.stubGlobal('fetch', f)
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    expect((f.mock.calls[0][1] as RequestInit).headers).toEqual({})
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CADA_MS + 50)
    })
    expect(f).toHaveBeenCalledTimes(2)
    expect(f.mock.calls[1][0]).toBe('/api/teacher/classrooms/4/assignments/9/en-vivo')
    expect((f.mock.calls[1][1] as RequestInit).headers).toEqual({ 'If-None-Match': '"v1"' })
    expect(screen.getByText(T.resumen(1))).toBeTruthy()
  })

  it('un cambio (200 con otro ETag) se refleja', async () => {
    const cambiado = { ...datos, alumnos: [{ ...datos.alumnos[0], casillas: [casilla(1, { estado: 'respondida', acierto: true }), casilla(2, { estado: 'respondida', acierto: true }), casilla(3), casilla(4)] }] }
    const f = vi.fn().mockResolvedValueOnce(respuestaOk(datos, '"v1"')).mockResolvedValue(respuestaOk(cambiado, '"v2"'))
    vi.stubGlobal('fetch', f)
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByRole('button', { name: T.casilla.incorrecta(2) })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CADA_MS + 50)
    })
    expect(screen.getByRole('button', { name: T.casilla.correcta(2) })).toBeTruthy()
  })

  it('si falla antes de tener datos lo avisa sin romper la pantalla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.noActualiza)).toBeTruthy()
  })

  it('un alumno «a medias» no cuenta entre los que rinden ahora y se rotula aparte', async () => {
    const medio = { ...datos.alumnos[0], estado: 'a_medias' as const, abierta: null, ultimaActividad: new Date(Date.now() - 45 * 60_000).toISOString() }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk({ ...datos, alumnos: [medio] })))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.nadie)).toBeTruthy()
    expect(screen.getByText(T.estado.aMedias)).toBeTruthy()
    expect(screen.getByText(/Última actividad hace 45 min/)).toBeTruthy()
  })

  it('al volver a la pestaña lee enseguida', async () => {
    const f = vi.fn(async () => respuestaOk(datos))
    vi.stubGlobal('fetch', f)
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    expect(f).toHaveBeenCalledTimes(1)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('al desmontar deja de leer', async () => {
    const f = vi.fn(async () => respuestaOk(datos))
    vi.stubGlobal('fetch', f)
    const { unmount } = render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CADA_MS * 3)
    })
    expect(f).toHaveBeenCalledTimes(1)
  })
})

describe('segundosDesde', () => {
  it('cuenta segundos y nunca da negativo', () => {
    expect(segundosDesde('2026-12-06T10:00:00.000Z', Date.parse('2026-12-06T10:02:05.000Z'))).toBe(125)
    expect(segundosDesde('2026-12-06T10:00:10.000Z', Date.parse('2026-12-06T10:00:00.000Z'))).toBe(0)
  })
})

describe('T.hace', () => {
  it('formatea', () => {
    expect([5, 30, 125, 7300].map(T.hace)).toEqual(['hace un momento', 'hace 30 s', 'hace 2 min', 'hace 2 h'])
  })
})

describe('EnVivo (AO7)', () => {
  it('un «rindiendo» con el último latido viejo dice «dejó de responder» y no cuenta', async () => {
    const viejo = { ...datos.alumnos[0], ultimaActividad: new Date(Date.now() - 5 * 60_000).toISOString() }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk({ ...datos, alumnos: [viejo] })))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.nadie)).toBeTruthy()
    expect(screen.getByText(T.dejoDeResponder(5))).toBeTruthy()
  })

  it('mientras carga dice «Mirando…»', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(screen.getByText('Mirando…')).toBeTruthy()
  })

  it('LS124a · «cargando» y después «N rindiendo ahora» son el mismo nodo vivo: el texto cambia en una región que ya estaba', async () => {
    let soltar: (r: Response) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (soltar = r))))
    render(<EnVivo grupoId={4} tareaId={9} />)
    const region = resumenVivo()
    expect(region.textContent).toBe(T.cargando)
    await act(async () => {
      soltar(respuestaOk(datos))
    })
    await screen.findByText(T.resumen(1))
    expect(resumenVivo()).toBe(region)
    expect(region.textContent).toBe(T.resumen(1))
    // Sin un segundo aviso vivo que anuncie dos veces lo mismo.
    expect(document.querySelectorAll('[aria-live]').length).toBe(0)
  })

  it('LS13 · llegando con ?tarea= dice que busca al alumno, como role=status, hasta el primer dato', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)))
    render(<EnVivo grupoId={4} tareaId={9} buscandoAlumno />)
    expect(resumenVivo().textContent).toBe(T.buscandoAlumno)
  })

  it('LS13 · una pregunta abierta hace muchas horas no se dice «hace 58 h»', async () => {
    const vieja: DatosEnVivo = {
      ...datos,
      alumnos: [{ ...datos.alumnos[0], ultimaActividad: new Date(Date.now() - 20_000).toISOString(), abierta: { numero: 3, desde: new Date(Date.now() - 58 * 3_600_000).toISOString() } }, datos.alumnos[1]],
    }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(vieja)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText('Ana')).toBeTruthy()
    expect(screen.queryByText(/Tiene abierta/)).toBeNull()
    expect(screen.queryByText(/hace 58 h/)).toBeNull()
  })

  it('con más de 10 preguntas resume arriba de los números', async () => {
    const q = Array.from({ length: 14 }, (_, i) => i + 1)
    const largo: DatosEnVivo = {
      ...datos,
      preguntas: q.map((n) => ({ numero: n, id: `q${n}`, enunciado: `E${n}` })),
      alumnos: [
        { ...datos.alumnos[0], casillas: q.map((n) => (n === 1 ? casilla(n, { estado: 'respondida', acierto: true }) : n === 2 ? casilla(n, { estado: 'respondida', acierto: false }) : casilla(n))) },
      ],
    }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(largo)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByText(T.resumenFila(2, 14, 1, 1))).toBeTruthy()
  })

  it('AS3: la pregunta donde pidió pista lleva la marca accesible y hay una leyenda', async () => {
    const con = { ...datos, alumnos: [{ ...datos.alumnos[0], casillas: [casilla(1, { estado: 'respondida', acierto: true, pidioPista: true }), casilla(2), casilla(3), casilla(4)] }] }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(con)))
    const { container } = render(<EnVivo grupoId={4} tareaId={9} />)
    expect(await screen.findByRole('button', { name: `${T.casilla.correcta(1)}${PISTA.enVivo.casilla(1)}` })).toBeTruthy()
    expect(container.querySelectorAll('[data-pidio-pista]').length).toBe(1)
    expect(screen.getAllByText(PISTA.enVivo.marca).length).toBe(1)
    expect(container.querySelector('[data-leyenda-pista]')).toBeTruthy()
  })

  it('AS3: sin pistas no hay marca ni leyenda', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(datos)))
    const { container } = render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText('Ana')
    expect(container.querySelector('[data-pidio-pista]')).toBeNull()
    expect(container.querySelector('[data-leyenda-pista]')).toBeNull()
  })

  it('al tocar un número el docente ve también la correcta', async () => {
    const con = { ...datos, alumnos: [{ ...datos.alumnos[0], casillas: [casilla(1, { estado: 'respondida', acierto: false, respuesta: 'A', correcta: 'B' }), casilla(2), casilla(3), casilla(4)] }] }
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(con)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole('button', { name: T.casilla.incorrecta(1) }))
    expect(screen.getByText('B')).toBeTruthy()
  })
})

describe('EnVivo · LS481 · lo que se anuncia al refrescar', () => {
  const ana = (estado: 'rindiendo' | 'termino') => ({ ...datos.alumnos[0], estado })
  const beto = { ...datos.alumnos[1], estado: 'rindiendo' as const, casillas: [casilla(1)] }
  let actual: DatosEnVivo
  const refrescar = async () => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CADA_MS + 50)
    })
  }

  it('dos refrescos con los mismos datos no tocan la región; terminar y empezar se anuncian una vez, sin tiempos', async () => {
    actual = { ...datos, alumnos: [ana('rindiendo'), datos.alumnos[1]] }
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(actual, `"v${++n}"`)))
    const { container } = render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    const anuncio = container.querySelector('[data-en-vivo-anuncio]') as HTMLElement
    expect(anuncio.getAttribute('role')).toBe('status') // polite, nunca assertive
    expect(container.querySelector('[aria-live="assertive"], [role="alert"]')).toBeNull()
    const cambios: string[] = []
    new MutationObserver(() => cambios.push(anuncio.textContent ?? '')).observe(anuncio, { childList: true, characterData: true, subtree: true })
    await refrescar()
    await refrescar()
    expect(anuncio.textContent).toBe('')
    expect(cambios).toEqual([])
    actual = { ...datos, alumnos: [ana('termino'), datos.alumnos[1]] }
    await refrescar()
    await refrescar()
    expect(anuncio.textContent).toBe(T.anuncio.termino(['Ana']))
    actual = { ...datos, alumnos: [ana('termino'), beto] }
    await refrescar()
    await refrescar()
    expect(anuncio.textContent).toBe(T.anuncio.empezo(['Beto']))
    expect(cambios).toEqual([T.anuncio.termino(['Ana']), T.anuncio.empezo(['Beto'])])
    expect(anuncio.textContent).not.toMatch(/hace|\d+ ?s\b/)
  })

  it('LS487 · si en el mismo refresco uno termina y otro empieza, se dicen las dos cosas en un solo texto', async () => {
    actual = { ...datos, alumnos: [ana('rindiendo'), datos.alumnos[1]] }
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(actual, `"v${++n}"`)))
    const { container } = render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    actual = { ...datos, alumnos: [ana('termino'), beto] }
    await refrescar()
    await refrescar()
    expect((container.querySelector('[data-en-vivo-anuncio]') as HTMLElement).textContent).toBe(`${T.anuncio.termino(['Ana'])} ${T.anuncio.empezo(['Beto'])}`)
  })

  it('LS487 · un nombre vacío no da « terminó.»: dice «Un alumno terminó.»', async () => {
    const sinNombre = (estado: 'rindiendo' | 'termino') => ({ ...datos.alumnos[0], nombre: '  ', estado })
    actual = { ...datos, alumnos: [sinNombre('rindiendo')] }
    let n = 0
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(actual, `"v${++n}"`)))
    const { container } = render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    actual = { ...datos, alumnos: [sinNombre('termino')] }
    await refrescar()
    await refrescar()
    const texto = (container.querySelector('[data-en-vivo-anuncio]') as HTMLElement).textContent
    expect(texto).toBe(T.anuncio.termino([T.anuncio.sinNombre]))
    expect(texto).not.toMatch(/^\s/)
  })
})

describe('EnVivo · EQB2.2 y EQB14.2 · pliegue en todos los anchos', () => {
  const pliegue = () => document.querySelector('[data-en-vivo-pliegue]') as HTMLElement
  const cuerpoPlegable = () => document.querySelector('div[data-en-vivo-plegable]') as HTMLElement
  const oculto = (el: Element) => el.classList.contains('hidden')

  it('con alguien rindiendo: «En vivo (1 rindiendo)», abierto', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk(datos)))
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    expect(pliegue().textContent).toContain(T.plegado(1))
    expect(T.plegado(1)).toBe('En vivo (1 rindiendo)')
    expect(pliegue().getAttribute('aria-expanded')).toBe('true')
    expect(pliegue().className).not.toContain('sm:hidden')
    for (const clase of ['flex', 'min-h-11', 'w-full', 'items-center', 'justify-between']) expect(pliegue().classList.contains(clase)).toBe(true)
    expect(pliegue().getAttribute('aria-controls')).toBe(cuerpoPlegable().id)
    expect(oculto(cuerpoPlegable())).toBe(false)
    // El título no se repite: con datos, el encabezado es solo el botón.
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(T.plegado(1))
  })

  it('con nadie rindiendo: plegado en cualquier ancho y se abre al tocarlo', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk({ ...datos, alumnos: [datos.alumnos[1]] })))
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.nadie)
    expect(pliegue().textContent).toContain('En vivo (0 rindiendo)')
    expect(pliegue().getAttribute('aria-expanded')).toBe('false')
    for (const el of document.querySelectorAll('[data-en-vivo-plegable]')) {
      expect(oculto(el)).toBe(true)
      expect(el.className).not.toContain('max-sm:')
    }
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(pliegue())
    expect(pliegue().getAttribute('aria-expanded')).toBe('true')
    expect(oculto(cuerpoPlegable())).toBe(false)
  })

  it('EQB14.2b · abierto solo porque alguien rendía, queda abierto cuando termina el último', async () => {
    const terminado = { ...datos, alumnos: [{ ...datos.alumnos[0], estado: 'termino' as const, abierta: null }] }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(respuestaOk(datos, '"v1"')).mockResolvedValue(respuestaOk(terminado, '"v2"')))
    render(<EnVivo grupoId={4} tareaId={9} />)
    await screen.findByText(T.resumen(1))
    expect(pliegue().getAttribute('aria-expanded')).toBe('true')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CADA_MS + 50)
    })
    expect(screen.getByText(T.nadie)).toBeTruthy()
    expect(pliegue().getAttribute('aria-expanded')).toBe('true')
  })

  it('EQB13.1 · con la demo señalando las casillas de preguntas, se despliega aunque nadie rinda', async () => {
    iniciarRecorrido([
      { ruta: '/teacher/grupos/4?pestaña=tareas', objetivo: 'grupo-quienes', texto: 'a', demo: true },
      { ruta: '/teacher/grupos/4?pestaña=tareas', objetivo: 'grupo-preguntas', texto: 'b', demo: true },
    ])
    // Uno que ya terminó: tiene fila de casillas, pero nadie está rindiendo.
    vi.stubGlobal('fetch', vi.fn(async () => respuestaOk({ ...datos, alumnos: [{ ...datos.alumnos[0], estado: 'termino' as const, abierta: null }] })))
    try {
      render(<EnVivo grupoId={4} tareaId={9} />)
      await screen.findByText(T.nadie)
      // En el paso anterior sigue plegado.
      expect(pliegue().getAttribute('aria-expanded')).toBe('false')
      act(() => {
        avanzarRecorrido()
      })
      expect(pliegue().getAttribute('aria-expanded')).toBe('true')
      expect(oculto(cuerpoPlegable())).toBe(false)
      expect(document.querySelector('[data-recorrido="grupo-preguntas"]')).not.toBeNull()
      // Lo que toca el docente sigue mandando: plegado a mano, queda plegado aunque la demo señale.
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(pliegue())
      expect(pliegue().getAttribute('aria-expanded')).toBe('false')
    } finally {
      act(() => {
        cerrarRecorrido()
      })
    }
  })
})
