// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { pedirJson, startQuiz, repasarHoy } = vi.hoisted(() => ({ pedirJson: vi.fn(), startQuiz: vi.fn(), repasarHoy: vi.fn() }))
vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz, setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({
  RepasarHoy: (props: { nivel?: string }) => {
    repasarHoy(props)
    return null
  },
}))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: ({ examenVencido }: { examenVencido?: boolean }) => <div data-testid="pase" data-examen-vencido={String(Boolean(examenVencido))} /> }))
// BR3/BR4: «Compartir con tu profe» y la encuesta hacen sus propios GET al montar (con `pedirJson`); acá se prueba la página, no ellos
// (tienen sus tests). Se reemplazan por marcas para que no consuman las respuestas que cada test prepara para la materia.
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: ({ materiaId }: { materiaId: number }) => <div data-testid="compartir" data-materia={materiaId} /> }))
// BZ2: la casilla del curso también pide su GET al montar; tiene su propio test.
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar-de-la-tarjeta-del-curso', CompartirConElDocente: ({ materiaId }: { materiaId: number }) => <div data-testid="compartir-curso" data-materia={materiaId} /> }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: ({ materiaId, momento }: { materiaId: number; momento: string }) => <div data-testid={`encuesta-${momento}`} data-materia={materiaId} /> }))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { AUTODIDACTA as T, CARGA_FALLIDA, NO_ENCONTRADA } from '@/lib/textos'

// BW2: el botón de «Elegí qué practicar» dice cuántas preguntas genera («Generar 10 preguntas»), ya no «Empezar».
const GENERAR = /^Generar \d+ preguntas?$/

const materia = (nivel: string) => ({
  id: 57,
  nombre: 'Didáctica de la Matemática',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null,
  nivel,
  hizoDiagnostico: false,
  practicas: 0,
  estados: [],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } },
  precioPase: 6000,
})

beforeEach(() => {
  pedirJson.mockReset()
  startQuiz.mockReset()
  repasarHoy.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/autodidacta/[id] · BI4: el nivel real de la materia', () => {
  it('genera con el nivel de la materia, no con «Superior» fijo', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Secundario') })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).nivel).toBe('Secundario')
    expect(startQuiz.mock.calls[0][0].nivel).toBe('Secundario')
  })

  it('«Repasar hoy» recibe el nivel de la materia', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Primario'), hizoDiagnostico: true } })
    render(<MateriaAutodidactaPage />)
    await waitFor(() => expect(repasarHoy).toHaveBeenCalled())
    expect(repasarHoy.mock.calls[0][0].nivel).toBe('Primario')
  })

  it('BR3/BR4: monta «Compartir con tu profe» y, con 2 prácticas hechas, la encuesta de la 2.ª práctica (no la del examen)', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), hizoDiagnostico: true, practicas: 2 } })
    render(<MateriaAutodidactaPage />)
    expect((await screen.findByTestId('compartir')).getAttribute('data-materia')).toBe('57')
    // BZ2: y la casilla del curso (se dibuja sola solo si la materia está en uno).
    expect(screen.getByTestId('compartir-curso').getAttribute('data-materia')).toBe('57')
    expect(screen.getByTestId('encuesta-segunda_practica')).toBeTruthy()
    expect(screen.queryByTestId('encuesta-post_examen')).toBeNull()
  })

  it('BR4: con menos de 2 prácticas no monta la encuesta', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), hizoDiagnostico: true, practicas: 1 } })
    render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    expect(screen.queryByTestId('encuesta-segunda_practica')).toBeNull()
  })

  it('en el pase se usa el bloque del pase con código', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByTestId('pase')).toBeTruthy()
  })
})

describe('/autodidacta/[id] · LS22: un fallo de generación no vacía la pantalla', () => {
  const conTope = () => ({ ok: false, status: 429, json: async () => ({ error: 'Llegaste al límite de 30 usos de IA por ahora.', rateLimited: true, retryAfterSeconds: 7200 }) })

  // BX1: el diagnóstico no tiene «nada abajo para repasar» → otro texto (probado en BX1). Acá, una materia con algo hecho.
  const conAlgoHecho = () => ({ ...materia('Superior'), hizoDiagnostico: true, practicas: 1 })
  const practicar = async () => {
    fireEvent.click(await screen.findByRole('checkbox', { name: /Unidad 1/ }))
    fireEvent.click(screen.getByRole('button', { name: GENERAR }))
  }

  it('con el tope agotado la página sigue y el aviso sale junto al botón', async () => {
    pedirJson.mockResolvedValueOnce({ data: conAlgoHecho() })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(conTope()))
    render(<MateriaAutodidactaPage />)
    await practicar()
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('Por hoy ya armaste todas las prácticas que se pueden. Podés volver en 2 horas')
    expect(screen.getByRole('heading', { name: 'Didáctica de la Matemática' })).toBeTruthy()
    expect(screen.getByRole('button', { name: GENERAR })).toBeTruthy()
  })

  it('después del error el foco vuelve al botón que se apretó', async () => {
    pedirJson.mockResolvedValueOnce({ data: conAlgoHecho() })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(conTope()))
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /Unidad 1/ }))
    // Sin boton.focus(): Safari no enfoca el botón con el clic.
    fireEvent.click(screen.getByRole('button', { name: GENERAR }))
    await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: GENERAR })))
  })

  it('«no cargó la materia» sí reemplaza la página', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'HTTP 500' })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText('HTTP 500')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Didáctica de la Matemática' })).toBeNull()
  })
})

