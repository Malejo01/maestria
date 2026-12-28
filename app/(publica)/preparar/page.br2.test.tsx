// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const { getViewer, redirect, push, replace, publicado, materiaDe, pedido, signIn } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  redirect: vi.fn((destino: string) => {
    throw new Error(`REDIRECT:${destino}`)
  }),
  push: vi.fn(),
  replace: vi.fn(),
  publicado: vi.fn(),
  materiaDe: vi.fn(),
  pedido: vi.fn(),
  signIn: vi.fn(() => Promise.resolve(undefined)),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('next-auth/react', () => ({ signIn, getProviders: async () => ({ google: {} }) }))
vi.mock('next/navigation', () => ({ redirect, useRouter: () => ({ push, replace, refresh: vi.fn() }) }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPublicadoPorSlug: publicado }))
vi.mock('@/lib/materia-del-programa-server', () => ({ materiaDelProgramaDe: materiaDe }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: pedido }))

import PrepararPage from './page'
import { limitesDeLaFechaDeExamen } from '@/lib/autodidacta'
import { PREPARAR } from '@/lib/textos'

/** Una fecha a `dias` días de hoy: los tests no dependen del día en que corren. */
const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
const FECHA_VALIDA = enDias(60)

const SLUG = 'abcdefg'
const PROGRAMA = { id: 7, slug: SLUG, nombre: 'Didáctica General', carrera: 'Profesorado de Primaria', anio: 2, estado: 'publicado' }
/** jsdom no renderiza componentes asíncronos del servidor: se resuelve el de `PaginaDelPrograma` a mano (si lanza un redirect, rechaza igual). */
const abrir = async (params: Record<string, string | string[] | undefined>) => {
  const elemento = await PrepararPage({ searchParams: Promise.resolve(params) })
  const { type, props } = elemento as { type: unknown; props: Record<string, unknown> }
  return render(typeof type === 'function' ? await (type as (p: Record<string, unknown>) => Promise<React.ReactNode>)(props) : elemento)
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  getViewer.mockResolvedValue(null)
  publicado.mockResolvedValue(PROGRAMA)
  materiaDe.mockResolvedValue(null)
  pedido.mockResolvedValue({ data: { id: 91 } })
})
afterEach(cleanup)

