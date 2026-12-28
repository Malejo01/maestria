// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TrabajoPractico } from './trabajo-practico'
import { AUTODIDACTA, TRABAJO_PRACTICO as T } from '@/lib/textos'
import { MINIMO_PALABRAS } from '@/lib/borrador-tp'

// CM1: el componente guarda el borrador con el id de quien mira; acá no hay sesión que consultar (y el pedido de `/api/student/viewer` ensuciaría la cuenta de `fetch`).
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => null }))

const consigna = (id: string, tema: string) => ({ id, tema, tipo: 'explicar', enunciado: `Explicá ${tema} con tus palabras.`, guia: 'g', criterios: ['Define el concepto', 'Da un ejemplo'] })
const consignas = [consigna('c1', 'Fracciones'), consigna('c2', 'Proporcionalidad')]
const correcciones = [
  { consignaId: 'c1', tema: 'Fracciones', nivel: 'logrado', bien: 'Definiste bien.', falto: 'Nada importante.', sugerencia: 'Probá con otro ejemplo.' },
  { consignaId: 'c2', tema: 'Proporcionalidad', nivel: 'inicial', bien: 'Intentaste.', falto: 'La constante.', sugerencia: 'Repasá la constante.' },
]
const largo = 'Una respuesta escrita con bastante detalle.'

let alTerminar: ReturnType<typeof vi.fn<() => void>>
beforeEach(() => {
  alTerminar = vi.fn<() => void>()
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** C489 · El dispositivo sin conexión al pedir: el pedido no sale. */
const sinConexionAlPedir = () => vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)

function simular(corregir: () => Response | Promise<Response> = () => Response.json({ correcciones, porTema: [] })) {
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    const { accion } = JSON.parse(String(init?.body))
    return accion === 'generar' ? Response.json({ consignas, firma: 'f1', emitidoEn: 123 }) : corregir()
  })
  vi.stubGlobal('fetch', f)
  return f
}