describe('/autodidacta/[id] · BJ4: la práctica de hoy va arriba de «Elegí qué practicar»', () => {
  const conDiagnostico = () => ({
    ...materia('Superior'),
    hizoDiagnostico: true,
    plan: [{ fecha: '2026-12-10', temas: ['Fracciones'], simulacro: false }, { fecha: '2026-12-11', temas: ['Fracciones'], simulacro: false }],
  })

  it('en el DOM (y entonces en el Tab) «Práctica de hoy» viene antes que «Practicá a medida»', async () => {
    pedirJson.mockResolvedValueOnce({ data: conDiagnostico() })
    const { container } = render(<MateriaAutodidactaPage />)
    const hoy = await screen.findByRole('button', { name: /Práctica de hoy/ })
    const medida = container.querySelector('[data-practicar-a-medida]') as HTMLElement
    expect(medida).toBeTruthy()
    const bloqueHoy = container.querySelector('[data-practica-de-hoy]') as HTMLElement
    expect(bloqueHoy.contains(hoy)).toBe(true)
    expect(bloqueHoy.compareDocumentPosition(medida) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Y el plan (la lista de días) queda después de las dos.
    const plan = container.querySelector('#plan-filas') ?? container.querySelector('#plan')
    expect(medida.compareDocumentPosition(plan as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('BJ9: «Para hoy» es un h2 justo debajo del encabezado, antes del pase y de los temas, con la práctica de hoy adentro', async () => {
    pedirJson.mockResolvedValueOnce({ data: conDiagnostico() })
    const { container } = render(<MateriaAutodidactaPage />)
    const titulo = await screen.findByRole('heading', { level: 2, name: 'Para hoy' })
    const seccion = titulo.closest('section') as HTMLElement
    expect(seccion.querySelector('[data-practica-de-hoy]')).toBeTruthy()
    const encabezado = container.querySelector('header') as HTMLElement
    expect(encabezado.compareDocumentPosition(seccion) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const reforzar = screen.getByRole('heading', { name: 'Lo que tenés que reforzar' })
    expect(seccion.compareDocumentPosition(reforzar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const pase = container.querySelector('[data-pase]') as HTMLElement
    expect(seccion.compareDocumentPosition(pase) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('LS5: el orden de Tab sigue al visual: «Práctica de hoy» antes de «Practicar este tema», del formulario a medida y del simulacro, sin tabindex positivos', async () => {
    // C461: sin pase el simulacro no dibuja botones; con pase sigue habiendo un botón de simulacro que ordenar.
    pedirJson.mockResolvedValueOnce({
      data: { ...conDiagnostico(), estados: [{ tema: 'Fracciones', estado: 'a_reforzar' }], acceso: { pase: '2027-12-31', quedan: { diagnostico: null, practica: null, simulacro: null } } },
    })
    const { container } = render(<MateriaAutodidactaPage />)
    const hoy = await screen.findByRole('button', { name: /Práctica de hoy/ })
    const enfocables = Array.from(container.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [tabindex]'))
    const lugar = (el: Element | null) => (el ? enfocables.indexOf(el as HTMLElement) : -1)
    const posteriores = [
      screen.queryAllByRole('button', { name: /Practicar este tema/ })[0],
      container.querySelector('[data-practicar-a-medida] input, [data-practicar-a-medida] button'),
      screen.getAllByRole('button', { name: /preguntas en \d+ minutos/ })[0],
    ]
    for (const p of posteriores) {
      if (p && lugar(p) >= 0) expect(lugar(hoy), p.textContent ?? '').toBeLessThan(lugar(p))
    }
    expect(container.querySelectorAll('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')).toHaveLength(0)
  })

  it('si falla la generación de «Práctica de hoy», el foco vuelve a ese botón', async () => {
    pedirJson.mockResolvedValueOnce({ data: conDiagnostico() })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'x' }) }))
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: /Práctica de hoy/ }))
    await screen.findByRole('alert')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Práctica de hoy/ })))
  })
})

describe('/autodidacta/[id] · BR8: lo que pide algo va después de la práctica', () => {
  const despues = (a: Element, b: Element) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  const base = () => ({ ...materia('Superior'), hizoDiagnostico: true, practicas: 2, plan: [{ fecha: '2026-12-10', temas: ['Fracciones'], simulacro: false }] })

  it('«Para hoy» y la práctica de hoy van antes de «Compartir con tu profe»; después el pase y, al final, la encuesta (C459)', async () => {
    pedirJson.mockResolvedValueOnce({ data: base() })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: /Práctica de hoy/ })
    const paraHoy = container.querySelector('[data-para-hoy]') as Element
    const compartir = screen.getByTestId('compartir')
    const encuesta = screen.getByTestId('encuesta-segunda_practica')
    const pase = container.querySelector('[data-pase]') as Element
    expect(despues(paraHoy, compartir)).toBe(true)
    expect(despues(compartir, pase)).toBe(true)
    expect(despues(pase, encuesta)).toBe(true)
  })

  it('sin diagnóstico, «Compartir con tu profe» sigue montado, debajo del encabezado y de lo que hay para hacer', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    const compartir = await screen.findByTestId('compartir')
    expect(despues(container.querySelector('header') as Element, compartir)).toBe(true)
    expect(despues(compartir, screen.getByRole('button', { name: 'Hacer el diagnóstico' }))).toBe(false)
  })

  it('después del examen: «¿Cómo te fue?» y la encuesta van juntas en un solo bloque, y «Compartir» queda afuera, más abajo', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2020-03-04' } })
    const { container } = render(<MateriaAutodidactaPage />)
    const encuesta = await screen.findByTestId('encuesta-post_examen')
    const bloque = container.querySelector('[data-post-examen]') as HTMLElement
    expect(bloque.contains(encuesta)).toBe(true)
    expect(bloque.querySelector('[data-como-te-fue]') ?? bloque.querySelector('h2')).toBeTruthy()
    const compartir = screen.getByTestId('compartir')
    expect(bloque.contains(compartir)).toBe(false)
    expect(despues(bloque, compartir)).toBe(true)
  })

  it('LS213 · con el examen vencido se pide la encuesta del examen y NO la de la 2.ª práctica (una sola, no dos apiladas)', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2020-03-04' } })
    render(<MateriaAutodidactaPage />)
    await screen.findByTestId('encuesta-post_examen')
    expect(screen.queryByTestId('encuesta-segunda_practica')).toBeNull()
  })

  it('LS213 · antes del examen (fuera de la semana del final, C459) sigue pidiendo la de la 2.ª práctica', async () => {
    const manana = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10)
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: manana } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByTestId('encuesta-segunda_practica')).toBeTruthy()
    expect(screen.queryByTestId('encuesta-post_examen')).toBeNull()
  })

  it('LS213b · sin fecha de examen (`dias` null) sale la encuesta de la 2.ª práctica y no la del examen', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: null } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByTestId('encuesta-segunda_practica')).toBeTruthy()
    expect(screen.queryByTestId('encuesta-post_examen')).toBeNull()
  })

  it('BS2 · con el examen vencido y sin pase, el cartel del pase se esconde hasta que conteste «¿Cómo te fue?»', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2020-03-04' } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('encuesta-post_examen')
    expect(container.querySelector('[data-post-examen]')).toBeTruthy()
    expect(container.querySelector('[data-pase]')).toBeNull()
    expect(screen.queryByTestId('pase')).toBeNull()
    // L6 · Tampoco se dice «Los simulacros vienen con el pase» (misma condición que el cartel).
    expect(screen.queryByText('Los simulacros vienen con el pase.')).toBeNull()
  })

  it('L6 · antes del examen y sin pase, «Los simulacros vienen con el pase» sigue', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2099-03-04' } })
    render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    expect(screen.getByText('Los simulacros vienen con el pase.')).toBeTruthy()
  })

  it('BS2 · si va a rendir de nuevo o a recursar (fecha nueva, a futuro), el cartel vuelve', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2020-03-04' } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('encuesta-post_examen')
    expect(container.querySelector('[data-pase]')).toBeNull()
    cleanup()
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2099-03-04' } })
    const otra = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    expect(otra.container.querySelector('[data-pase="gratis"]')).toBeTruthy()
    expect(screen.getByTestId('pase').getAttribute('data-examen-vencido')).toBe('false')
  })

  it('BS2 · con el pase vigente y el examen vencido, la tarjeta del pase (que informa, no ofrece) sigue', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2020-03-04', acceso: { pase: '2099-01-01', quedan: { diagnostico: 0, practica: 0, simulacro: 1 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('encuesta-post_examen')
    expect(container.querySelector('[data-pase="vigente"]')).toBeTruthy()
  })

  it('BR12 · antes del examen el pase conserva su texto de siempre', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...base(), fechaExamen: '2099-03-04' } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    expect(container.querySelector('[data-pase]')).toBeTruthy()
    expect(screen.getByTestId('pase').getAttribute('data-examen-vencido')).toBe('false')
  })

  it('BR14 · «Cambiar la fecha» y «Cambiar el nombre» no quedan pegados: separados 24 px a lo ancho y 12 px si bajan de renglón (COM9c: con aire arriba, para no competir con el botón principal)', async () => {
    pedirJson.mockResolvedValueOnce({ data: base() })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    const fila = container.querySelector('[data-cambiar-de-la-materia]') as HTMLElement
    expect(fila.className).toMatch(/\bgap-x-6\b/)
    expect(fila.className).toMatch(/\bgap-y-3\b/)
    expect(fila.className).toMatch(/\bpt-1\b/)
    expect(screen.getByRole('button', { name: 'Cambiar el nombre' }).className).toMatch(/\bmin-h-11\b/)
  })

  it('antes del examen no hay bloque post-examen', async () => {
    pedirJson.mockResolvedValueOnce({ data: base() })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByTestId('compartir')
    expect(container.querySelector('[data-post-examen]')).toBeNull()
  })
})

