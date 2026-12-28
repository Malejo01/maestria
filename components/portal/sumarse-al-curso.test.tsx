// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const m = vi.hoisted(() => ({ pedirJson: vi.fn(), push: vi.fn(), signIn: vi.fn(), guardarRol: vi.fn(), olvidarRol: vi.fn(), sesion: { actual: null as unknown } }))
vi.mock('@/lib/rol-elegido', () => ({ guardarRolElegido: m.guardarRol, olvidarRolElegido: m.olvidarRol }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: m.pedirJson }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: m.push }) }))
vi.mock('next-auth/react', () => ({ signIn: m.signIn, getProviders: async () => ({ google: {} }), useSession: () => ({ data: m.sesion.actual }) }))

import { SumarseAlCurso } from './sumarse-al-curso'

const TOKEN = 'a'.repeat(43)
const montar = (estado: 'sin_cuenta' | 'con_cuenta' | 'propio' | 'ya_esta') => render(<SumarseAlCurso slug="demo" token={TOKEN} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado={estado} materiaId={70} />)

beforeEach(() => {
  vi.clearAllMocks()
  m.sesion.actual = null
  m.pedirJson.mockResolvedValue({ data: { materiaId: 70 } })
})
afterEach(cleanup)

describe('SumarseAlCurso (BZ2)', () => {
  it('BZ5 (P1-3): si ya está en el curso, lo dice y ofrece «Ir a mi materia» (sin «Sumarme»)', () => {
    montar('ya_esta')
    expect(screen.getByText('Ya estás en este curso.')).toBeTruthy()
    expect((screen.getByRole('link', { name: 'Ir a mi materia' }) as HTMLAnchorElement).getAttribute('href')).toBe('/autodidacta/70')
    expect(screen.queryByRole('button', { name: 'Sumarme' })).toBeNull()
  })

  it('sin cuenta: nombra el curso y la materia, sin la docente, y el botón de entrar vuelve a este link; no se puede sumar', async () => {
    render(<SumarseAlCurso slug="demo" token={TOKEN} curso="Comisión B" materia="Análisis Matemático I" docente="Ana Docente" instituto="Instituto Demo" estado="sin_cuenta" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Sumate al curso «Comisión B» de Análisis Matemático I' })).toBeTruthy()
    expect(screen.getByText('Entrá con Google para sumarte. Tu docente ve tu avance solo si después vos querés.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Ana Docente')
    expect(screen.queryByRole('button', { name: 'Sumarme' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }))
    await vi.waitFor(() => expect(m.signIn).toHaveBeenCalledWith('google', { callbackUrl: `/i/demo/c/${TOKEN}` }))
    // CX1 (C185): quien se suma a un curso es alumna; la bienvenida no le pregunta el rol, y se guarda ANTES de salir a Google.
    expect(m.guardarRol).toHaveBeenCalledWith('alumno')
    expect(m.guardarRol.mock.invocationCallOrder[0]).toBeLessThan(m.signIn.mock.invocationCallOrder[0])
    expect(m.pedirJson).not.toHaveBeenCalled()
  })

  it('sin cuenta y sin la materia: el título nombra igual el curso, sin la docente', () => {
    montar('sin_cuenta')
    expect(screen.getByRole('heading', { level: 1, name: 'Sumate al curso «Análisis I»' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Ana Docente')
  })

  it('con cuenta: «Sumarte a {curso} con {docente}», aclara que no comparte nada, y al sumarse manda el token en el cuerpo y va a la materia', async () => {
    montar('con_cuenta')
    expect(screen.getByRole('heading', { level: 1, name: 'Sumarte a Análisis I con Ana Docente' })).toBeTruthy()
    expect(screen.getByText(/no compartís nada/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    const [url, init] = m.pedirJson.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/i/demo/cursos')
    expect(url).not.toContain(TOKEN)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ token: TOKEN })
    expect(m.push).toHaveBeenCalledWith('/autodidacta/70')
  })

  it('si su materia ya está en otro curso, avisa que sumarse lo deja', () => {
    render(<SumarseAlCurso slug="demo" token={TOKEN} curso="Análisis I" docente="Ana Docente" instituto="Instituto Demo" estado="con_cuenta" cursoAnterior="Análisis I, comisión A" />)
    expect(screen.getByText('Vas a dejar el curso Análisis I, comisión A.')).toBeTruthy()
  })

  it('si no se pudo, lo dice y deja volver a intentar', async () => {
    m.pedirJson.mockResolvedValue({ error: 'Este curso ya no tiene lugar. Avisale a tu docente.' })
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    expect((await screen.findByRole('alert')).textContent).toContain('ya no tiene lugar')
    expect((screen.getByRole('button', { name: 'Sumarme' }) as HTMLButtonElement).disabled).toBe(false)
    expect(m.push).not.toHaveBeenCalled()
  })

  it('la docente en su propio curso: no puede sumarse', () => {
    montar('propio')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(/tu propio curso/)).toBeTruthy()
  })

  it('CX1: con traspaso en la respuesta, lo dice en una línea de estado antes de ir a la materia', async () => {
    m.pedirJson.mockResolvedValue({ data: { materiaId: 70, traspaso: true } })
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    expect((await screen.findByRole('status')).textContent).toContain('Lo que practicaste como invitado quedó en tu cuenta.')
    expect(m.push).toHaveBeenCalledWith('/autodidacta/70')
  })

  it('CX1: sin traspaso no dice nada de eso', async () => {
    m.pedirJson.mockResolvedValue({ data: { materiaId: 70, traspaso: false } })
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    await vi.waitFor(() => expect(m.push).toHaveBeenCalled())
    expect(screen.queryByText(/practicaste como invitado/)).toBeNull()
  })

  it('CX1: si la sesión ya tiene rol, no guarda «alumno» y olvida el rol guardado', async () => {
    m.sesion.actual = { user: { role: 'DOCENTE' } }
    montar('sin_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar con Google' }))
    await vi.waitFor(() => expect(m.signIn).toHaveBeenCalled())
    expect(m.guardarRol).not.toHaveBeenCalled()
    expect(m.olvidarRol).toHaveBeenCalledTimes(1)
  })
})

describe('SumarseAlCurso · compu compartida (CZ1)', () => {
  const alPreguntar = () => m.pedirJson.mockResolvedValueOnce({ error: 'Ana Cz', codigo: 'preguntar_traspaso.par-1' })
  const cuerpos = () => m.pedirJson.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string))
  beforeEach(() => window.sessionStorage.clear())

  it('con el 409 aparece la pregunta con el nombre, antes de «Sumarme», y no navega ni muestra un error', async () => {
    alPreguntar()
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    const region = await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })
    const sumarme = screen.getByRole('button', { name: 'Sumarme' })
    expect(region.compareDocumentPosition(sumarme) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(m.push).not.toHaveBeenCalled()
  })

  it("«Sí, es mía» reintenta con traspaso 'si' y va a la materia", async () => {
    alPreguntar()
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, es mía' }))
    await vi.waitFor(() => expect(m.push).toHaveBeenCalledWith('/autodidacta/70'))
    expect(cuerpos()[1]).toEqual({ token: TOKEN, traspaso: 'si' })
  })

  it("«No soy Ana Cz» no manda nada; el siguiente «Sumarme» va con traspaso 'no'", async () => {
    alPreguntar()
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    await userEvent.click(await screen.findByRole('button', { name: 'No soy Ana Cz' }))
    expect(m.pedirJson).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
    expect(JSON.parse(window.sessionStorage.getItem('maestria:traspaso-no-es-mia') ?? 'null')).toEqual({ par: 'par-1' })
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    await vi.waitFor(() => expect(m.push).toHaveBeenCalled())
    expect(cuerpos()[1]).toEqual({ token: TOKEN, traspaso: 'no' })
  })

  it("con la marca de la sesión de otra pantalla, «Sumarme» ya va con traspaso 'no'", async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-1' }))
    alPreguntar()
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    await vi.waitFor(() => expect(m.push).toHaveBeenCalled())
    expect(cuerpos()).toEqual([{ token: TOKEN }, { token: TOKEN, traspaso: 'no' }])
    expect(screen.queryByRole('region', { name: /hay práctica de/ })).toBeNull()
  })

  it('con otra cuenta (otro par) la marca no vale: sale la pregunta y no se suma', async () => {
    window.sessionStorage.setItem('maestria:traspaso-no-es-mia', JSON.stringify({ par: 'par-de-otra-cuenta' }))
    alPreguntar()
    montar('con_cuenta')
    await userEvent.click(screen.getByRole('button', { name: 'Sumarme' }))
    expect(await screen.findByRole('region', { name: 'En este navegador hay práctica de Ana Cz. ¿Es tuya?' })).toBeTruthy()
    expect(m.pedirJson).toHaveBeenCalledTimes(1)
    expect(m.push).not.toHaveBeenCalled()
  })
})
