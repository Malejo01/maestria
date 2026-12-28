// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { responderConError, simularSesionVencida, esperarQueSeAsiente } from '@/tests/ayudas/sesion-vencida'

const T = PAGINA_DEL_GRUPO.tareas.masErradas

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const responder = (cuerpo: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 })))

describe('CL3 · PreguntasDeLaTarea', () => {
  it('lista con h4, el conteo en texto y la correcta', async () => {
    responder({ preguntas: [{ indice: 2, consigna: 'Cuánto es 2+2', tema: 'Sumas', erraron: 3, de: 4, correcta: 'B) cuatro' }] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('heading', { level: 4, name: T.titulo })).toBeTruthy()
    expect(screen.getByText(T.cuantos(3, 4))).toBeTruthy()
    expect(screen.getByText('La erraron 3 de 4 en el primer intento')).toBeTruthy()
    expect(screen.getByText(T.correcta('B) cuatro'))).toBeTruthy()
    expect(screen.getByText('Cuánto es 2+2')).toBeTruthy()
    expect(screen.getByText(T.tema('Sumas'))).toBeTruthy()
  })

  it('EQE5 · «¿La clave está mal?» abre la edición de esa pregunta; sin clave vigente o con criterio, no está', async () => {
    const p = { consigna: 'a', tema: null, erraron: 2, de: 2, correcta: 'A)' }
    responder({
      preguntas: [
        { ...p, indice: 2, clave: '40:2' },
        { ...p, indice: 3 },
        { ...p, indice: 4, clave: '40:4', criterio: { tipo: 'aceptadas', textos: ['x'] } },
      ],
    })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    await screen.findByText(T.titulo)
    const enlaces = [...container.querySelectorAll('[data-clave-mal]')]
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual([`/teacher/tareas/40/revisar?volver=${encodeURIComponent('/teacher/grupos/1?pestaña=tareas&tarea=5')}&pregunta=3`])
  })

  it('vacío: su texto', async () => {
    responder({ preguntas: [] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.vacio)).toBeTruthy()
  })

  it('mientras carga no dibuja nada visible (no empuja lo de abajo): solo la región status vacía, ya montada', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(container.textContent).toBe('')
    expect(container.querySelector('section')).toBeNull()
    const region = container.querySelector('[role="status"]')!
    expect(region.className).toContain('empty:sr-only')
    expect(region.childElementCount).toBe(0)
  })

  it('CL6b · la región ya existía antes del error (el mismo nodo) y «Probar de nuevo» limpia el error mientras reintenta', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((_, rechazar) => setTimeout(() => rechazar(new Error('x')), 0))))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const region = container.querySelector('[role="status"]')!
    expect(await screen.findByText(T.error)).toBeTruthy()
    expect(container.querySelector('[role="status"]')).toBe(region)
    expect(region.contains(screen.getByText(T.error))).toBe(true)
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    fireEvent.click(screen.getByRole('button', { name: T.probarDeNuevo }))
    expect(screen.queryByText(T.error)).toBeNull()
    expect(screen.queryByRole('button', { name: T.probarDeNuevo })).toBeNull()
    expect(region.textContent).toBe('')
  })

  it('error: su texto', async () => {
    responderConError(500, { error: 'Se cayó' })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.error)).toBeTruthy()
  })

  it('error: dentro de la sección con su título, región status siempre montada y «Probar de nuevo» repite el pedido', async () => {
    responderConError(500, { error: 'Se cayó' })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('heading', { level: 4, name: T.titulo })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(T.error)
    const boton = screen.getByRole('button', { name: T.probarDeNuevo })
    expect(boton.className).toContain('min-h-11')
    responder({ preguntas: [{ indice: 1, consigna: 'Otra', tema: null, erraron: 2, de: 3, correcta: null }] })
    fireEvent.click(boton)
    expect(await screen.findByText('Otra')).toBeTruthy()
    expect(screen.queryByText(T.error)).toBeNull()
    expect(container.querySelector('[role="status"]')?.textContent).toBe('')
  })

  it('sesión vencida: no pinta el error (ya lo dice la franja global)', async () => {
    const avisada = simularSesionVencida()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    await esperarQueSeAsiente(avisada)
    expect(screen.queryByText(T.error)).toBeNull()
  })

  describe('CM3 · armar un repaso', () => {
    const p = (indice: number, tema: string | null, clave?: string) => ({ indice, consigna: `C${indice}`, tema, erraron: 2, de: 3, correcta: 'A) x', ...(clave ? { clave } : {}) })

    it('el botón es un enlace con (N), lleva a Armar con las claves y los temas, y no pide nada al tocarlo', async () => {
      responder({ preguntas: [p(1, 'Sumas', '12:1'), p(2, 'Sumas', '12:2'), p(3, 'Restas', '12:3')], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      const enlace = await screen.findByRole('link', { name: T.armarRepaso(3) })
      expect(enlace.textContent).toBe('Armar un repaso con estas (3)')
      const q = new URL(enlace.getAttribute('href') as string, 'http://x').searchParams
      expect(q.get('seccion')).toBe('tareas')
      expect(q.get('materia')).toBe('7')
      expect(q.getAll('preguntas')).toEqual(['12:1', '12:2', '12:3'])
      expect(q.getAll('temas')).toEqual(['Sumas', 'Restas'])
      expect((enlace.className)).toContain('min-h-11')
      expect((fetch as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(1)
    })
    it('cuenta solo las que tienen clave', async () => {
      responder({ preguntas: [p(1, 'A', '12:1'), p(2, 'B')], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      expect(await screen.findByRole('link', { name: T.armarRepaso(1) })).toBeTruthy()
    })
    it('no aparece con 0 claves, con repaso null, en el vacío ni en el error', async () => {
      responder({ preguntas: [p(1, 'A')], repaso: { materiaId: 7 } })
      const a = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText('C1')
      expect(screen.queryByRole('link')).toBeNull()
      a.unmount()
      responder({ preguntas: [p(1, 'A', '12:1')], repaso: null })
      const b = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText('C1')
      expect(b.container.querySelector('[data-armar-repaso]')).toBeNull()
      b.unmount()
      responder({ preguntas: [], repaso: { materiaId: 7 } })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText(T.vacio)
      expect(screen.queryByRole('link')).toBeNull()
    })
    it('en el error no hay botón', async () => {
      responderConError(500, { error: 'Se cayó' })
      render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
      await screen.findByText(T.error)
      expect(screen.queryByRole('link')).toBeNull()
    })
  })

  it('CN3 · la incorrecta más elegida va después de «La correcta», en nota y sin nombres; sin masElegida no aparece', async () => {
    responder({ preguntas: [
      { indice: 1, consigna: 'Capital', tema: null, erraron: 4, de: 5, correcta: 'A) Lima', masElegida: { texto: 'París', veces: 3 } },
      { indice: 2, consigna: 'Otra', tema: null, erraron: 2, de: 5, correcta: 'A) X' },
    ] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const linea = await screen.findByText(T.masElegida('París', 3, 4))
    expect(linea.textContent).toBe('Eligieron «París»: 3 de las 4 que se equivocaron')
    const fila = linea.closest('p')!
    expect(fila.className).toContain('nota')
    expect(fila.className).toContain('text-texto')
    expect(fila.querySelector('svg.text-flojo[aria-hidden="true"]')).toBeTruthy()
    expect(screen.getByText(T.correcta('A) Lima')).closest('p')!.querySelector('svg.text-logrado[aria-hidden="true"]')).toBeTruthy()
    const correcta = screen.getByText(T.correcta('A) Lima'))
    expect(correcta.compareDocumentPosition(linea) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelectorAll('[data-mas-elegida]')).toHaveLength(1)
    expect(container.querySelector('p.line-clamp-2')).toBeTruthy()
  })
})

/** EQC14.3: el nombre suma de qué pregunta es, después del texto visible. */
const VER_QUIENES = new RegExp(`^${T.verQuienes} \\(pregunta \\d+\\)$`)

describe('CQ5 · «Ver quiénes la erraron» (D7)', () => {
  it('cada botón dice de qué pregunta es', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ preguntas: [{ indice: 1, consigna: 'Capital', tema: null, erraron: 2, de: 4, correcta: 'A) Lima' }] }))))
    olvidarLecturas()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByRole('button', { name: `${T.verQuienes} (pregunta 2)` })).toBeTruthy()
  })

  const lista = { preguntas: [{ indice: 1, consigna: 'Capital', tema: null, erraron: 2, de: 4, correcta: 'A) Lima' }, { indice: 3, consigna: 'Otra', tema: null, erraron: 1, de: 4, correcta: 'B) x' }] }
  const rutaDe = (i: number) => `/api/teacher/classrooms/1/assignments/5/preguntas/${i}`
  /** fetch que responde la lista a `/preguntas` y los nombres a `/preguntas/<i>`; anota las rutas pedidas. */
  const simular = (nombres: Record<number, unknown> = { 1: ['Bruno', 'Ana'], 3: ['Zoe'] }) => {
    olvidarLecturas()
    const f = vi.fn(async (url: string) => {
      const m = /\/preguntas\/(\d+)$/.exec(String(url))
      return new Response(JSON.stringify(m ? { nombres: nombres[Number(m[1])] } : lista), { status: 200 })
    })
    vi.stubGlobal('fetch', f)
    return f
  }
  const pedidosDeNombres = (f: ReturnType<typeof simular>) => f.mock.calls.map((c) => String(c[0])).filter((u) => /\/preguntas\/\d+$/.test(u))

  it('al montar no pide ningún nombre y el conteo de arriba no cambia', async () => {
    const f = simular()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    expect(await screen.findByText(T.cuantos(2, 4))).toBeTruthy()
    expect(screen.getAllByRole('button', { name: VER_QUIENES })).toHaveLength(2)
    expect(pedidosDeNombres(f)).toEqual([])
    expect(screen.queryByText('Ana')).toBeNull()
  })

  it('el botón mide 44 px, dice aria-expanded y controla la región; al tocar pide una sola vez y muestra los nombres', async () => {
    const f = simular()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const boton = (await screen.findAllByRole('button', { name: VER_QUIENES }))[0]
    expect(boton.className).toContain('min-h-11')
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(boton)
    // CQ7b · (P3-1) Mientras busca sigue diciendo «Ver…» y cerrado; pasa a «Ocultar…» recién con la lista.
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(boton.textContent).toBe(T.verQuienes)
    expect(document.getElementById(boton.getAttribute('aria-controls') as string)).not.toBeNull()
    expect(await screen.findByText('Bruno')).toBeTruthy()
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Ana')).toBeTruthy()
    expect(screen.getByText(T.quienesEtiqueta(2))).toBeTruthy()
    expect(pedidosDeNombres(f)).toEqual([rutaDe(1)])
    expect(boton.textContent).toBe(T.ocultarQuienes)
  })

  it('mientras busca dice «Buscando…»', async () => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn((url: string) => (/\/preguntas\/\d+$/.test(String(url)) ? new Promise(() => {}) : Promise.resolve(new Response(JSON.stringify(lista), { status: 200 })))))
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    fireEvent.click((await screen.findAllByRole('button', { name: VER_QUIENES }))[0])
    expect(await screen.findByText(T.buscandoQuienes)).toBeTruthy()
  })

  it('cerrar oculta y volver a abrir no pide de nuevo', async () => {
    const f = simular()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const boton = (await screen.findAllByRole('button', { name: VER_QUIENES }))[0]
    fireEvent.click(boton)
    await screen.findByText('Bruno')
    fireEvent.click(boton)
    await waitFor(() => expect(screen.queryByText('Bruno')).toBeNull())
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(boton)
    expect(await screen.findByText('Bruno')).toBeTruthy()
    expect(pedidosDeNombres(f)).toEqual([rutaDe(1)])
  })

  it('cada pregunta pide la suya', async () => {
    const f = simular()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const botones = await screen.findAllByRole('button', { name: VER_QUIENES })
    fireEvent.click(botones[1])
    expect(await screen.findByText('Zoe')).toBeTruthy()
    expect(screen.queryByText('Bruno')).toBeNull()
    expect(pedidosDeNombres(f)).toEqual([rutaDe(3)])
  })

  it('si falla, avisa en la región ya montada, deja «Probar de nuevo» y el foco vuelve al botón', async () => {
    olvidarLecturas()
    let falla = true
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (!/\/preguntas\/\d+$/.test(String(url))) return new Response(JSON.stringify(lista), { status: 200 })
      return falla ? new Response(JSON.stringify({ error: 'Se cayó' }), { status: 500 }) : new Response(JSON.stringify({ nombres: ['Ana'] }), { status: 200 })
    }))
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const boton = (await screen.findAllByRole('button', { name: VER_QUIENES }))[0]
    const region = document.getElementById(boton.getAttribute('aria-controls') as string)!
    expect(region.getAttribute('role')).toBe('status')
    fireEvent.click(boton)
    expect(await screen.findByText(T.errorQuienes)).toBeTruthy()
    // CQ7b · (P3-1) Con el error el botón sigue en «Ver…» y cerrado.
    expect(boton.textContent).toBe(T.verQuienes)
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(region.contains(screen.getByText(T.errorQuienes))).toBe(true)
    expect(container.querySelector('[data-quienes-probar-de-nuevo]')).not.toBeNull()
    falla = false
    olvidarLecturas()
    fireEvent.click(container.querySelector('[data-quienes-probar-de-nuevo]') as HTMLElement)
    expect(await screen.findByText('Ana')).toBeTruthy()
    expect(screen.queryByText(T.errorQuienes)).toBeNull()
    expect(container.querySelector('[data-quienes-probar-de-nuevo]')).toBeNull()
    await vaciarPromesas()
    expect(document.activeElement).toBe(boton)
  })

  it('CQ7b · (P2-4, P3-2) la región viva lleva solo la frase; la lista va afuera, en columnas, sin scroll', async () => {
    simular()
    render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    const boton = (await screen.findAllByRole('button', { name: VER_QUIENES }))[0]
    fireEvent.click(boton)
    await screen.findByText('Bruno')
    const [idRegion, idLista] = (boton.getAttribute('aria-controls') as string).split(' ')
    const region = document.getElementById(idRegion)!
    expect(region.textContent).toBe(T.quienesEtiqueta(2))
    expect(region.getAttribute('aria-busy')).toBe('false')
    expect(region.querySelector('li')).toBeNull()
    const lista = screen.getByText('Bruno').closest('ul')!
    expect(lista.id).toBe(idLista)
    expect(region.contains(lista)).toBe(false)
    expect(lista.className).toContain('sm:columns-2')
    expect(lista.className).toContain('lg:columns-3')
    expect(lista.className).toContain('gap-x-6')
    expect(lista.className).not.toMatch(/max-h|overflow/)
    for (const li of lista.querySelectorAll('li')) expect(li.className).toContain('break-inside-avoid')
  })
})