describe('/autodidacta/[id] · BL4: la materia llega leída del servidor', () => {
  it('con la materia del servidor se dibuja sin pedirla de nuevo ni mostrar «Cargando»', async () => {
    render(
      <MateriaInicialProvider materia={materia('Superior') as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    expect(await screen.findByText('Didáctica de la Matemática')).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('si la materia del servidor es de otro id, la pantalla la pide como siempre', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    render(
      <MateriaInicialProvider materia={{ ...(materia('Superior') as object), id: 99 } as never}>
        <MateriaAutodidactaPage />
      </MateriaInicialProvider>,
    )
    await waitFor(() => expect(pedirJson).toHaveBeenCalledWith('/api/autodidacta/57'))
  })
})

describe('/autodidacta/[id] · BK4: «Practicar <tema>» del mensaje de progreso', () => {
  const conDiagnostico = () => ({
    ...materia('Superior'),
    hizoDiagnostico: true,
    plan: [],
    acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } },
  })

  afterEach(() => window.history.replaceState(null, '', '/'))

  it('con ?practicar=<tema> arma una práctica de ese tema, una sola vez, y limpia la dirección', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Fracciones')
    pedirJson.mockResolvedValue({ data: conDiagnostico() })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    const cuerpo = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(cuerpo.topics).toEqual([{ id: 't1', name: 'Fracciones' }])
    expect(cuerpo.questionCount).toBe(5)
    expect(window.location.search).toBe('')
  })

  it('BY2: con prácticas y sin diagnóstico, ?practicar=<tema> también arma la práctica', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Fracciones')
    pedirJson.mockResolvedValue({ data: { ...conDiagnostico(), hizoDiagnostico: false, practicas: 2, resultados: 2 } })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await waitFor(() => expect(startQuiz).toHaveBeenCalledTimes(1))
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).topics).toEqual([{ id: 't1', name: 'Fracciones' }])
  })

  it('un tema que no existe no arma nada', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Inventado')
    pedirJson.mockResolvedValue({ data: conDiagnostico() })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Didáctica de la Matemática' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sin el parámetro no arma nada solo', async () => {
    pedirJson.mockResolvedValue({ data: conDiagnostico() })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Didáctica de la Matemática' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('/autodidacta/[id] · BK4: avisos cuando el pedido no se puede cumplir', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))
  const base = (quedaPractica: number) => ({
    ...materia('Superior'),
    hizoDiagnostico: true,
    plan: [],
    acceso: { pase: null, quedan: { diagnostico: 0, practica: quedaPractica, simulacro: 0 } },
  })

  it('un tema que no existe avisa y no arma nada', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Inventado')
    pedirJson.mockResolvedValue({ data: base(2) })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(/No encontramos ese tema en tu materia/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sin prácticas gratis avisa en vez de no hacer nada', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Fracciones')
    pedirJson.mockResolvedValue({ data: base(0) })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(/Ya usaste las prácticas gratis, así que no pudimos armar la práctica de Fracciones/)).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('si la materia no hizo el diagnóstico, el pedido se descarta y no queda pendiente', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar=Fracciones')
    pedirJson.mockResolvedValue({ data: { ...materia('Superior'), hizoDiagnostico: false } })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: 'Hacer el diagnóstico' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('#para-hoy lleva a «Para hoy» una vez cargada la materia (CD3)', async () => {
    const ir = vi.fn()
    Element.prototype.scrollIntoView = ir
    window.history.replaceState(null, '', '/autodidacta/57#para-hoy')
    pedirJson.mockResolvedValue({ data: { ...materia('Superior'), hizoDiagnostico: true, plan: [{ fecha: '2026-12-10', temas: ['Fracciones'], simulacro: false }] } })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Para hoy' })
    await waitFor(() => expect(ir).toHaveBeenCalledTimes(1))
    window.history.replaceState(null, '', '/autodidacta/57')
  })

  it('#simulacro lleva a la sección del simulacro una vez cargada la materia', async () => {
    const ir = vi.fn()
    Element.prototype.scrollIntoView = ir
    window.history.replaceState(null, '', '/autodidacta/57#simulacro')
    pedirJson.mockResolvedValue({ data: base(2) })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Didáctica de la Matemática' })
    await waitFor(() => expect(ir).toHaveBeenCalledTimes(1))
  })
})

describe('/autodidacta/[id] · BK5c: después del diagnóstico', () => {
  const dias = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
  const conDiagnostico = () => ({ ...materia('Superior'), hizoDiagnostico: true, resultados: 1, estados: [], plan: [] })

  it('el aviso de temas sin datos va ANTES de la grilla, y se explica por qué no hay «Bien»', async () => {
    pedirJson.mockResolvedValueOnce({ data: conDiagnostico() })
    const { container } = render(<MateriaAutodidactaPage />)
    const aviso = await waitFor(() => {
      const el = container.querySelector('[data-sin-evaluar]')
      if (!el) throw new Error('sin aviso')
      return el
    })
    const sabes = screen.getByRole('heading', { name: 'Lo que tenés que reforzar' })
    expect(aviso.compareDocumentPosition(sabes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText(/Con una pregunta por tema todavía no podemos decir «Bien»/)).toBeTruthy()
  })

  it('sin intentos no se dice eso del «Bien»', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...conDiagnostico(), resultados: 0 } })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Lo que tenés que reforzar' })
    expect(screen.queryByText(/todavía no podemos decir «Bien»/)).toBeNull()
  })

  it('con la fecha ya pasada dice cuándo fue, no «El examen es hoy»', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...conDiagnostico(), fechaExamen: '2020-03-04' } })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(/El examen fue el 4\/3\/2020/)).toBeTruthy()
    expect(screen.queryByText(/El examen es hoy/)).toBeNull()
  })

  it('en los días finales el aviso y «Para hoy» son una sola tarjeta, con el botón del simulacro', async () => {
    const hoy = dias(0)
    pedirJson.mockResolvedValueOnce({
      data: {
        ...conDiagnostico(),
        fechaExamen: dias(3),
        acceso: { pase: dias(30), quedan: { diagnostico: 0, practica: 0, simulacro: 1 } },
        plan: [{ fecha: hoy, temas: ['Fracciones'], simulacro: true, corto: true }],
      },
    })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: /Hacer el simulacro de 20 minutos/ })
    expect(screen.getAllByRole('button', { name: /Hacer el simulacro de 20 minutos/ })).toHaveLength(1)
    expect(container.querySelector('[data-practica-de-hoy]')).toBeNull()
    expect(screen.getByText(/Temas de hoy: Fracciones/)).toBeTruthy()
  })

  it('L20-a · sin el pase, «Para hoy» no repite el tema que la caja ya manda a repasar', async () => {
    pedirJson.mockResolvedValueOnce({
      data: {
        ...conDiagnostico(),
        fechaExamen: dias(3),
        estados: [{ tema: 'Fracciones', estado: 'flojo', respuestas: 5, correctas: 1 }],
        plan: [{ fecha: dias(0), temas: ['Fracciones'], simulacro: true, corto: true }],
      },
    })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByText(/El simulacro viene con el pase/)
    expect(container.querySelector('[data-para-hoy]')).toBeNull()
    expect(screen.queryByRole('button', { name: /Hacer el simulacro de 20 minutos/ })).toBeNull()
  })
})

