// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const pedirJson = vi.fn()
vi.mock('@/lib/pedir-json', () => ({ pedirJson: (...a: unknown[]) => pedirJson(...a) }))
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

import { CursosDocente } from './cursos-docente'
import { CURSOS_INSTITUTO as T, INSTITUCION } from '@/lib/textos'

const TOKEN = 'T'.repeat(43)
const programas = [{ id: 5, nombre: 'Análisis Matemático I', carrera: 'Profesorado' }]
const curso = { id: 4, nombre: 'Análisis I, comisión B', programaId: 5, programa: 'Análisis Matemático I', linkVigente: true, venceEl: '2027-01-19T12:00:00.000Z', creadoEl: '2026-12-20T12:00:00.000Z' }

beforeEach(() => {
  // L21-b: el aviso del link depende del día; solo se fija `Date` (userEvent y waitFor siguen con los timers reales).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-27T15:00:00.000Z'))
  pedirJson.mockReset()
  push.mockReset()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** L28-c (C453): con el link vigente «Nuevo link» pregunta antes; con el link vencido no. */
async function pedirLinkNuevo(boton: HTMLElement) {
  await userEvent.click(boton)
  const si = screen.queryByRole('button', { name: T.docente.link.confirmar.si })
  if (si) await userEvent.click(si)
}

describe('CursosDocente (BZ2)', () => {
  it('sin programas de nivel Superior publicados no hay formulario y lo explica', () => {
    render(<CursosDocente cursosIniciales={[]} programas={[]} />)
    expect(screen.getByText(/Todavía no hay programas de nivel Superior/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear curso' })).toBeNull()
  })

  it('crea un curso y muestra el link UNA vez, con el origen y el token del servidor', async () => {
    pedirJson.mockResolvedValue({ data: { id: 9, token: TOKEN, slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[]} programas={programas} />)
    await userEvent.type(screen.getByLabelText('Nombre del curso'), 'Análisis I')
    await userEvent.selectOptions(screen.getByLabelText('Programa'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    const [url, init] = pedirJson.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/teacher/institucion/cursos')
    expect(JSON.parse(init.body as string)).toEqual({ nombre: 'Análisis I', programaId: 5 })
    const campo = (await screen.findByLabelText('Link del curso')) as HTMLInputElement
    expect(campo.value).toBe(`${window.location.origin}/i/demo/c/${TOKEN}`)
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(campo.value)
    expect(await screen.findByRole('button', { name: 'Link copiado' })).toBeTruthy()
  })

  it('P0-1: al crear, el foco va al link nuevo, se anuncia con role=status, la tarjeta se resalta y «Copiar link» es la principal', async () => {
    pedirJson.mockResolvedValue({ data: { id: 9, token: TOKEN, slug: 'demo', venceEl: '2027-01-19T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    await userEvent.type(screen.getByLabelText('Nombre del curso'), 'Análisis I')
    await userEvent.selectOptions(screen.getByLabelText('Programa'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    const campo = (await screen.findByLabelText('Link del curso')) as HTMLInputElement
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(screen.getByRole('status').textContent).toBe('Curso «Análisis I» creado. Copiá el link ahora.')
    const tarjeta = document.querySelector('[data-curso="9"]') as HTMLElement
    expect(tarjeta.className).toContain('border-accion-tenue-borde')
    expect(tarjeta.className).toContain('bg-accion-tenue')
    expect((document.querySelector('[data-curso="4"]') as HTMLElement).className).not.toContain('bg-accion-tenue')
    // P2-1: con un link nuevo en pantalla, «Copiar link» es la principal y «Ver seguimiento» la secundaria
    expect(within(tarjeta).getByRole('button', { name: 'Copiar link' }).className).toContain('bg-accion')
    expect(within(tarjeta).getByRole('link', { name: /Ver seguimiento/ }).className).not.toContain('bg-accion ')
    // sin link, «Ver seguimiento» es la principal
    expect(within(document.querySelector('[data-curso="4"]') as HTMLElement).getByRole('link', { name: /Ver seguimiento/ }).className).toContain('bg-accion')
  })

  it('P2-7: con el formulario vacío, el foco va al campo con aria-invalid', async () => {
    render(<CursosDocente cursosIniciales={[]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Nombre del curso')))
    await userEvent.type(screen.getByLabelText('Nombre del curso'), 'X')
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Programa')))
    expect(screen.getByLabelText('Programa').getAttribute('aria-invalid')).toBe('true')
  })

  it('pide nombre y programa antes de ir al servidor', async () => {
    render(<CursosDocente cursosIniciales={[]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Escribí un nombre')
    await userEvent.type(screen.getByLabelText('Nombre del curso'), 'X')
    await userEvent.click(screen.getByRole('button', { name: 'Crear curso' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Elegí un programa')
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('un curso ya creado no muestra el link (no se puede volver a ver) sino hasta cuándo sirve; «Nuevo link» lo arma y lo muestra una vez', async () => {
    pedirJson.mockResolvedValue({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-25T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    expect(screen.queryByLabelText('Link del curso')).toBeNull()
    expect(screen.getByText(/El link sirve hasta/)).toBeTruthy()
    await pedirLinkNuevo(screen.getByRole('button', { name: 'Nuevo link' }))
    const [url, init] = pedirJson.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/teacher/institucion/cursos/4')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ accion: 'renovar_link' })
    expect(((await screen.findByLabelText('Link del curso')) as HTMLInputElement).value).toContain(`/i/demo/c/${TOKEN}`)
  })

  it('un link vencido lo dice', () => {
    render(<CursosDocente cursosIniciales={[{ ...curso, linkVigente: false }]} programas={programas} />)
    expect(screen.getByText(/El link ya no sirve/)).toBeTruthy()
  })

  it('NO muestra quién se sumó ni cuántos: la pantalla no tiene números de alumnos', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    expect(within(tarjeta).queryByText(/\d+ alumn/i)).toBeNull()
    expect(tarjeta.textContent).not.toMatch(/se sumaron|entraron|no comparten/i)
  })

  it('cerrar pide confirmar con el nombre del curso y dice que suelta a todos; al confirmar, el curso se va', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar curso' }))
    expect(await screen.findByText('¿Cerrar el curso «Análisis I, comisión B»?')).toBeTruthy()
    expect(screen.getByText(/todos tus alumnos salen del curso/)).toBeTruthy()
    // L48-8: al abrir solo se lee lo del plan; antes de confirmar no se escribe nada.
    expect(pedirJson.mock.calls.filter(([, i]) => i)).toHaveLength(0)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cerrar el curso' }))
    const [url, init] = pedirJson.mock.calls.find(([, i]) => i) as [string, RequestInit]
    expect(url).toBe('/api/teacher/institucion/cursos/4')
    expect(JSON.parse(init.body as string)).toEqual({ accion: 'cerrar' })
    expect(await screen.findByText(/Listo: cerraste el curso/)).toBeTruthy()
    expect(document.querySelector('[data-curso="4"]')).toBeNull()
  })

  it('si cerrar falla, el diálogo sigue con el error', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar curso' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar el curso' }))
    expect((await screen.findByText(/No pudimos cerrar el curso/)).textContent).toBeTruthy()
    expect(document.querySelector('[data-curso="4"]')).toBeTruthy()
  })
})

describe('CursosDocente · DE1 «Nuevo link» y «Copiar link»', () => {
  const otro = { ...curso, id: 7, nombre: 'Álgebra, comisión A' }
  const respuesta = (token: string) => ({ data: { token, slug: 'demo', venceEl: '2027-01-25T12:00:00.000Z' } })
  function diferido() {
    let resolver!: (v: unknown) => void
    const promesa = new Promise((r) => { resolver = r })
    return { promesa, resolver }
  }

  it('la carrera: resolver A no rehabilita el botón de B', async () => {
    const a = diferido()
    const b = diferido()
    pedirJson.mockReturnValueOnce(a.promesa).mockReturnValueOnce(b.promesa)
    render(<CursosDocente cursosIniciales={[curso, otro]} programas={programas} />)
    const botonDe = (id: number) => within(document.querySelector(`[data-curso="${id}"]`) as HTMLElement).getByRole('button', { name: new RegExp(`Nuevo link|${T.docente.link.generando}`) }) as HTMLButtonElement
    await pedirLinkNuevo(botonDe(4))
    await pedirLinkNuevo(botonDe(7))
    a.resolver(respuesta('A'.repeat(43)))
    await waitFor(() => expect(within(document.querySelector('[data-curso="4"]') as HTMLElement).getByLabelText('Link del curso')).toBeTruthy())
    expect(botonDe(7).disabled).toBe(true)
    b.resolver(respuesta('B'.repeat(43)))
    await waitFor(() => expect(botonDe(7).disabled).toBe(false))
  })

  it('dos renovaciones del mismo curso que vuelven en desorden: gana la última pedida', async () => {
    const primera = diferido()
    const segunda = diferido()
    pedirJson.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa)
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    const boton = within(tarjeta).getByRole('button', { name: new RegExp(`Nuevo link|${T.docente.link.generando}`) }) as HTMLButtonElement
    await userEvent.click(boton)
    // doble toque en el «sí» antes del primer render: los dos clics caen dentro del mismo lote
    const si = screen.getByRole('button', { name: T.docente.link.confirmar.si })
    act(() => {
      si.click()
      si.click()
    })
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(2))
    segunda.resolver(respuesta('S'.repeat(43)))
    await waitFor(() => expect((within(tarjeta).getByLabelText('Link del curso') as HTMLInputElement).value).toContain('S'.repeat(43)))
    primera.resolver(respuesta('P'.repeat(43)))
    await new Promise((r) => setTimeout(r, 20))
    expect((within(tarjeta).getByLabelText('Link del curso') as HTMLInputElement).value).toContain('S'.repeat(43))
  })

  it('el anuncio: tras renovar, el status dice «listo» y el foco está en el campo; una segunda renovación lo vuelve a anunciar', async () => {
    pedirJson.mockResolvedValueOnce(respuesta('A'.repeat(43))).mockResolvedValueOnce(respuesta('B'.repeat(43)))
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    const textos: string[] = []
    const obs = new MutationObserver(() => textos.push(screen.getByRole('status').textContent ?? ''))
    obs.observe(screen.getByRole('status'), { childList: true, characterData: true, subtree: true })
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    const campo = (await within(tarjeta).findByLabelText('Link del curso')) as HTMLInputElement
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(screen.getByRole('status').textContent).toBe(T.docente.link.listo)
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    await waitFor(() => expect(campo.value).toContain('B'.repeat(43)))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.docente.link.listo))
    obs.disconnect()
    expect(textos.filter((t) => t === T.docente.link.listo).length).toBe(2)
    expect(textos).toContain('')
  })

  it('el foco no salta: si la docente ya está en otro control cuando llega la respuesta, no se lo roba', async () => {
    const a = diferido()
    pedirJson.mockReturnValueOnce(a.promesa)
    render(<CursosDocente cursosIniciales={[curso, otro]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    const otroBoton = within(document.querySelector('[data-curso="7"]') as HTMLElement).getByRole('button', { name: 'Cerrar curso' })
    otroBoton.focus()
    a.resolver(respuesta('A'.repeat(43)))
    await within(tarjeta).findByLabelText('Link del curso')
    await new Promise((r) => setTimeout(r, 20))
    expect(document.activeElement).toBe(otroBoton)
  })

  it('si renovar falla, el foco vuelve al botón «Nuevo link» de ese curso; si estaba en otro control, no se toca', async () => {
    const a = diferido()
    const b = diferido()
    pedirJson.mockReturnValueOnce(a.promesa).mockReturnValueOnce(b.promesa)
    render(<CursosDocente cursosIniciales={[curso, otro]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    // el navegador suelta el foco del botón deshabilitado; jsdom no, así que se lo lleva a `body`
    document.body.tabIndex = -1
    document.body.focus()
    expect(document.activeElement).toBe(document.body)
    a.resolver({ error: 'x' })
    await waitFor(() => expect(document.activeElement).toBe(within(tarjeta).getByRole('button', { name: 'Nuevo link' })))
    // con el foco en otro control, queda ahí
    const tarjeta7 = document.querySelector('[data-curso="7"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta7).getByRole('button', { name: 'Nuevo link' }))
    const cerrar = within(tarjeta).getByRole('button', { name: 'Cerrar curso' })
    cerrar.focus()
    b.resolver({ error: 'x' })
    await within(tarjeta7).findByRole('alert')
    await new Promise((r) => setTimeout(r, 20))
    expect(document.activeElement).toBe(cerrar)
  })

  it('copiar con éxito y después con falla: el status queda vacío (ya no dice «copiado»)', async () => {
    pedirJson.mockResolvedValue(respuesta('A'.repeat(43)))
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    await within(tarjeta).findByLabelText('Link del curso')
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Copiar link' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.docente.link.copiado))
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    await userEvent.click(within(tarjeta).getByRole('button', { name: /Copiar link|Link copiado/ }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''))
  })

  it('el status es solo para lectores de pantalla: lleva sr-only', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    expect(screen.getByRole('status').classList.contains('sr-only')).toBe(true)
  })

  it('copiar: con éxito la región dice «copiado»; si falla, el foco va al campo con el texto seleccionado', async () => {
    pedirJson.mockResolvedValue(respuesta('A'.repeat(43)))
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="4"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    const campo = (await within(tarjeta).findByLabelText('Link del curso')) as HTMLInputElement
    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Copiar link' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(T.docente.link.copiado))
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    campo.blur()
    await userEvent.click(within(tarjeta).getByRole('button', { name: /Copiar link|Link copiado/ }))
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.selectionStart).toBe(0)
    expect(campo.selectionEnd).toBe(campo.value.length)
  })

  it('los nombres: cada botón repetido apunta con aria-describedby al h2 de su tarjeta y el nombre accesible no cambia', async () => {
    pedirJson.mockResolvedValue(respuesta('A'.repeat(43)))
    render(<CursosDocente cursosIniciales={[curso, otro]} programas={programas} />)
    for (const c of [curso, otro]) {
      const tarjeta = document.querySelector(`[data-curso="${c.id}"]`) as HTMLElement
      if (c.id === 4) await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
      await within(tarjeta).findByRole('button', { name: c.id === 4 ? 'Copiar link' : 'Nuevo link' })
      const nombres = c.id === 4 ? ['Copiar link', 'Nuevo link', 'Cerrar curso'] : ['Nuevo link', 'Cerrar curso']
      const h2 = tarjeta.querySelector('h2') as HTMLElement
      for (const n of nombres) {
        const b = within(tarjeta).getByRole('button', { name: n })
        expect(b.getAttribute('aria-describedby')).toBe(h2.id)
      }
      expect(h2.id).toBeTruthy()
      expect(h2.textContent).toBe(c.nombre)
    }
  })
})

describe('CursosDocente · la sugerencia de temas (CR2)', () => {
  it('vigente: la línea con la fecha y sin «Sugerir de nuevo»', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} sugerencias={{ 4: { estado: 'vigente', venceEl: '2026-12-25T15:00:00.000Z' } }} />)
    expect(screen.getByText('Sugeriste temas hasta el 25 de diciembre.')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Sugerir de nuevo/ })).toBeNull()
  })
  it('vencida: la línea y el enlace al seguimiento con #sugerir', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} sugerencias={{ 4: { estado: 'vencida', vencioEl: '2026-12-18T15:00:00.000Z' } }} />)
    expect(screen.getByText('Tu sugerencia de temas venció el 18 de diciembre.')).toBeTruthy()
    const enlace = screen.getByRole('link', { name: 'Sugerir de nuevo temas a Análisis I, comisión B' })
    expect(enlace.getAttribute('href')).toBe('/teacher/institucion/seguimiento?curso=4#sugerir')
  })
  it('sin sugerencia: nada nuevo', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    expect(screen.queryByText(/sugerencia de temas|Sugeriste/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Sugerir de nuevo/ })).toBeNull()
  })
  it('CR6b · la vencida lleva ícono y texto fuerte, y va primera; el resto conserva su orden', () => {
    const otro = (id: number, nombre: string) => ({ ...curso, id, nombre })
    render(
      <CursosDocente
        cursosIniciales={[otro(1, 'Uno'), otro(2, 'Dos'), otro(3, 'Tres')]}
        programas={programas}
        sugerencias={{ 1: { estado: 'vigente', venceEl: '2026-12-25T15:00:00.000Z' }, 3: { estado: 'vencida', vencioEl: '2026-12-18T15:00:00.000Z' } }}
      />,
    )
    const ids = Array.from(document.querySelectorAll('[data-curso]')).map((e) => e.getAttribute('data-curso'))
    expect(ids).toEqual(['3', '1', '2'])
    const linea = document.querySelector('[data-sugerencia-del-curso="vencida"]')!
    expect(linea.querySelector('[data-icono-vencida]')).toBeTruthy()
    expect(linea.className).toContain('text-texto')
    expect(linea.className).not.toContain('text-texto-suave')
  })
})

describe('CursosDocente · L11-3 el puente hacia Armar', () => {
  const nombre = `Armar una tarea con este programa: ${curso.nombre}`

  it('sin disponibilidad del servidor, o con otro programa, no hay botón', () => {
    const { unmount } = render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    expect(screen.queryByText('Armar una tarea con este programa')).toBeNull()
    unmount()
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} programasParaArmar={[99]} />)
    expect(screen.queryByText('Armar una tarea con este programa')).toBeNull()
  })

  it('prepara la materia una sola vez y lleva a Armar con ella', async () => {
    let responder: (x: unknown) => void = () => {}
    pedirJson.mockReturnValue(new Promise((r) => (responder = r)))
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} programasParaArmar={[5]} />)
    const boton = screen.getByRole('button', { name: nombre })
    await userEvent.click(boton)
    await userEvent.click(boton)
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(pedirJson).toHaveBeenCalledWith('/api/teacher/institucion/cursos/4/materia', { method: 'POST' })
    expect(boton.textContent).toBe('Preparando la materia…')
    expect(boton.getAttribute('aria-label')).toBe('Preparando la materia…')
    expect(screen.getByRole('status').textContent).toBe('Preparando la materia…')
    await act(async () => responder({ data: { materiaId: 31 } }))
    expect(push).toHaveBeenCalledWith('/teacher?seccion=tareas&armar=1&materia=31')
  })

  it('mientras prepara no pierde el foco: aria-disabled y no disabled, y si falla el foco sigue ahí', async () => {
    let responder: (x: unknown) => void = () => {}
    pedirJson.mockReturnValue(new Promise((r) => (responder = r)))
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} programasParaArmar={[5]} />)
    const boton = screen.getByRole('button', { name: nombre }) as HTMLButtonElement
    await userEvent.click(boton)
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    expect(boton.disabled).toBe(false)
    expect(document.activeElement).toBe(boton)
    await act(async () => responder({ error: 'x' }))
    expect(boton.getAttribute('aria-disabled')).toBe('false')
    expect(document.activeElement).toBe(boton)
  })

  it('si falla lo dice en una alerta y se puede volver a probar', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} programasParaArmar={[5]} />)
    await userEvent.click(screen.getByRole('button', { name: nombre }))
    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos preparar la materia. Probá de nuevo.')
    await userEvent.click(screen.getByRole('button', { name: nombre }))
    expect(pedirJson).toHaveBeenCalledTimes(2)
    expect(push).not.toHaveBeenCalled()
  })
})