describe('BI3 · TrabajoPractico', () => {
  it('pide las consignas una sola vez y muestra un campo por consigna', async () => {
    const f = simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones', 'Proporcionalidad']} alTerminar={alTerminar} />)
    expect(document.querySelector('[data-aviso-armando]')?.textContent).toContain(T.armando)
    await screen.findAllByRole('textbox', { hidden: true })
    expect(screen.getAllByRole('textbox', { hidden: true })).toHaveLength(2)
    expect(new Set(screen.getAllByRole('textbox', { hidden: true }).map((t) => t.getAttribute('aria-label'))).size).toBe(2)
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({ accion: 'generar', temas: ['Fracciones', 'Proporcionalidad'] })
  })

  it('«Entregar» no entrega hasta que haya una respuesta por consigna: marca las que faltan y mueve el foco a la primera', async () => {
    const f = simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    const entregar = screen.getByRole('button', { name: T.entregar }) as HTMLButtonElement
    expect(entregar.disabled).toBe(false)
    fireEvent.change(campos[0], { target: { value: largo } })
    fireEvent.click(entregar)
    // Falta la 2: se muestra esa consigna, con el foco en su campo, y no se pidió corregir.
    await waitFor(() => expect(document.activeElement).toBe(campos[1]))
    expect(document.querySelector('[data-faltan]')?.textContent).toBe(T.faltanConsignas([2]))
    expect(screen.getByRole('button', { name: T.pestanaConEstado(2, T.faltaEnPestana) }).getAttribute('aria-current')).toBe('step')
    expect(f).toHaveBeenCalledTimes(1)
    fireEvent.change(campos[1], { target: { value: largo } })
    fireEvent.click(entregar)
    await screen.findByText(T.devolucionTitulo)
    expect(f.mock.calls.filter((c) => String((c[1] as RequestInit | undefined)?.body).includes('"corregir"'))).toHaveLength(1)
  })

  it('mientras corrige avisa con role=status y después muestra la devolución sin nota', async () => {
    let soltar!: () => void
    simular(() => new Promise((ok) => (soltar = () => ok(Response.json({ correcciones, porTema: [] })))))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await waitFor(() => expect(document.querySelector('[data-aviso-corrigiendo]')?.textContent).toContain(T.corrigiendo))
    soltar()
    const h = await screen.findByText(T.devolucionTitulo)
    await waitFor(() => expect(document.activeElement).toBe(h))
    expect(screen.getByText(T.nivelDe('Logrado'))).toBeTruthy()
    expect(screen.getByText(T.nivelDe('Inicial'))).toBeTruthy()
    expect(screen.getByText('Definiste bien.')).toBeTruthy()
    expect(screen.getByText('La constante.')).toBeTruthy()
    expect(screen.getByText('Repasá la constante.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\b\d+(,\d)?\s*\/\s*10\b/)
    fireEvent.click(screen.getByRole('button', { name: T.volver }))
    expect(alTerminar).toHaveBeenCalledTimes(1)
  })

  it('si la corrección falla, avisa y conserva lo escrito', async () => {
    simular(() => Response.json({ error: T.noSePudoCorregir }, { status: 502 }))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    const alerta = await screen.findByRole('alert')
    // El foco se mueve en un efecto posterior al render: con la máquina cargada no es instantáneo.
    await waitFor(() => expect(document.activeElement).toBe(alerta))
    expect((screen.getAllByRole('textbox', { hidden: true })[0] as HTMLTextAreaElement).value).toBe(largo)
    expect((screen.getByRole('button', { name: T.entregar }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('si no se pueden armar las consignas (por ejemplo, sin pase), muestra el motivo y deja volver', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Ya usaste lo gratis de esta materia.', codigo: 'pase' }, { status: 402 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect((await screen.findByRole('alert')).textContent).toContain('Ya usaste lo gratis')
    // C485 · Un solo «Volver a la materia» (el de arriba). C489 · Con un 402 no hay reintento.
    expect(screen.queryByRole('button', { name: T.probarDeNuevo })).toBeNull()
    const volver = screen.getByRole('button', { name: T.volverALaMateria }) as HTMLButtonElement
    await waitFor(() => expect(volver.disabled).toBe(false))
    fireEvent.click(volver)
    expect(alTerminar).toHaveBeenCalled()
  })
})

describe('C485 · reintentar cuando falló el armado', () => {
  const generaciones = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => JSON.parse(String((c[1] as RequestInit).body)).accion === 'generar')

  it('«Probar de nuevo» vuelve a pedir las consignas con los mismos temas y abre el trabajo, con el foco en el título', async () => {
    sinConexionAlPedir()
    const f = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(Response.json({ consignas, firma: 'f1', emitidoEn: 123 }))
    vi.stubGlobal('fetch', f)
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} tipoDeTrabajo="caso" alTerminar={alTerminar} />)
    const boton = await screen.findByRole('button', { name: T.probarDeNuevo })
    fireEvent.click(boton)
    fireEvent.click(boton)
    const titulo = await screen.findByRole('heading', { name: T.titulo })
    await waitFor(() => expect(document.activeElement).toBe(titulo))
    const pedidos = generaciones(f)
    expect(pedidos).toHaveLength(2)
    expect((pedidos[1][1] as RequestInit).body).toBe((pedidos[0][1] as RequestInit).body)
  })

  it('si vuelve a fallar, avisa de nuevo y el foco va al aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: T.noSePudoArmar }, { status: 409 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    fireEvent.click(await screen.findByRole('button', { name: T.probarDeNuevo }))
    const alerta = await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(alerta))
    expect(screen.getAllByRole('button', { name: T.volverALaMateria })).toHaveLength(1)
  })
})

describe('C489 · «Probar de nuevo» solo cuando seguro que no se cobró', () => {
  async function fallaAlArmar(respuesta: () => Promise<Response>) {
    const f = vi.fn(respuesta)
    vi.stubGlobal('fetch', f)
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findByRole('heading', { name: T.errorTitulo })
    return f
  }
  const reintentar = () => screen.queryByRole('button', { name: T.probarDeNuevo })
  const cortada = () => Promise.reject(new TypeError('Failed to fetch'))
  const contesta = (cuerpo: object, status: number) => () => Promise.resolve(Response.json(cuerpo, { status }))

  it('el pedido no salió (sin conexión al empezar): se ofrece', async () => {
    sinConexionAlPedir()
    await fallaAlArmar(cortada)
    expect(reintentar()).toBeTruthy()
  })

  it.each([
    [409, { error: T.noSePudoArmar }],
    [429, { error: 'Llegaste al tope de hoy.' }],
    [500, { error: T.noSePudoArmar }],
    [504, {}],
  ])('el servidor contestó %i: se ofrece', async (status, cuerpo) => {
    await fallaAlArmar(contesta(cuerpo, status))
    expect(reintentar()).toBeTruthy()
  })

  it('la red se cortó con el pedido en vuelo: solo el aviso y «Volver a la materia»', async () => {
    await fallaAlArmar(cortada)
    expect(screen.getByRole('alert').textContent).toBe(AUTODIDACTA.sinRed)
    expect(reintentar()).toBeNull()
    expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: T.volverALaMateria })])
  })

  it('llegó el 200 pero el cuerpo se cortó (ya se contó): no se ofrece', async () => {
    await fallaAlArmar(() => Promise.resolve(new Response('{"consig', { status: 200 })))
    expect(reintentar()).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe(T.noSePudoArmar)
  })

  it.each([
    ['el pase', { error: AUTODIDACTA.paseNecesario, codigo: 'pase', pase: true }],
    ['el tope del básico', { error: AUTODIDACTA.topeDelBasico.trabajoPractico, codigo: 'pase', motivo: 'tope_basico' }],
  ])('402 por %s: sin reintento', async (_n, cuerpo) => {
    await fallaAlArmar(contesta(cuerpo, 402))
    expect(screen.getByRole('alert').textContent).toBe(cuerpo.error)
    expect(reintentar()).toBeNull()
  })

  it.each([
    ['la sesión vencida', { error: 'sesion_vencida' }],
    ['el pedido sin nadie adentro', { error: T.necesitasEntrar }],
  ])('401 por %s: sin reintento', async (_n, cuerpo) => {
    await fallaAlArmar(contesta(cuerpo, 401))
    expect(reintentar()).toBeNull()
  })
})