describe('/autodidacta/[id] · LS15: «Qué cambió con tu práctica» sobrevive al doble efecto de desarrollo', () => {
  it('con la foto de antes y un resultado nuevo, la materia del servidor muestra qué cambió (StrictMode lee la foto dos veces)', async () => {
    window.sessionStorage.setItem('maestria-autodidacta-foto-57', JSON.stringify({ niveles: { Fracciones: 'flojo' }, resultados: 0, tipo: 'practica' }))
    const conPractica = { ...materia('Superior'), hizoDiagnostico: true, resultados: 1, estados: [{ tema: 'Fracciones', estado: 'sabido', correctas: 8, total: 8 }] }
    render(
      <StrictMode>
        <MateriaInicialProvider materia={conPractica as never}>
          <MateriaAutodidactaPage />
        </MateriaInicialProvider>
      </StrictMode>,
    )
    expect(await screen.findByText('Qué cambió con tu práctica')).toBeTruthy()
    // La foto se lee una sola vez: ya no queda para la próxima visita.
    expect(window.sessionStorage.getItem('maestria-autodidacta-foto-57')).toBeNull()
  })
})

describe('LS458 · la materia que no existe, no es tuya o no cargó', () => {
  it('404 (no existe o es de otra persona): la 404 de siempre con «Ir al inicio», sin «Reintentar» ni el texto del servidor', async () => {
    pedirJson.mockResolvedValue({ error: 'No encontramos esa materia.', noEncontrado: true })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('heading', { name: NO_ENCONTRADA.titulo })).toBeTruthy()
    expect(screen.getByText(NO_ENCONTRADA.detalle)).toBeTruthy()
    expect((screen.getByRole('link', { name: NO_ENCONTRADA.irAlInicio }) as HTMLAnchorElement).getAttribute('href')).toBe('/autodidacta')
    expect(screen.queryByRole('button', { name: CARGA_FALLIDA.reintentar })).toBeNull()
    expect(screen.queryByText('No encontramos esa materia.')).toBeNull()
  })

  it('un fallo de lectura no es «no existe»: dice que no cargó y «Reintentar» vuelve a pedirla', async () => {
    pedirJson.mockResolvedValueOnce({ error: 'HTTP 500' }).mockResolvedValue({ data: materia('Superior') })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(CARGA_FALLIDA.titulo(T.queCargamos))).toBeTruthy()
    expect(screen.queryByRole('heading', { name: NO_ENCONTRADA.titulo })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: CARGA_FALLIDA.reintentar }))
    expect(await screen.findByText('Didáctica de la Matemática')).toBeTruthy()
    expect(screen.queryByText(CARGA_FALLIDA.titulo(T.queCargamos))).toBeNull()
  })
})