describe('CursosDocente · L21-b el link avisa antes de vencer', () => {
  const de = (id: number, venceEl: string, linkVigente = true) => ({ ...curso, id, nombre: `Curso ${id}`, venceEl, linkVigente })
  const orden = () => Array.from(document.querySelectorAll('[data-curso]')).map((e) => e.getAttribute('data-curso'))
  const linea = (id: number) => document.querySelector(`[data-curso="${id}"] [data-link-del-curso]`) as HTMLElement
  const enTresDias = '2026-12-30T15:00:00.000Z'
  const enVeinte = '2027-01-16T15:00:00.000Z'

  it('a 3 días: primero, con reloj, texto fuerte y la línea nueva', () => {
    render(<CursosDocente cursosIniciales={[de(1, enVeinte), de(2, enTresDias)]} programas={programas} />)
    expect(orden()).toEqual(['2', '1'])
    expect(linea(2).textContent).toBe('El link vence el 30 de diciembre. Armá uno nuevo y volvé a pasarlo.')
    expect(linea(2).querySelector('[data-icono-link]')).toBeTruthy()
    expect(linea(2).className).toContain('text-texto')
    expect(linea(2).className).not.toContain('text-texto-suave')
  })
  it('a 20 días: como siempre', () => {
    render(<CursosDocente cursosIniciales={[de(1, enVeinte)]} programas={programas} />)
    expect(linea(1).textContent).toBe(T.docente.link.vigente('16 de enero'))
    expect(linea(1).className).toContain('text-texto-suave')
    expect(linea(1).querySelector('[data-icono-link]')).toBeNull()
  })
  it('vencido hace 2 días: primero, con reloj y el texto de siempre; hace 10, como hoy', () => {
    render(<CursosDocente cursosIniciales={[de(1, enVeinte), de(2, '2026-12-17T15:00:00.000Z', false), de(3, '2026-12-25T15:00:00.000Z', false)]} programas={programas} />)
    expect(orden()).toEqual(['3', '1', '2'])
    expect(linea(3).textContent).toBe(T.docente.link.vencido)
    expect(linea(3).querySelector('[data-icono-link]')).toBeTruthy()
    expect(linea(2).textContent).toBe(T.docente.link.vencido)
    expect(linea(2).querySelector('[data-icono-link]')).toBeNull()
    expect(linea(2).className).toContain('text-texto-suave')
  })
  it('el link va antes que la sugerencia vencida', () => {
    render(<CursosDocente cursosIniciales={[de(1, enVeinte), de(2, enVeinte), de(3, enTresDias)]} programas={programas} sugerencias={{ 2: { estado: 'vencida', vencioEl: '2026-12-25T15:00:00.000Z' } }} />)
    expect(orden()).toEqual(['3', '2', '1'])
  })
  it('el día lo pone el servidor, no el reloj del celular', () => {
    vi.setSystemTime(new Date('2027-01-14T15:00:00.000Z'))
    render(<CursosDocente cursosIniciales={[de(1, enVeinte)]} programas={programas} ahoraDelServidor="2026-12-27T15:00:00.000Z" />)
    expect(linea(1).textContent).toBe(T.docente.link.vigente('16 de enero'))
    cleanup()
    vi.setSystemTime(new Date('2026-12-01T15:00:00.000Z'))
    render(<CursosDocente cursosIniciales={[de(1, enTresDias)]} programas={programas} ahoraDelServidor="2026-12-27T15:00:00.000Z" />)
    expect(linea(1).textContent).toBe(T.docente.link.porVencer('30 de diciembre'))
  })
  const botonNuevo = (id: number) => within(document.querySelector(`[data-curso="${id}"]`) as HTMLElement).getByRole('button', { name: T.docente.link.nuevo })
  /** La fila de botones es la que tiene «Cerrar curso». */
  const fila = (id: number) => within(document.querySelector(`[data-curso="${id}"]`) as HTMLElement).getByRole('button', { name: T.docente.cerrar.boton }).parentElement as HTMLElement

  it.each([
    ['por vencer', enTresDias, true],
    ['vencido hace poco', '2026-12-25T15:00:00.000Z', false],
  ])('L23-a (C427) · %s: «Nuevo link» va con la línea del reloj y no en la fila de botones', (_, venceEl, vigente) => {
    render(<CursosDocente cursosIniciales={[de(1, venceEl, vigente)]} programas={programas} />)
    expect(botonNuevo(1).parentElement).toBe(linea(1).parentElement)
    expect(fila(1).contains(botonNuevo(1))).toBe(false)
    expect(fila(1).contains(linea(1))).toBe(false)
  })
  it('L23-a (C427) · por vencer: el aviso va antes del botón, una sola vez', () => {
    render(<CursosDocente cursosIniciales={[de(1, enTresDias)]} programas={programas} />)
    expect(screen.getByText(T.docente.link.aviso).compareDocumentPosition(botonNuevo(1)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const titulo = screen.getByRole('heading', { name: 'Curso 1' }).id
    expect(botonNuevo(1).getAttribute('aria-describedby')).toBe(`${titulo} ${screen.getByText(T.docente.link.aviso).id}`)
  })
  it.each([
    ['vencido hace poco', '2026-12-25T15:00:00.000Z'],
    ['vencido hace mucho', '2026-12-17T15:00:00.000Z'],
  ])('L23-a (C427) · %s: sin el aviso, el anterior ya no sirve', (_, venceEl) => {
    render(<CursosDocente cursosIniciales={[de(1, venceEl, false)]} programas={programas} />)
    expect(screen.queryByText(T.docente.link.aviso)).toBeNull()
    expect(botonNuevo(1).getAttribute('aria-describedby')).toBe(screen.getByRole('heading', { name: 'Curso 1' }).id)
  })
  it('L23-a (C427) · vigente o vencido hace mucho: «Nuevo link» sigue en la fila de botones', () => {
    render(<CursosDocente cursosIniciales={[de(1, enVeinte), de(2, '2026-12-17T15:00:00.000Z', false)]} programas={programas} />)
    for (const id of [1, 2]) expect(fila(id).contains(botonNuevo(id))).toBe(true)
  })
  it('L23-a (C427) · al renovar desde arriba, «Nuevo link» vuelve a la fila', async () => {
    pedirJson.mockResolvedValue({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-26T15:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[de(1, enTresDias)]} programas={programas} />)
    await pedirLinkNuevo(botonNuevo(1))
    const campo = await screen.findByLabelText('Link del curso')
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(fila(1).contains(botonNuevo(1))).toBe(true)
  })
  it('L23-a (C427) · con error al renovar desde arriba: la alerta junto al botón y el foco vuelve a él', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    render(<CursosDocente cursosIniciales={[de(1, enTresDias)]} programas={programas} />)
    await pedirLinkNuevo(botonNuevo(1))
    expect((await screen.findByRole('alert')).parentElement).toBe(botonNuevo(1).parentElement)
    await waitFor(() => expect(document.activeElement).toBe(botonNuevo(1)))
  })

  it('al renovar, el aviso se va y la tarjeta no cambia de lugar', async () => {
    pedirJson.mockResolvedValue({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-26T15:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[de(1, enVeinte), de(2, enTresDias)]} programas={programas} />)
    const tarjeta = document.querySelector('[data-curso="2"]') as HTMLElement
    await pedirLinkNuevo(within(tarjeta).getByRole('button', { name: 'Nuevo link' }))
    await within(tarjeta).findByLabelText('Link del curso')
    expect(screen.queryByText(/volvé a pasarlo/)).toBeNull()
    expect(orden()).toEqual(['2', '1'])
  })
})

describe('CursosDocente · L28-c (C453) «Nuevo link» pide confirmar', () => {
  const botonNuevo = () => screen.getByRole('button', { name: T.docente.link.nuevo })
  const vigente = { ...curso, venceEl: '2027-01-19T12:00:00.000Z' }

  it('con el link vigente pregunta y no pide nada hasta confirmar', async () => {
    pedirJson.mockResolvedValue({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-25T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[vigente]} programas={programas} />)
    await userEvent.click(botonNuevo())
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText(/^¿Armar un link nuevo/)).toBeTruthy()
    expect(within(dialogo).getByText('El que ya pasaste deja de servir. No saca a nadie que ya se sumó.')).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
    await userEvent.click(within(dialogo).getByRole('button', { name: T.docente.link.confirmar.si }))
    const campo = await screen.findByLabelText('Link del curso')
    expect(pedirJson).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(document.activeElement).toBe(campo))
  })

  it('al cancelar no pide nada y el foco vuelve a «Nuevo link»', async () => {
    render(<CursosDocente cursosIniciales={[vigente]} programas={programas} />)
    const boton = botonNuevo()
    await userEvent.click(boton)
    await userEvent.click(await screen.findByRole('button', { name: T.docente.link.confirmar.no }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con Escape, lo mismo', async () => {
    render(<CursosDocente cursosIniciales={[vigente]} programas={programas} />)
    const boton = botonNuevo()
    await userEvent.click(boton)
    await screen.findByRole('alertdialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(boton))
    // L48-8: la única llamada es la lectura del plan al abrir.
    expect(pedirJson.mock.calls.filter(([, i]) => i)).toHaveLength(0)
  })

  it('con el link vencido no pregunta: lo arma directo', async () => {
    pedirJson.mockResolvedValue({ data: { token: TOKEN, slug: 'demo', venceEl: '2027-01-25T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[{ ...curso, linkVigente: false, venceEl: '2026-12-25T15:00:00.000Z' }]} programas={programas} />)
    await userEvent.click(botonNuevo())
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(pedirJson).toHaveBeenCalledTimes(1)
  })
})

describe('CursosDocente · L29 (C454) el foco de «Cerrar curso»', () => {
  const abrir = async () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    const boton = screen.getByRole('button', { name: T.docente.cerrar.boton })
    await userEvent.click(boton)
    await screen.findByRole('alertdialog')
    return boton
  }

  it.each(['cancelar', 'Escape'])('al salir con %s vuelve al botón', async (como) => {
    const boton = await abrir()
    if (como === 'Escape') await userEvent.keyboard('{Escape}')
    else await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.cancelar }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
    // L48-8: la única llamada es la lectura del plan al abrir.
    expect(pedirJson.mock.calls.filter(([, i]) => i)).toHaveLength(0)
  })

  it('si falló y después cancela, vuelve al botón', async () => {
    pedirJson.mockResolvedValue({ error: 'x' })
    const boton = await abrir()
    await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.confirmar }))
    await screen.findByRole('alert')
    await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.cancelar }))
    await waitFor(() => expect(document.activeElement).toBe(boton))
  })})