describe('/preparar?programa= · BR2 · el link no sirve', () => {
  it('slug inexistente, archivado, borrador o sin la 071: «Este link ya no está activo»', async () => {
    publicado.mockResolvedValue(null)
    await abrir({ programa: SLUG })
    expect(screen.getByRole('heading', { name: 'Este link ya no está activo. Pedile uno nuevo a quien te lo pasó.' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Entrá con Google' })).toBeNull()
    // BR12 · Tiene una salida: preparar la materia por su cuenta.
    expect(screen.getByRole('link', { name: 'Preparar mi materia por mi cuenta' }).getAttribute('href')).toBe('/preparar')
  })

  it('un slug con basura no consulta la base y dice lo mismo', async () => {
    await abrir({ programa: '<script>alert(1)</script>' })
    expect(publicado).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: /ya no está activo/ })).toBeTruthy()
  })

  it('también lo ve quien tiene sesión', async () => {
    getViewer.mockResolvedValue({ id: 'sofi', isGuest: false })
    publicado.mockResolvedValue(null)
    await abrir({ programa: SLUG })
    expect(screen.getByRole('heading', { name: /ya no está activo/ })).toBeTruthy()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('LS213b · con sesión, la columna del programa inactivo también va centrada (mx-auto)', async () => {
    getViewer.mockResolvedValue({ id: 'sofi', isGuest: false })
    publicado.mockResolvedValue(null)
    const { container } = await abrir({ programa: SLUG })
    expect((container.querySelector('[data-preparar="programa-inactivo"]') as HTMLElement).className).toContain('mx-auto')
  })
})

describe('/preparar?programa= · BR2 · sin cuenta', () => {
  it('muestra la materia y su carrera, 3 líneas y «Entrá con Google» que vuelve con el programa y el código', async () => {
    await abrir({ programa: SLUG, codigo: 'inst-2027' })
    expect(screen.getByRole('heading', { name: 'Didáctica General' })).toBeTruthy()
    expect(screen.getByText('Profesorado de Primaria · 2.º año')).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    // BR12 · El código se ve aplicado al sacar el pase, no «al subir tu materia» (acá no se sube nada).
    expect(screen.getByText('El código INST-2027 se aplica cuando saques el pase.')).toBeTruthy()
    expect(screen.queryByText(/cuando subas tu materia/)).toBeNull()
    // BR12 · Una línea dice para qué hace falta la cuenta, y el folleto no repite «sin nota y a tu ritmo» dos veces.
    expect(screen.getByText('Para guardar tu avance.')).toBeTruthy()
    expect(screen.getByText('El temario ya está cargado: vos solo elegís cuándo rendís.')).toBeTruthy()
    expect((document.body.textContent ?? '').match(/sin nota y a tu ritmo/g)).toHaveLength(1)
    const entrar = screen.getByRole('link', { name: 'Entrá con Google' })
    expect(entrar.getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=' + encodeURIComponent('/preparar?programa=abcdefg&codigo=INST-2027'))
    // Todavía no pregunta nada ni ofrece compartir: eso es después de entrar.
    expect(screen.queryByText('¿Cuándo rendís?')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('un código con basura se ignora y la vuelta lleva solo el programa', async () => {
    await abrir({ programa: SLUG, codigo: '<x>' })
    expect(screen.queryByText(/se aplica cuando saques el pase/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Entrá con Google' }).getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=' + encodeURIComponent('/preparar?programa=abcdefg'))
  })

  it('al entrar deja el programa y el código recordados para la bienvenida', async () => {
    await abrir({ programa: SLUG, codigo: 'inst-2027' })
    fireEvent.click(screen.getByRole('link', { name: 'Entrá con Google' }))
    // LS439 · El `signIn` real navega a Google y jsdom avisa «Not implemented»: se cambia por un espía y se mira que se pidió con el proveedor y la vuelta.
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: expect.stringContaining(`/preparar?programa=${SLUG}`) }))
    expect(JSON.parse(localStorage.getItem('maestria:programa-del-link') as string).slug).toBe(SLUG)
    expect(sessionStorage.getItem('maestria:codigo-del-link')).toBe('INST-2027')
  })

  it('un invitado ve la entrada, no el formulario', async () => {
    getViewer.mockResolvedValue({ id: 'g', isGuest: true })
    await abrir({ programa: SLUG })
    expect(screen.getByRole('link', { name: 'Entrá con Google' })).toBeTruthy()
    expect(materiaDe).not.toHaveBeenCalled()
  })

  it('no se indexa (la página ya lo declara) y no pide edad', async () => {
    await abrir({ programa: SLUG })
    expect(document.body.textContent).not.toMatch(/mayor de 18|edad/i)
  })
})

describe('/preparar?programa= · BR2 · con cuenta', () => {
  beforeEach(() => getViewer.mockResolvedValue({ id: 'sofi', isGuest: false }))

  it('si ya tiene la materia de ese programa, va a ella (no se duplica)', async () => {
    materiaDe.mockResolvedValue(33)
    await expect(abrir({ programa: SLUG })).rejects.toThrow('REDIRECT:/autodidacta/33')
    expect(materiaDe).toHaveBeenCalledWith('sofi', 7)
  })

  it('LS213b · con sesión y con código, la rama «ya tiene la materia» también va centrada (mx-auto)', async () => {
    materiaDe.mockResolvedValue(33)
    const { container } = await abrir({ programa: SLUG, codigo: 'inst-2027' })
    expect((container.querySelector('[data-preparar="programa-ya-tiene-la-materia"]') as HTMLElement).className).toContain('mx-auto')
  })

  it('si ya la tiene y vuelve con un código, lo recuerda y va a su materia', async () => {
    materiaDe.mockResolvedValue(33)
    await abrir({ programa: SLUG, codigo: 'inst-2027' })
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta/33'))
    expect(sessionStorage.getItem('maestria:codigo-del-link')).toBe('INST-2027')
  })

  it('si no la tiene: «¿Cuándo rendís?», la casilla NO marcada y el botón del diagnóstico', async () => {
    await abrir({ programa: SLUG, codigo: 'inst-2027' })
    expect(screen.getByText('¿Cuándo rendís?')).toBeTruthy()
    const casilla = screen.getByRole('checkbox', { name: /Compartir mi progreso con el profe que me pasó este link/ }) as HTMLInputElement
    expect(casilla.checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Empezar con el diagnóstico' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Entrá con Google' })).toBeNull()
    expect(sessionStorage.getItem('maestria:codigo-del-link')).toBe('INST-2027')
  })

  it('BR8 · con sesión no repite el folleto: título y carrera, y directo a «¿Cuándo rendís?»', async () => {
    await abrir({ programa: SLUG })
    expect(screen.getByRole('heading', { name: 'Didáctica General' })).toBeTruthy()
    expect(screen.getByText('Profesorado de Primaria · 2.º año')).toBeTruthy()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.queryByText(/Armamos el temario/)).toBeNull()
    expect(screen.queryByText(/Hacés un diagnóstico corto/)).toBeNull()
    expect(screen.getByText('¿Cuándo rendís?')).toBeTruthy()
  })

  it('LS213 · con sesión y con código, también dice «El código … se aplica…» (se aplica en el pase), y la columna va centrada', async () => {
    const { container } = await abrir({ programa: SLUG, codigo: 'inst-2027' })
    expect(screen.getByText('El código INST-2027 se aplica cuando saques el pase.')).toBeTruthy()
    expect((container.querySelector('[data-preparar]') as HTMLElement).className).toContain('mx-auto')
  })

  it('sin elegir fecha ni «Todavía no sé» no manda nada y avisa', async () => {
    await abrir({ programa: SLUG })
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Elegí la fecha de tu examen/)
    expect(pedido).not.toHaveBeenCalled()
  })

  it('LS270b · el campo de fecha lleva min = hoy y max = hoy + 2 años (los límites que acepta el servidor)', async () => {
    await abrir({ programa: SLUG })
    const campo = screen.getByLabelText('Fecha del examen') as HTMLInputElement
    const { min, max } = limitesDeLaFechaDeExamen()
    expect(campo.min).toBe(min)
    expect(campo.max).toBe(max)
  })

  it('LS270b · una fecha escrita fuera del rango no viaja: el error va junto al campo, con foco y aria-describedby', async () => {
    await abrir({ programa: SLUG })
    const campo = screen.getByLabelText('Fecha del examen') as HTMLInputElement
    fireEvent.change(campo, { target: { value: '2099-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    const aviso = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
    expect(aviso?.getAttribute('role')).toBe('alert')
    expect(aviso?.textContent).toBe(PREPARAR.programa.fechaInvalida)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(campo)
    expect(pedido).not.toHaveBeenCalled()
    // Al corregirla, el aviso se va.
    fireEvent.change(campo, { target: { value: enDias(30) } })
    expect(campo.getAttribute('aria-describedby')).toBeNull()
    expect(campo.getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByText(PREPARAR.programa.fechaInvalida)).toBeNull()
  })

  it('LS270b · si el servidor responde con la fecha inválida, se dice junto al campo y el foco vuelve a él (no falla en silencio)', async () => {
    pedido.mockResolvedValue({ error: PREPARAR.programa.fechaInvalida })
    await abrir({ programa: SLUG })
    const campo = screen.getByLabelText('Fecha del examen') as HTMLInputElement
    fireEvent.change(campo, { target: { value: enDias(30) } })
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    // LS333: con la suite completa en paralelo, el segundo de espera por defecto no siempre alcanza.
    await waitFor(() => expect(screen.getByText(PREPARAR.programa.fechaInvalida)).toBeTruthy(), { timeout: 5000 })
    await waitFor(() => expect(document.activeElement).toBe(campo), { timeout: 5000 })
    expect(document.getElementById(campo.getAttribute('aria-describedby') ?? '')?.textContent).toBe(PREPARAR.programa.fechaInvalida)
    expect(push).not.toHaveBeenCalled()
  })

  it('BR2c · la casilla dice todo lo que ve el profe, como COMPARTIR_PROGRESO.queVe, y lo describe con aria-describedby', async () => {
    await abrir({ programa: SLUG })
    const casilla = screen.getByRole('checkbox', { name: /Compartir mi progreso con el profe que me pasó este link/ })
    const descripcion = casilla.getAttribute('aria-describedby') ?? ''
    const texto = descripcion.split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
    for (const dato of ['tu nombre', 'la fecha de tu examen', 'cuántas prácticas hiciste', 'cuándo usaste MaestrIA por última vez', 'en qué temas vas bien', 'cuáles te cuesta', 'si aprobaste el examen', 'No ve tus respuestas']) {
      expect(texto, dato).toContain(dato)
    }
    expect(texto).toContain('Si no la marcás, entrás igual')
    expect(texto).not.toMatch(/\d+ de 10|nota de/i)
  })

  it('«Todavía no sé»: crea sin fecha, sin compartir, y va a su materia', async () => {
    await abrir({ programa: SLUG })
    const noSe = screen.getByRole('button', { name: 'Todavía no sé' })
    fireEvent.click(noSe)
    expect(noSe.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta/91'))
    const [url, init] = pedido.mock.calls[0]
    expect(url).toBe('/api/autodidacta/programa')
    expect(JSON.parse(init.body)).toEqual({ programa: SLUG, fechaExamen: null, compartir: false })
  })

  it('con fecha y la casilla marcada manda las dos cosas; elegir fecha apaga «Todavía no sé»', async () => {
    await abrir({ programa: SLUG })
    const noSe = screen.getByRole('button', { name: 'Todavía no sé' })
    fireEvent.click(noSe)
    fireEvent.change(screen.getByLabelText('Fecha del examen'), { target: { value: FECHA_VALIDA } })
    expect(noSe.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta/91'))
    expect(JSON.parse(pedido.mock.calls[0][1].body)).toEqual({ programa: SLUG, fechaExamen: FECHA_VALIDA, compartir: true })
  })

  it('si el servidor falla, lo dice, no navega y deja volver a intentar', async () => {
    pedido.mockResolvedValue({ error: 'No se pudo armar tu materia. Probá de nuevo.' })
    await abrir({ programa: SLUG })
    fireEvent.click(screen.getByRole('button', { name: 'Todavía no sé' }))
    fireEvent.click(screen.getByRole('button', { name: 'Empezar con el diagnóstico' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/No se pudo armar/))
    expect(push).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: 'Empezar con el diagnóstico' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('doble toque: un solo pedido', async () => {
    let resolver: (v: unknown) => void = () => {}
    pedido.mockReturnValue(new Promise((r) => (resolver = r)))
    await abrir({ programa: SLUG })
    fireEvent.click(screen.getByRole('button', { name: 'Todavía no sé' }))
    const boton = screen.getByRole('button', { name: 'Empezar con el diagnóstico' })
    fireEvent.click(boton)
    fireEvent.click(boton)
    expect(pedido).toHaveBeenCalledTimes(1)
    resolver({ data: { id: 5 } })
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta/5'))
  })
})

describe('/preparar?programa= · BR2b', () => {
  it('sin programa en el link, «Entrá con Google» borra el programa que dejó otra persona en este navegador', async () => {
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'ajeno12', vence: Date.now() + 100000 }))
    await abrir({})
    fireEvent.click(screen.getByRole('link', { name: 'Entrá con Google' }))
    await waitFor(() => expect(localStorage.getItem('maestria:programa-del-link')).toBeNull())
  })

  it('con programa lo pisa con el del link', async () => {
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'ajeno12', vence: Date.now() + 100000 }))
    await abrir({ programa: SLUG })
    fireEvent.click(screen.getByRole('link', { name: 'Entrá con Google' }))
    await waitFor(() => expect(JSON.parse(localStorage.getItem('maestria:programa-del-link') as string).slug).toBe(SLUG))
  })

  it('toda la fila de la casilla mide 44 px (la etiqueta lleva min-h-11)', async () => {
    getViewer.mockResolvedValue({ id: 'sofi', isGuest: false })
    await abrir({ programa: SLUG })
    expect(screen.getByText(/Compartir mi progreso con el profe/).closest('label')?.className).toMatch(/min-h-11/)
  })

  it('la página inactiva no agrega un segundo <main> (lo pone el marco de la entrada o el caparazón)', async () => {
    publicado.mockResolvedValue(null)
    await abrir({ programa: SLUG })
    expect(document.querySelectorAll('main')).toHaveLength(0)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('/preparar sin programa · sigue como antes', () => {
  it('sin ?programa= no consulta programas', async () => {
    await abrir({})
    expect(publicado).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Entrá con Google' }).getAttribute('href')).toBe('/sign-in?rol=alumno&callbackUrl=%2Fpreparar')
  })
})

describe('/preparar?programa= · L6 · el logo con sesión', () => {
  it('sin sesión, el logo está en la página; con sesión, solo el de la barra', async () => {
    getViewer.mockResolvedValue(null)
    const sin = await abrir({ programa: SLUG })
    const logos = sin.container.querySelectorAll('header svg')
    expect(logos.length).toBeGreaterThan(0)
    cleanup()
    getViewer.mockResolvedValue({ id: 'sofi', isGuest: false })
    const con = await abrir({ programa: SLUG })
    expect(con.container.querySelector('[data-preparar="programa-con-cuenta"]')).not.toBeNull()
    expect(con.container.querySelectorAll('header svg').length).toBe(0)
  })
})