describe('/autodidacta/[id] · BV5: la materia del invitado del portal', () => {
  const delPortal = (extra: Record<string, unknown> = {}) => ({
    ...materia('Superior'),
    portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' },
    acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } },
    ...extra,
  })

  it('sin diagnóstico arranca con «Elegí qué practicar» y el diagnóstico es una tarjeta opcional al final', async () => {
    pedirJson.mockResolvedValueOnce({ data: delPortal() })
    const { container } = render(<MateriaAutodidactaPage />)
    const practicar = await screen.findByRole('heading', { name: 'Elegí qué practicar' })
    const diagnostico = screen.getByRole('heading', { name: '¿Querés saber por dónde empezar?' })
    expect(practicar.compareDocumentPosition(diagnostico) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // CD4: la materia tiene un solo tema: 5 preguntas, 8 minutos (la misma cuenta de la página, no «5 min» fijo).
    expect(screen.getByRole('button', { name: 'Hacer el diagnóstico (8 min)' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Hacer el diagnóstico' })).toBeNull()
    expect(screen.getByText(/5 preguntas repartidas en todo el programa/)).toBeTruthy()
    expect(container.querySelector('[data-practicar-a-medida]')).toBeTruthy()
  })

  it('«Volver a {instituto}» va a la portada y reemplaza al volver a Mis materias', async () => {
    pedirJson.mockResolvedValueOnce({ data: delPortal() })
    render(<MateriaAutodidactaPage />)
    const volver = await screen.findByRole('link', { name: 'Volver a Instituto Demo' })
    expect(volver.getAttribute('href')).toBe('/i/instituto-demo')
    expect(screen.queryByRole('link', { name: new RegExp(T.volver) })).toBeNull()
  })

  it('no muestra pase, compartir, encuesta, fecha, simulacros ni cambiar nombre', async () => {
    pedirJson.mockResolvedValueOnce({ data: delPortal({ hizoDiagnostico: true, practicas: 3, estados: [{ tema: 'Fracciones', estado: 'reforzar' }] }) })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Elegí qué practicar' })
    expect(screen.queryByTestId('pase')).toBeNull()
    expect(screen.queryByTestId('compartir')).toBeNull()
    expect(screen.queryByTestId('encuesta-segunda_practica')).toBeNull()
    expect(container.querySelector('[data-pase]')).toBeNull()
    expect(container.querySelector('[data-cambiar-de-la-materia]')).toBeNull()
    expect(screen.queryByRole('heading', { name: T.simulacro })).toBeNull()
  })

  it('el banner «Guardá tu progreso con Google» sale después de la primera práctica, no antes', async () => {
    pedirJson.mockResolvedValueOnce({ data: delPortal({ practicas: 0 }) })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Elegí qué practicar' })
    expect(screen.queryByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeNull()
    cleanup()
    pedirJson.mockResolvedValueOnce({ data: delPortal({ practicas: 1 }) })
    render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeTruthy()
  })

  it('una cuenta en la misma materia no cambia: pase, diagnóstico primero y «Volver» a Mis materias', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), portal: null } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: 'Hacer el diagnóstico' })).toBeTruthy()
    expect(screen.getByTestId('pase')).toBeTruthy()
    expect(container.querySelector('[data-pase]')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Guardá tu progreso con Google' })).toBeNull()
    expect(screen.getByRole('link', { name: new RegExp(T.volver) }).getAttribute('href')).toBe('/autodidacta')
  })
})