describe('CursosDocente · L37 (C514) copiar y el foco al cerrar', () => {
  it('si copiar falla, se ve el aviso; al copiar bien, se va', async () => {
    pedirJson.mockResolvedValue({ data: { token: 'A'.repeat(43), slug: 'demo', venceEl: '2027-01-25T12:00:00.000Z' } })
    render(<CursosDocente cursosIniciales={[{ ...curso, linkVigente: false, venceEl: '2020-01-01T12:00:00.000Z' }]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.link.nuevo }))
    const copiar = await screen.findByRole('button', { name: T.docente.link.copiar })
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } })
    await userEvent.click(copiar)
    expect((await screen.findByRole('alert')).textContent).toBe(INSTITUCION.noPudimosCopiar)
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    await userEvent.click(copiar)
    await waitFor(() => expect(screen.queryByText(INSTITUCION.noPudimosCopiar)).toBeNull())
  })

  const cerrarElCurso = async (id: number) => {
    await userEvent.click(within(document.querySelector(`[data-curso="${id}"]`) as HTMLElement).getByRole('button', { name: T.docente.cerrar.boton }))
    await userEvent.click(await screen.findByRole('button', { name: T.docente.cerrar.confirmar }))
    await waitFor(() => expect(document.querySelector(`[data-curso="${id}"]`)).toBeNull())
  }

  it('al cerrar un curso, el foco va al título del que sigue', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<CursosDocente cursosIniciales={[curso, { ...curso, id: 7, nombre: 'Álgebra' }]} programas={programas} />)
    await cerrarElCurso(4)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Álgebra' })))
  })

  it('al cerrar el único curso, el foco va a «Crear un curso»', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    await cerrarElCurso(4)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: T.docente.crear.titulo })))
  })
})