describe('C488 · una sola frase sin red', () => {
  it('al armar, la misma del cuestionario', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect((await screen.findByRole('alert')).textContent).toBe(AUTODIDACTA.sinRed)
  })

  it('al corregir, también', async () => {
    simular(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    expect((await screen.findByRole('alert')).textContent).toBe(AUTODIDACTA.sinRed)
  })
})

describe('BK6 · TrabajoPractico con la sesión vencida', () => {
  it('si venció al armar las consignas, no pinta un segundo alerta y deja volver', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'sesion_vencida' }, { status: 401 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect(await screen.findByRole('heading', { name: T.errorTitulo })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: T.volverALaMateria }).length).toBe(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('BK5d · la devolución, resumida y plegada', () => {
  async function conDevolucion() {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones', 'Proporcionalidad']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await screen.findByText(T.devolucionTitulo)
  }

  it('el resumen cuenta los niveles que hay, y está antes que las consignas, con el siguiente paso a la vista', async () => {
    await conDevolucion()
    const resumen = document.querySelector('[data-resumen-del-tp]') as HTMLElement
    expect(resumen.textContent).toBe('1 Logrado · 1 Inicial')
    const primeraConsigna = document.querySelector('[data-consigna]') as HTMLElement
    const volver = screen.getByRole('button', { name: T.volver })
    expect(resumen.compareDocumentPosition(volver) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(volver.compareDocumentPosition(primeraConsigna) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\b\d+(,\d)?\s*\/\s*10\b/)
  })

  it('cada consigna va plegada detrás de «Ver la consigna» y el nivel es una etiqueta', async () => {
    await conDevolucion()
    const articulos = document.querySelectorAll<HTMLElement>('[data-consigna]')
    expect(articulos).toHaveLength(2)
    for (const a of articulos) {
      const detalle = a.querySelector('details') as HTMLDetailsElement
      expect(detalle.open).toBe(false)
      expect(detalle.querySelector('summary')?.textContent).toBe(T.verLaConsigna)
      expect(detalle.textContent).toContain('con tus palabras')
      // El nivel está fuera del plegado, en su etiqueta.
      expect(detalle.contains(screen.getByText(T.nivelDe('Logrado')))).toBe(false)
    }
    const enunciado = screen.getByText('Explicá Fracciones con tus palabras.')
    expect(enunciado.closest('details')?.open).toBe(false)
    fireEvent.click(articulos[0].querySelector('summary')!)
    expect(enunciado.closest('details')?.open).toBe(true)
  })

  it('si ninguna corrección coincide con una consigna, no se dibuja el resumen vacío', async () => {
    simular(() => Response.json({ correcciones: [{ consignaId: 'otra', tema: 'X', nivel: 'logrado', bien: '', falto: '', sugerencia: '' }], porTema: [] }))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await screen.findByText(T.devolucionTitulo)
    expect(document.querySelector('[data-resumen-del-tp]')).toBeNull()
  })

  it('resumen en la lib de textos: sólo los niveles que hay, en orden', () => {
    expect(T.resumen({ logrado: 1, en_proceso: 2, inicial: 1 })).toBe('1 Logrado · 2 En proceso · 1 Inicial')
    expect(T.resumen({ logrado: 0, en_proceso: 3, inicial: 0 })).toBe('3 En proceso')
  })

  it('LS118c · «armando» y «corrigiendo» entran a una región viva que ya estaba montada', async () => {
    // Primer dibujo (el del servidor, sin efectos): la región existe y está vacía.
    const html = renderToStaticMarkup(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect(html).toContain('role="status"')
    expect(html).not.toContain(T.armando)

    let soltar!: () => void
    simular(() => new Promise((ok) => (soltar = () => ok(Response.json({ correcciones, porTema: [] })))))
    const { container } = render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    expect(container.querySelector('[data-aviso-armando]')?.textContent).toContain(T.armando)
    const campos = await screen.findAllByRole('textbox', { hidden: true })

    const region = container.querySelector('[data-aviso-corrigiendo]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // LS118c2 · Vacía, la región no ocupa lugar (sale del flujo) y no es el último hijo: en un `space-y` sumaría su margen.
    expect(region.className).toContain('empty:sr-only')
    expect(region.nextElementSibling).not.toBeNull()
    expect(screen.queryByText(T.corrigiendo)).toBeNull()
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await waitFor(() => expect(region.textContent).toContain(T.corrigiendo))
    expect(container.querySelector('[data-aviso-corrigiendo]')).toBe(region)
    soltar()
    await screen.findByText(T.devolucionTitulo)
  })
})

describe('BV10 · «Volver a la materia» y contenedor angosto', () => {
  const volver = () => screen.getByRole('button', { name: T.volverALaMateria }) as HTMLButtonElement

  it('arriba hay un botón dentro del contenedor angosto; mientras arma las consignas está deshabilitado', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const contenedor = document.querySelector('[data-trabajo-practico]')
    expect(contenedor?.className).toContain('max-w-xl')
    expect(contenedor?.contains(volver())).toBe(true)
    expect(volver().disabled).toBe(true)
    await screen.findAllByRole('textbox', { hidden: true })
    await waitFor(() => expect(volver().disabled).toBe(false))
  })

  it('sin nada escrito, sale directo (y guarda el trabajo recién armado: ya contó una práctica)', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findAllByRole('textbox', { hidden: true })
    // El botón se habilita cuando el contenido avisa que terminó de cargar (en un efecto): esperarlo, si no el clic cae deshabilitado.
    await waitFor(() => expect(volver().disabled).toBe(false))
    fireEvent.click(volver())
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('CQ3: con texto escrito sale sin diálogo (no se pierde nada: el borrador se guarda)', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campo = (await screen.findAllByRole('textbox', { hidden: true }))[0] as HTMLTextAreaElement
    fireEvent.change(campo, { target: { value: largo } })
    await waitFor(() => expect(volver().disabled).toBe(false))
    fireEvent.click(volver())
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('CQ7a · el TP: aviso de error, espera arriba y autoguardado', () => {
  it('P1-1 · la etapa de error suma un título, el aviso lleva scroll-mt-24 y el botón dice «Volver a la materia»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Ya usaste lo gratis de esta materia.' }, { status: 402 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.className).toContain('scroll-mt-24')
    expect(screen.getByRole('heading', { name: T.errorTitulo })).toBeTruthy()
    // C485 · Queda solo el de arriba.
    const volver = screen.getByRole('button', { name: T.volverALaMateria }) as HTMLButtonElement
    await waitFor(() => expect(volver.disabled).toBe(false))
    fireEvent.click(volver)
    expect(alTerminar).toHaveBeenCalledTimes(1)
  })

  it('P1-2 · «Corrigiendo…» sale arriba, antes de las consignas, y la sección queda aria-busy mientras corrige', async () => {
    let soltar!: () => void
    simular(() => new Promise((ok) => (soltar = () => ok(Response.json({ correcciones, porTema: [] })))))
    const { container } = render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    const seccion = container.querySelector('section[aria-labelledby="tp-titulo"]') as HTMLElement
    expect(seccion.getAttribute('aria-busy')).toBe('false')
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    const region = container.querySelector('[data-aviso-corrigiendo]') as HTMLElement
    await waitFor(() => expect(region.textContent).toContain('Corrigiendo'))
    expect(seccion.getAttribute('aria-busy')).toBe('true')
    // Arriba: la región viene antes que cualquier campo de respuesta.
    expect(region.compareDocumentPosition(campos[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    soltar()
    await screen.findByText(T.devolucionTitulo)
  })

  it('P2-2 · el aviso de autoguardado lleva mt-2 y text-texto, no text-texto-suave', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const aviso = await screen.findByTestId('tp-autoguardado')
    expect(aviso.className).toContain('mt-2')
    expect(aviso.className).toContain('text-texto')
    expect(aviso.className).not.toContain('text-texto-suave')
  })
})

describe('BW5 · el trabajo por consignas', () => {
  const botonDe = (n: number, estado: string) => screen.getByRole('button', { name: T.pestanaConEstado(n, estado) })

  it('navega entre consignas con estado por consigna, aria-current y Anterior/Siguiente', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    expect(botonDe(1, T.estado.sinEmpezar).getAttribute('aria-current')).toBe('step')
    expect(botonDe(2, T.estado.sinEmpezar).getAttribute('aria-current')).toBeNull()
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    fireEvent.change(campos[0], { target: { value: 'corta' } })
    expect(botonDe(1, T.estado.empezada)).toBeTruthy()
    fireEvent.change(campos[0], { target: { value: largo } })
    expect(botonDe(1, T.estado.lista)).toBeTruthy()
    expect((screen.getByRole('button', { name: T.anterior }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: T.siguiente }))
    expect(botonDe(2, T.estado.sinEmpezar).getAttribute('aria-current')).toBe('step')
    expect(screen.getAllByRole('textbox')[0]).toBe(campos[1])
    expect((screen.getByRole('button', { name: T.siguiente }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(botonDe(1, T.estado.lista))
    expect(screen.getAllByRole('textbox')[0]).toBe(campos[0])
  })

  it('muestra el mínimo y cuánto lleva en cada consigna', async () => {
    simular()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    const minimos = () => Array.from(document.querySelectorAll('[data-minimo]')).map((e) => e.textContent)
    expect(minimos()).toEqual([T.minimo(MINIMO_PALABRAS, 0), T.minimo(MINIMO_PALABRAS, 0)])
    fireEvent.change(campos[0], { target: { value: 'solo tres palabras' } })
    expect(minimos()[0]).toBe(T.minimo(MINIMO_PALABRAS, 3))
  })

  it('«Guardar borrador» guarda en el navegador y lo dice; al volver a abrir se sigue donde estaba, sin armar otra vez', async () => {
    const f = simular()
    const { unmount } = render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    expect(document.querySelector('[data-guardado]')?.textContent).toBe('')
    fireEvent.change(campos[0], { target: { value: largo } })
    fireEvent.click(screen.getByRole('button', { name: T.guardarBorrador }))
    expect(document.querySelector('[data-guardado]')?.textContent).toBe(T.guardadoRecien)
    unmount()
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findByText(T.borradorRecuperado)
    expect((screen.getAllByRole('textbox', { hidden: true })[0] as HTMLTextAreaElement).value).toBe(largo)
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('otra materia no usa ese borrador, y entregar bien lo borra', async () => {
    simular()
    const { unmount } = render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.guardarBorrador }))
    expect(window.localStorage.length).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    await screen.findByText(T.devolucionTitulo)
    expect(window.localStorage.length).toBe(0)
    unmount()
    render(<TrabajoPractico materia={{ id: 8 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findAllByRole('textbox', { hidden: true })
    expect(screen.queryByText(T.borradorRecuperado)).toBeNull()
  })
})

describe('DD1 · el TP tiene un h1 en cada etapa', () => {
  it('consignas, error y devolución dibujan exactamente un h1 con su texto', async () => {
    simular()
    const a = render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    const campos = await screen.findAllByRole('textbox', { hidden: true })
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual([T.titulo])
    campos.forEach((c) => fireEvent.change(c, { target: { value: largo } }))
    fireEvent.click(screen.getByRole('button', { name: T.entregar }))
    const h = await screen.findByRole('heading', { level: 1, name: T.devolucionTitulo })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(h))
    a.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Ya usaste lo gratis de esta materia.' }, { status: 402 })))
    render(<TrabajoPractico materia={{ id: 7 }} temas={['Fracciones']} alTerminar={alTerminar} />)
    await screen.findByRole('alert')
    expect(screen.getAllByRole('heading', { level: 1 }).map((x) => x.textContent)).toEqual([T.errorTitulo])
  })
})