describe('/autodidacta/[id] · BX1: el tope de IA con salida y texto correcto', () => {
  const conTope = () => ({ ok: false, status: 429, json: async () => ({ error: 'Llegaste al límite.', rateLimited: true, retryAfterSeconds: 7200 }) })
  const practicarUnidad = async () => {
    fireEvent.click(await screen.findByRole('checkbox', { name: /Unidad 1/ }))
    fireEvent.click(screen.getByRole('button', { name: GENERAR }))
  }

  it('en el diagnóstico: no manda a «repasar», el botón queda deshabilitado y el aviso está asociado', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(conTope()))
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe('Por ahora no podemos armar más preguntas. Probá de nuevo en 2 horas.')
    const boton = screen.getByRole('button', { name: 'Hacer el diagnóstico' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(boton.getAttribute('aria-describedby')).toBe(alerta.id)
    expect(alerta.id).not.toBe('')
  })

  it('en una materia vacía, la práctica queda deshabilitada con el aviso nuevo asociado', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(conTope()))
    render(<MateriaAutodidactaPage />)
    await practicarUnidad()
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toBe('Por ahora no podemos armar más preguntas. Probá de nuevo en 2 horas.')
    const boton = screen.getByRole('button', { name: GENERAR }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    const ids = (boton.getAttribute('aria-describedby') ?? '').split(' ')
    expect(ids.some((id) => document.getElementById(id)?.contains(alerta))).toBe(true)
  })

  it('el botón se habilita cuando pasa el tiempo', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({ rateLimited: true, retryAfterSeconds: 1 }) }))
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await screen.findByRole('alert')
    expect((screen.getByRole('button', { name: 'Hacer el diagnóstico' }) as HTMLButtonElement).disabled).toBe(true)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Hacer el diagnóstico' }) as HTMLButtonElement).disabled).toBe(false), { timeout: 3000 })
    // BX1: con el botón habilitado, el aviso viejo también se fue.
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('donde sí hay algo abajo (diagnóstico hecho) el texto viejo sigue y el botón no se bloquea', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), hizoDiagnostico: true, practicas: 1 } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(conTope()))
    render(<MateriaAutodidactaPage />)
    await practicarUnidad()
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('repasá lo que ya tenés abajo')
    expect((screen.getByRole('button', { name: GENERAR }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('/autodidacta/[id] · BX2: practicar sin diagnóstico, también con cuenta', () => {
  it('COM9c · «Prefiero practicar sin diagnóstico» lleva chevron', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Para empezar' })
    const plegable = container.querySelector('[data-practicar-plegado]') as HTMLElement
    expect(plegable).toBeTruthy()
    expect(plegable.className).toMatch(/\bgroup\b/)
    const resumen = plegable.querySelector(':scope > summary') as HTMLElement
    expect(resumen.querySelector('svg')).toBeTruthy()
  })

  it('CD4: sin resultados el diagnóstico va arriba (único primario) y «Practicá lo que quieras» queda plegado, no oculto', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    const paraEmpezar = await screen.findByRole('heading', { name: 'Para empezar' })
    const practicar = screen.getByRole('heading', { name: 'Elegí qué practicar' })
    expect(paraEmpezar.compareDocumentPosition(practicar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Hacer el diagnóstico' })).toBeTruthy()
    const plegado = container.querySelector('[data-practicar-plegado]') as HTMLDetailsElement
    expect(plegado.open).toBe(false)
    expect(plegado.contains(container.querySelector('[data-practicar-a-medida]'))).toBe(true)
    expect(screen.getByText(/Empezá con el diagnóstico \(unos 8 minutos\)/)).toBeTruthy()
    fireEvent.click(screen.getByText('Prefiero practicar sin diagnóstico'))
    expect((screen.getByRole('button', { name: GENERAR }) as HTMLButtonElement).disabled).toBe(false) // L20-a (C408): «Todo el programa» viene elegido
  })

  it('CD4: con el diagnóstico gratis ya usado, «Practicá lo que quieras» arranca abierto y el aviso manda a practicar', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByText(/Ya usaste el diagnóstico gratis de esta materia\. Podés practicar lo que quieras/)).toBeTruthy()
    expect((container.querySelector('[data-practicar-plegado]') as HTMLDetailsElement).open).toBe(true)
  })

  it('CD4: un programa sin temas no promete preguntas y no deja pedir el diagnóstico', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), unidades: [{ id: 'u1', name: 'Unidad 1', topics: [] }] } })
    render(<MateriaAutodidactaPage />)
    expect((await screen.findAllByText(/no tiene temas/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/preguntas repartidas en todo el programa/)).toBeNull()
    expect((screen.getByRole('button', { name: 'Hacer el diagnóstico' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('CD4: con una práctica en espera el plegable queda abierto', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'x' }) }))
    const { container } = render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByText('Prefiero practicar sin diagnóstico'))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Unidad 1/ }))
    fireEvent.click(screen.getByRole('button', { name: GENERAR }))
    await screen.findByRole('alert')
    expect((container.querySelector('[data-practicar-plegado]') as HTMLDetailsElement).open).toBe(true)
  })

  it('CD4: ?practicar abre «Practicá lo que quieras» sin diagnóstico', async () => {
    window.history.replaceState(null, '', '/autodidacta/57?practicar')
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Para empezar' })
    await waitFor(() => expect((container.querySelector('[data-practicar-plegado]') as HTMLDetailsElement).open).toBe(true))
    window.history.replaceState(null, '', '/autodidacta/57')
  })

  it('CD4: con 103 temas el texto dice las preguntas que de verdad se piden (20) y a cuántos temas alcanzan', async () => {
    const topics = Array.from({ length: 103 }, (_, i) => ({ id: `t${i}`, name: `Tema ${i}` }))
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), unidades: [{ id: 'u1', name: 'Unidad 1', topics }] } })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    // CD8: la línea gris con la cantidad ya no está; queda el tiempo, y el pedido real sigue siendo de 20.
    expect(await screen.findByText(/unos 30 minutos/)).toBeTruthy()
    expect(screen.queryByText(/preguntas repartidas en todo el programa/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).questionCount).toBe(20)
  })

  it('CD7: con varias unidades el diagnóstico pide temas de todas, en el orden del programa', async () => {
    const unidades = [20, 20, 20, 20, 23].map((n, u) => ({ id: `u${u}`, name: `Unidad ${u}`, topics: Array.from({ length: n }, (_, i) => ({ id: `u${u}t${i}`, name: `U${u} Tema ${i}` })) }))
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), unidades } })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Hacer el diagnóstico' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const topics = JSON.parse(String(fetchMock.mock.calls[0][1].body)).topics as { id: string }[]
    expect(topics).toHaveLength(20)
    for (let u = 0; u < 5; u++) expect([4, 5]).toContain(topics.filter((t) => t.id.startsWith(`u${u}t`)).length)
  })

  it('con pase y sin diagnóstico puede practicar: pide una práctica sin tocar el acceso', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), acceso: { pase: '2027-06-01', quedan: { diagnostico: null, practica: null, simulacro: null } } } })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('checkbox', { name: /Unidad 1/ }))
    fireEvent.click(screen.getByRole('button', { name: GENERAR }))
    await waitFor(() => expect(startQuiz).toHaveBeenCalled())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).autodidactaTipo).toBe('practica')
  })

  it('sin pase y sin prácticas gratis: el motivo y el pase, sin formulario (C461)', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), acceso: { pase: null, quedan: { diagnostico: 2, practica: 0, simulacro: 0 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: T.hacerDiagnostico })
    expect(container.querySelector('[data-practicar-a-medida]')).toBeNull()
    expect(screen.queryByRole('button', { name: GENERAR })).toBeNull()
    expect(screen.getAllByText(T.gratis(0))).toHaveLength(1)
    expect(screen.getAllByTestId('pase')).toHaveLength(1)
  })
})

describe('/autodidacta/[id] · BX3: motivo visible cuando el diagnóstico ya no se puede', () => {
  const usado = () => ({ ...materia('Superior'), acceso: { pase: null, quedan: { diagnostico: 0, practica: 2, simulacro: 0 } } })

  it('el botón deshabilitado dice por qué, asociado con aria-describedby', async () => {
    pedirJson.mockResolvedValueOnce({ data: usado() })
    render(<MateriaAutodidactaPage />)
    const boton = (await screen.findByRole('button', { name: 'Hacer el diagnóstico' })) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    const motivo = screen.getByText('Ya usaste el diagnóstico gratis de esta materia. Podés practicar lo que quieras, acá abajo.')
    expect(boton.getAttribute('aria-describedby')).toBe(motivo.id)
  })

  it('el cartel «Gratis» ya no promete el diagnóstico', async () => {
    pedirJson.mockResolvedValueOnce({ data: usado() })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: 'Hacer el diagnóstico' })
    expect(screen.queryByText(/Gratis: el diagnóstico/)).toBeNull()
    expect(screen.getByText('Gratis: 2 prácticas.')).toBeTruthy()
  })

  it('con el diagnóstico disponible el cartel y el botón siguen como siempre, sin motivo', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    render(<MateriaAutodidactaPage />)
    const boton = (await screen.findByRole('button', { name: 'Hacer el diagnóstico' })) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(boton.getAttribute('aria-describedby')).toBeNull()
    expect(screen.getByText(T.gratis(2))).toBeTruthy()
    expect(screen.queryByText('Ya usaste el diagnóstico gratis de esta materia.')).toBeNull()
  })
})