describe('CursosDocente · L37-a (C510) los cerrados', () => {
  const cerrados = [
    { id: 2, nombre: 'Comisión A', programa: 'Álgebra', cerradoEl: '2026-12-01T12:00:00.000Z', motivo: 'archivo' as const },
    { id: 3, nombre: 'Comisión C', programa: 'Álgebra', cerradoEl: '2026-11-02T12:00:00.000Z', motivo: null },
  ]
  const lista = () => document.querySelector('[data-cursos-cerrados]') as HTMLDetailsElement
  const fila = (id: number) => document.querySelector(`[data-curso-cerrado="${id}"]`)!.textContent

  it('sin cursos cerrados no hay lista', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    expect(lista()).toBeNull()
  })

  it('van en una lista plegada «Cerrados», con el motivo cuando se sabe y si no solo la fecha', () => {
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} cerradosIniciales={cerrados} />)
    expect(lista().open).toBe(false)
    expect(lista().querySelector('summary')!.textContent).toContain('Cerrados (2)')
    expect(fila(2)).toContain('Cerrado el 1 de diciembre de 2026: se archivó el programa.')
    expect(fila(3)).toContain('Cerrado el 2 de noviembre de 2026.')
    expect(fila(3)).not.toContain(':')
  })

  it('con solo cerrados no dice que nunca armó un curso', () => {
    render(<CursosDocente cursosIniciales={[]} programas={programas} cerradosIniciales={cerrados} />)
    expect(screen.queryByText(T.docente.vacio.titulo)).toBeNull()
    expect(screen.getByRole('heading', { name: 'No tenés cursos abiertos' })).toBeTruthy()
  })

  it('el que cerrás pasa a la lista como «lo cerraste vos»', async () => {
    pedirJson.mockResolvedValue({ data: { ok: true } })
    render(<CursosDocente cursosIniciales={[curso]} programas={programas} />)
    await userEvent.click(screen.getByRole('button', { name: T.docente.cerrar.boton }))
    await userEvent.click(await screen.findByRole('button', { name: T.docente.cerrar.confirmar }))
    await waitFor(() => expect(lista()).not.toBeNull())
    expect(fila(4)).toContain('lo cerraste vos.')
  })
})