describe('CR3 · cómo respondieron', () => {
  const pregunta = {
    indice: 0, consigna: 'Cuánto es 2+2', tema: null, erraron: 3, de: 5, correcta: 'A) cuatro',
    porOpcion: [
      { texto: 'cuatro', veces: 2, correcta: true },
      { texto: 'tres', veces: 2, correcta: false },
      { texto: 'cinco', veces: 1, correcta: false },
      { texto: 'seis', veces: 0, correcta: false },
    ],
  }

  it('abre y cierra sin pedir nada, con una fila por opción, «N de M» en texto, correcta con palabra y barras ocultas', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ preguntas: [pregunta] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={77} />)
    const boton = await screen.findByRole('button', { name: T.comoRespondieronDe(1) })
    expect(boton.className).toContain('min-h-11')
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelectorAll('[data-opcion]')).toHaveLength(0)
    const pedidos = fetchMock.mock.calls.length
    fireEvent.click(boton)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(boton.getAttribute('aria-controls')!)).toBeTruthy()
    const filas = container.querySelectorAll('[data-opcion]')
    expect(filas).toHaveLength(4)
    expect(screen.getAllByText(T.deCuantos(2, 5))).toHaveLength(2)
    expect(screen.getByText(T.deCuantos(0, 5))).toBeTruthy()
    expect(container.querySelectorAll('[data-opcion-correcta]')).toHaveLength(1)
    expect(container.querySelector('[data-opcion-correcta]')!.textContent).toContain(T.correctaOpcion)
    expect(container.querySelector('[data-opcion-correcta] svg')).toBeTruthy()
    expect(container.querySelectorAll('[data-opcion] [aria-hidden="true"]:not(svg)').length).toBeGreaterThanOrEqual(4)
    fireEvent.click(boton)
    await vaciarPromesas()
    expect(container.querySelectorAll('[data-opcion]')).toHaveLength(0)
    expect(document.activeElement === boton || document.activeElement === document.body).toBe(true)
    expect(fetchMock.mock.calls.length).toBe(pedidos)
  })

  it('CP6 · data-acciones es de la fila y data-como-respondieron no abarca los dos botones', async () => {
    responder({ preguntas: [pregunta] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={79} />)
    await screen.findByRole('button', { name: T.comoRespondieronDe(1) })
    expect(container.querySelectorAll('[data-acciones] button')).toHaveLength(2)
    expect(container.querySelectorAll('[data-como-respondieron] button')).toHaveLength(0)
    expect(container.querySelectorAll('[data-quienes-erraron] button')).toHaveLength(0)
  })

  it('CP6 · el singular de deCuantos', () => {
    expect(T.deCuantos(1, 1)).toBe('1 de 1 alumno')
  })

  it('con sinLeer, la última fila lo dice', async () => {
    responder({ preguntas: [{ ...pregunta, sinLeer: 1 }] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={78} />)
    fireEvent.click(await screen.findByRole('button', { name: T.comoRespondieronDe(1) }))
    expect(screen.getByText(T.sinLeer(1))).toBeTruthy()
  })

  it('sin porOpcion no hay botón, y «Ver quiénes la erraron» sigue', async () => {
    const { porOpcion: _ignorada, ...sin } = pregunta
    responder({ preguntas: [sin] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={79} />)
    expect(await screen.findByRole('button', { name: VER_QUIENES })).toBeTruthy()
    await vaciarPromesas()
    expect(screen.queryByRole('button', { name: T.comoRespondieronDe(1) })).toBeNull()
  })

  it('con porOpcion, los dos botones conviven y el de cómo respondieron va primero', async () => {
    responder({ preguntas: [pregunta] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={80} />)
    const como = await screen.findByRole('button', { name: T.comoRespondieronDe(1) })
    const quienes = screen.getByRole('button', { name: VER_QUIENES })
    expect(como.compareDocumentPosition(quienes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('CR6a · los dos botones son hermanos en una misma fila y las listas quedan debajo', async () => {
    responder({ preguntas: [pregunta] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={81} />)
    const como = await screen.findByRole('button', { name: T.comoRespondieronDe(1) })
    const quienes = screen.getByRole('button', { name: VER_QUIENES })
    expect(como.parentElement).toBe(quienes.parentElement)
    expect(como.parentElement!.className).toContain('flex-wrap')
    fireEvent.click(como)
    const fila = como.parentElement!
    const lista = container.querySelector('[data-opcion]')!.closest('ul')!
    expect(fila.contains(lista)).toBe(false)
    expect(como.getAttribute('aria-controls')).toBeTruthy()
    expect(document.getElementById(como.getAttribute('aria-controls')!)!.contains(lista)).toBe(true)
  })

  it('CR6a · con la lista abierta no está la línea «Eligieron» y al cerrar vuelve; un solo denominador y la nota que lo explica', async () => {
    responder({ preguntas: [{ ...pregunta, masElegida: { texto: 'tres', veces: 2 } }] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={82} />)
    const boton = await screen.findByRole('button', { name: T.comoRespondieronDe(1) })
    expect(container.querySelector('[data-mas-elegida]')).toBeTruthy()
    fireEvent.click(boton)
    expect(container.querySelector('[data-mas-elegida]')).toBeNull()
    expect(screen.getByText(T.comoRespondieronNota(5))).toBeTruthy()
    expect(screen.getAllByText('2 de 5 alumnos').length).toBe(2)
    expect(screen.getByText('1 de 5 alumnos')).toBeTruthy()
    fireEvent.click(boton)
    expect(container.querySelector('[data-mas-elegida]')).toBeTruthy()
  })

  it('CR6a · la pista de la barra lleva borde y el conteo va a la derecha del texto de la opción', async () => {
    responder({ preguntas: [pregunta] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={83} />)
    fireEvent.click(await screen.findByRole('button', { name: T.comoRespondieronDe(1) }))
    const fila = container.querySelector('[data-opcion]')!
    expect(fila.querySelector('[aria-hidden="true"].ring-1.ring-borde')).toBeTruthy()
    const encabezado = fila.firstElementChild as HTMLElement
    expect(encabezado.className).toContain('justify-between')
    expect(encabezado.lastElementChild!.className).toContain('shrink-0')
  })
})

describe('CS6 · datos largos en «Ver cómo respondieron»', () => {
  const larga = `Opcion larga ${'Revolucion'.repeat(10)} y mas texto hasta pasar los 120 caracteres de una opcion`
  const pregunta = {
    indice: 0, consigna: 'Consigna ' + 'larga'.repeat(40), tema: null, erraron: 1, de: 2, correcta: null,
    porOpcion: [
      { texto: larga, veces: 1, correcta: true },
      { texto: 'corta', veces: 1, correcta: false },
    ],
  }

  it('la opción se dibuja entera, sin recorte ni «…», a dos renglones como máximo y partiendo palabras', async () => {
    expect(larga.length).toBeGreaterThan(80)
    responder({ preguntas: [pregunta] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={91} />)
    fireEvent.click(await screen.findByRole('button', { name: T.comoRespondieronDe(1) }))
    const texto = container.querySelector('[data-opcion] span[title]') as HTMLElement
    expect(texto.textContent).toBe(larga)
    expect(texto.textContent).not.toContain('…')
    expect(texto.className).toContain('line-clamp-2')
    expect(texto.className).toContain('break-words')
    expect(texto.className).not.toContain('truncate')
    // El renglón deja achicar al texto en lugar de ensanchar la pantalla.
    expect((texto.parentElement as HTMLElement).className).toContain('min-w-0')
  })

  it('la consigna larga está entera en el DOM, a dos renglones y con palabras partidas', async () => {
    responder({ preguntas: [pregunta] })
    render(<PreguntasDeLaTarea grupoId={1} tareaId={92} />)
    const consigna = await screen.findByText(pregunta.consigna)
    expect(consigna.className).toContain('line-clamp-2')
    expect(consigna.className).toContain('break-words')
  })
})

describe('EQB33.2 · criterio en lugar de «Correcta»', () => {
  const base = { indice: 0, consigna: 'Explicá', tema: null, erraron: 2, de: 3, correcta: '' }

  it('muestra los criterios o lo que se acepta, y nunca «Correcta:»', async () => {
    olvidarLecturas()
    responder({ preguntas: [
      { ...base, criterio: { tipo: 'rubrica', textos: ['Claridad', 'Ejemplos'] } },
      { ...base, indice: 1, criterio: { tipo: 'aceptadas', textos: ['París', 'paris'] } },
      { ...base, indice: 2 },
    ] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={77} />)
    expect(await screen.findByText('Se corrige con: Claridad · Ejemplos')).toBeTruthy()
    expect(screen.getByText('Se acepta: París / paris')).toBeTruthy()
    expect(container.textContent).not.toContain('Correcta')
  })
})

describe('EQD6.1 · fórmulas y repaso', () => {
  const pregunta = { indice: 0, consigna: 'Cuánto es $\\frac{1}{2}$', tema: 'Fracciones', erraron: 3, de: 4, correcta: 'A) $\\frac{5}{6}$', clave: '7:0', masElegida: { texto: '$\\frac{2}{5}$', veces: 3 }, porOpcion: [{ texto: '$\\frac{5}{6}$', veces: 1, correcta: true }] }

  it('la consigna, la correcta, la más elegida y las opciones se dibujan', async () => {
    responder({ preguntas: [pregunta] })
    const { container } = render(<PreguntasDeLaTarea grupoId={1} tareaId={5} />)
    await screen.findByText(T.cuantos(3, 4))
    await waitFor(() => expect(container.querySelectorAll('.katex').length).toBe(3))
    fireEvent.click(screen.getByRole('button', { name: T.comoRespondieronDe(1) }))
    await waitFor(() => expect(container.querySelector('[data-opcion] .katex')).not.toBeNull())
  })

  it('el repaso lleva el curso en la dirección y avisa arriba cuántas se erraron mucho', async () => {
    responder({ preguntas: [pregunta, { ...pregunta, indice: 1, erraron: 1, clave: '7:1' }], repaso: { materiaId: 9 } })
    const alCargar = vi.fn()
    render(<PreguntasDeLaTarea grupoId={12} tareaId={5} alCargar={alCargar} />)
    const enlace = await screen.findByRole('link', { name: T.armarRepaso(2) })
    const q = new URL(enlace.getAttribute('href')!, 'http://x').searchParams
    expect(q.get('grupo')).toBe('12')
    expect(q.getAll('preguntas')).toEqual(['7:0', '7:1'])
    await waitFor(() => expect(alCargar).toHaveBeenLastCalledWith({ erradas: 1, repaso: enlace.getAttribute('href') }))
  })
})