describe('/autodidacta/[id] · BY2: lo practicado se ve aunque no haya diagnóstico', () => {
  const plan = [{ fecha: '2026-12-10', temas: ['Fracciones'], simulacro: false }, { fecha: '2026-12-11', temas: ['Fracciones'], simulacro: false }]
  const estados = [{ tema: 'Fracciones', estado: 'flojo', aciertos: 1, total: 4 }]
  const conPracticas = (extra: Record<string, unknown> = {}) => ({ ...materia('Superior'), practicas: 2, resultados: 2, estados, plan, ...extra })

  it('sin resultados: como hoy (diagnóstico, práctica a medida; sin «Para hoy», grilla ni plan)', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: 'Hacer el diagnóstico' })).toBeTruthy()
    expect(container.querySelector('[data-practicar-a-medida]')).toBeTruthy()
    expect(container.querySelector('[data-para-hoy]')).toBeNull()
    expect(container.querySelector('[data-progreso-unidades]')).toBeNull()
    expect(screen.queryByRole('heading', { name: T.loQueReforzar })).toBeNull()
    expect(container.querySelector('#plan')).toBeNull()
  })

  it('con prácticas y sin diagnóstico: «Para hoy», la grilla, el plan y el progreso por unidad, y el diagnóstico como tarjeta opcional', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas() })
    const { container } = render(<MateriaAutodidactaPage />)
    expect(await screen.findByRole('button', { name: 'Hacer el diagnóstico' })).toBeTruthy()
    expect(container.querySelector('[data-para-hoy]')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: T.loQueSabes })).toBeNull()
    expect(screen.getByRole('heading', { name: T.loQueReforzar })).toBeTruthy()
    expect(container.querySelector('#plan')).toBeTruthy()
    expect(container.querySelector('[data-progreso-unidades]')).toBeTruthy()
    expect(container.querySelectorAll('[data-practicar-a-medida]').length).toBe(1)
  })

  it('con diagnóstico: como hoy (sin tarjeta del diagnóstico)', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas({ hizoDiagnostico: true, resultados: 3 }) })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    expect(container.querySelector('[data-para-hoy]')).toBeTruthy()
    expect(container.querySelector('#plan')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Hacer el diagnóstico' })).toBeNull()
  })

  it('CR1 · portal: con prácticas y sin diagnóstico se ve lo practicado, sin plan, pase ni «Para hoy»; un solo diagnóstico, al final', async () => {
    pedirJson.mockResolvedValueOnce({
      data: conPracticas({ portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' }, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } }),
    })
    const { container } = render(<MateriaAutodidactaPage />)
    const sabes = await screen.findByRole('heading', { name: T.loQueReforzar })
    const refuerzo = screen.getByRole('heading', { name: T.loQueReforzar })
    expect(refuerzo).toBeTruthy()
    expect(screen.getAllByText('Fracciones').length).toBeGreaterThan(0)
    const progreso = container.querySelector('[data-progreso-unidades]')
    expect(progreso).toBeTruthy()
    expect(container.querySelector('[data-para-hoy]')).toBeNull()
    expect(container.querySelector('#plan')).toBeNull()
    expect(container.querySelector('[data-pase]')).toBeNull()
    expect(container.querySelector('#simulacro')).toBeNull()
    expect(container.querySelector('[data-post-examen]')).toBeNull()
    // Un solo botón de diagnóstico: el opcional, después de la grilla.
    const opcional = screen.getByRole('heading', { name: '¿Querés saber por dónde empezar?' })
    expect(screen.getAllByRole('button', { name: /diagn/i }).length).toBe(1)
    expect(sabes.compareDocumentPosition(opcional) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(progreso!.compareDocumentPosition(opcional) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // «Practicá lo que quieras» sigue antes de la grilla.
    const practica = screen.getByRole('heading', { name: 'Elegí qué practicar' })
    expect(practica.compareDocumentPosition(sabes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('CR6b · portal sin diagnóstico: «diagnóstico» es un enlace a #diagnostico-opcional, sin subtítulo sobre la grilla (C436)', async () => {
    pedirJson.mockResolvedValueOnce({
      data: conPracticas({ portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' }, unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Límites' }] }], acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } }),
    })
    const { container } = render(<MateriaAutodidactaPage />)
    const aviso = await waitFor(() => {
      const el = container.querySelector('[data-sin-evaluar]')
      if (!el) throw new Error('sin aviso')
      return el
    })
    const enlace = aviso.querySelector('a')!
    expect(enlace.getAttribute('href')).toBe('#diagnostico-opcional')
    expect(enlace.textContent).toBe('diagnóstico')
    expect(aviso.textContent).toBe(T.sinDatosSinDiagnostico(1, 2))
    expect(container.querySelector('[data-segun-lo-practicado]')).toBeNull()
  })
  it('L10-3 · «diagnóstico» baja a la sección opcional con el foco, sin entrada en el historial', async () => {
    pedirJson.mockResolvedValueOnce({
      data: conPracticas({ portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' }, unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Límites' }] }], acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } }),
    })
    const { container } = render(<MateriaAutodidactaPage />)
    const enlace = await waitFor(() => {
      const el = container.querySelector('[data-sin-evaluar] a')
      if (!el) throw new Error('sin enlace')
      return el as HTMLAnchorElement
    })
    history.replaceState(null, '', location.pathname)
    const push = vi.spyOn(history, 'pushState')
    const destino = document.getElementById('diagnostico-opcional') as HTMLElement
    destino.scrollIntoView = vi.fn()
    await userEvent.click(enlace)
    await new Promise((r) => setTimeout(r, 0))
    expect(push).not.toHaveBeenCalled()
    expect(location.hash).toBe('')
    expect(document.activeElement).toBe(destino)
    expect(destino.scrollIntoView).toHaveBeenCalled()
    expect(enlace.getAttribute('href')).toBe('#diagnostico-opcional')
    push.mockRestore()
  })
  it('CR6b · sin portal, sin diagnóstico: sin enlace', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas({ unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Límites' }] }] }) })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    expect(container.querySelector('[data-sin-evaluar] a')).toBeNull()
  })
  it('CR1 · portal: sin resultados ni diagnóstico sigue sin grilla', async () => {
    pedirJson.mockResolvedValueOnce({
      data: { ...materia('Superior'), portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' }, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } },
    })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: '¿Querés saber por dónde empezar?' })
    expect(screen.queryByRole('heading', { name: T.loQueReforzar })).toBeNull()
    expect(container.querySelector('[data-progreso-unidades]')).toBeNull()
  })

  it('P3-17 · portal con resultados: «Tu avance» va después de «Elegí qué practicar» y antes de la grilla; un solo título', async () => {
    pedirJson.mockResolvedValueOnce({
      data: conPracticas({ portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' }, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } }),
    })
    const { container } = render(<MateriaAutodidactaPage />)
    const sabes = await screen.findByRole('heading', { name: T.loQueReforzar })
    const practicar = container.querySelector('[data-practicar-a-medida]')!
    const avance = container.querySelector('[data-resumen-de-avance]')!
    expect(avance).toBeTruthy()
    expect(screen.getAllByRole('heading', { name: 'Tu avance' }).length).toBe(1)
    expect(practicar.compareDocumentPosition(avance) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(avance.compareDocumentPosition(sabes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelector('#progreso-unidades')).toBeTruthy()
  })

  it('P3-17 · cuenta con resultados: «Tu avance» va bajo el encabezado, antes de la práctica; sin resultados no hay tarjeta', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas() })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    const avance = container.querySelector('[data-resumen-de-avance]')!
    expect(avance).toBeTruthy()
    expect(avance.compareDocumentPosition(container.querySelector('[data-practicar-a-medida]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const sin = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: 'Hacer el diagnóstico' })
    expect(sin.container.querySelector('[data-resumen-de-avance]')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Tu avance' })).toBeNull()
  })

  it('P3-17 · la cifra de «sin datos» de la tarjeta es la misma que cuenta el aviso de la página', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas({ unidades: [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Límites' }] }] }) })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    const detalle = container.querySelector('[data-avance-detalle]')?.textContent ?? ''
    expect(detalle).toContain('1 tema sin datos')
    expect(container.querySelector('[data-sin-evaluar]')?.textContent).toBe(T.sinDatosSinDiagnostico(1, 2))
  })
})

describe('/autodidacta/[id] · BY7: pulido', () => {
  const estados = [{ tema: 'Fracciones', estado: 'flojo', aciertos: 1, total: 4 }]
  const conPracticas = (extra: Record<string, unknown> = {}) => ({ ...materia('Superior'), practicas: 2, resultados: 2, estados, ...extra })

  it('P2-2: con resultados y sin días armados, no se pinta «Tu plan hasta el examen»', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas({ plan: [] }) })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    expect(container.querySelector('#plan')).toBeNull()
    expect(screen.queryByRole('heading', { name: T.plan })).toBeNull()
  })

  it('P2-2: con solo el día de hoy tampoco queda un título vacío', async () => {
    pedirJson.mockResolvedValueOnce({ data: conPracticas({ plan: [{ fecha: '2026-12-10', temas: ['Fracciones'], simulacro: false }] }) })
    render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: T.loQueReforzar })
    expect(screen.queryByRole('heading', { name: T.plan })).toBeNull()
  })

  it('P2-1 y C461: sin prácticas gratis, el botón del pase queda en la caja y no hay formulario', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), acceso: { pase: null, quedan: { diagnostico: 2, practica: 0, simulacro: 0 } } } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: T.hacerDiagnostico })
    expect(screen.getAllByText(T.gratis(0)).length).toBe(1)
    expect(screen.getAllByTestId('pase').length).toBe(1)
    expect(container.querySelector('[data-practicar-a-medida]')).toBeNull()
  })
})

describe('/autodidacta/[id] · CD8', () => {
  it('sin diagnóstico hecho, el aviso cuenta lo practicado y no dice «el diagnóstico dejó»', async () => {
    const m = { ...materia('Superior'), practicas: 1, resultados: 1, estados: [{ tema: 'Fracciones', estado: 'sabido', total: 3, correctas: 3 }] }
    m.unidades = [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Límites' }] }]
    pedirJson.mockResolvedValueOnce({ data: m })
    const { container } = render(<MateriaAutodidactaPage />)
    const aviso = await waitFor(() => {
      const el = container.querySelector('[data-sin-evaluar]')
      if (!el) throw new Error('sin aviso')
      return el
    })
    expect(aviso.textContent).toBe(T.sinDatosSinDiagnostico(1, 2))
    expect(aviso.textContent).not.toMatch(/El diagnóstico dejó/)
  })

  it('sin resultados: el pase baja debajo de «Prefiero practicar sin diagnóstico» y no se repite la línea gris', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('button', { name: T.hacerDiagnostico })
    const plegado = container.querySelector('[data-practicar-plegado]') as Element
    const pase = container.querySelector('[data-pase]') as Element
    expect(plegado.compareDocumentPosition(pase) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelector('[data-para-empezar]')?.textContent).not.toContain(T.diagnosticoDetalle(1))
  })

  it('al tocar «Hacer el diagnóstico» aparece la espera con role=status', async () => {
    pedirJson.mockResolvedValueOnce({ data: materia('Superior') })
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    const { container } = render(<MateriaAutodidactaPage />)
    fireEvent.click(await screen.findByRole('button', { name: T.hacerDiagnostico }))
    const estado = await waitFor(() => {
      const el = container.querySelector('[data-para-empezar] [role="status"]')
      if (!el) throw new Error('sin espera')
      return el
    })
    expect(estado.textContent).toContain('Armando tus preguntas')
  })
})

describe('/autodidacta/[id] · COM4a: el piloto es gratis para las cuentas', () => {
  const SIN_LIMITE = { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } }

  it('una materia del instituto con el piloto no dibuja la caja del pase', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), hizoDiagnostico: true, practicas: 1, resultados: 2, pilotoGratis: true, acceso: SIN_LIMITE } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Elegí qué practicar' })
    expect(container.querySelector('[data-pase]')).toBeNull()
    expect(screen.queryAllByTestId('pase')).toHaveLength(0)
  })

  it('una materia propia (sin la marca) sí dibuja la caja del pase', async () => {
    pedirJson.mockResolvedValueOnce({ data: { ...materia('Superior'), hizoDiagnostico: true, practicas: 1, resultados: 2 } })
    const { container } = render(<MateriaAutodidactaPage />)
    await screen.findByRole('heading', { name: 'Elegí qué practicar' })
    expect(container.querySelector('[data-pase]')).not.toBeNull()
    expect(screen.getAllByTestId('pase').length).toBeGreaterThan(0)
  })
})
