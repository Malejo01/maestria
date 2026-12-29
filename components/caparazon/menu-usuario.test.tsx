// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from 'next-auth/react'
import { MenuUsuario } from './menu-usuario'
import { EVENTO_PRIMEROS_PASOS, leerMarcas } from '@/lib/onboarding-docente'

/**
 * E1 (16/11/2026): cambiar el rol desde el menú de la cuenta se tiene que
 * reflejar sin cerrar sesión.
 *
 * El rol viaja cacheado en el JWT, y el proxy decide con el del token quién
 * entra a /teacher. Si después de guardar el rol en la base no se pide el
 * refresco, la persona queda con una cuenta de docente y un token de alumno:
 * el proxy la rebota. Lo que se fija acá es el ORDEN — guardar, refrescar la
 * sesión, y recién entonces irse — y que un guardado fallido no refresque nada.
 */
vi.mock('next-auth/react', () => ({ useSession: vi.fn(), signOut: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/teacher', useSearchParams: () => new URLSearchParams() }))

const useSessionMock = vi.mocked(useSession)
const update = vi.fn(async () => null)
const fetchMock = vi.fn()
/** En qué orden pasaron las cosas. */
let pasos: string[] = []

beforeAll(() => {
  // Lo que Radix le pide al navegador y jsdom no trae.
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.scrollIntoView = () => {}
})

beforeEach(() => {
  pasos = []
  update.mockImplementation(async () => {
    pasos.push('refrescar la sesión')
    return null
  })
  useSessionMock.mockReturnValue({ data: null, status: 'authenticated', update } as never)
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

async function pedirElCambio() {
  const usuario = userEvent.setup({ delay: null })
  render(<MenuUsuario nombre="Karina Álvarez" email={null} rol="ALUMNO" vistaPrevia={false} />)
  await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
  await usuario.click(await screen.findByRole('menuitem', { name: 'Cambiar mi cuenta a docente' }))
  await usuario.click(await screen.findByRole('button', { name: 'Cambiar mi cuenta' }))
}

describe('MenuUsuario — cambiar de rol', () => {
  it('guarda el rol nuevo y DESPUÉS refresca la sesión', async () => {
    // Al terminar, el diálogo navega con `location.assign`: jsdom no navega y avisa «Not implemented». Se cambia por un espía.
    const original = Object.getOwnPropertyDescriptor(window, 'location')!
    const asignar = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, assign: asignar }, configurable: true })
    try {
    fetchMock.mockImplementation(async () => {
      pasos.push('guardar el rol')
      return new Response('{}', { status: 200 })
    })

    await pedirElCambio()

    await waitFor(() => expect(update).toHaveBeenCalled())
    expect(pasos).toEqual(['guardar el rol', 'refrescar la sesión'])

    const [ruta, pedido] = fetchMock.mock.calls[0]
    expect(ruta).toBe('/api/user/profile')
    expect(pedido.method).toBe('PATCH')
    expect(JSON.parse(pedido.body)).toEqual({ role: 'DOCENTE' })
    // Con argumento: sin él, Auth.js no vuelve a leer la base.
    expect(update).toHaveBeenCalledWith({})
    await waitFor(() => expect(asignar).toHaveBeenCalled())
    } finally {
      Object.defineProperty(window, 'location', original)
    }
  })

  it('si el rol no se pudo guardar, no refresca nada y lo dice', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }))

    await pedirElCambio()

    expect((await screen.findByRole('alert')).textContent).toBe('No pudimos cambiar tu cuenta. Probá de nuevo.')
    expect(update).not.toHaveBeenCalled()
    // El botón vuelve a estar disponible para reintentar.
    expect(screen.getByRole('button', { name: 'Cambiar mi cuenta' })).toHaveProperty('disabled', false)
  })

  it('no cambia nada sin confirmación: abrir el menú y elegir la opción no alcanza', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Karina Álvarez" email={null} rol="ALUMNO" vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await usuario.click(await screen.findByRole('menuitem', { name: 'Cambiar mi cuenta a docente' }))
    await usuario.click(await screen.findByRole('button', { name: 'Quedarme acá' }))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it('al cerrar la confirmación el foco vuelve al avatar y la página no queda bloqueada', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Karina Álvarez" email={null} rol="ALUMNO" vistaPrevia={false} />)
    const avatar = screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' })
    await usuario.click(avatar)
    await usuario.click(await screen.findByRole('menuitem', { name: 'Cambiar mi cuenta a docente' }))
    await usuario.click(await screen.findByRole('button', { name: 'Quedarme acá' }))
    await waitFor(() => expect(document.activeElement).toBe(avatar))
    expect(document.body.style.pointerEvents).not.toBe('none')
  })
})

describe('MenuUsuario — link de admin (H4, P1)', () => {
  async function abrir(props: { esAdmin?: boolean; rol?: 'DOCENTE' | 'ALUMNO' }) {
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Irina Álvarez" email="irina@x.com" rol={props.rol ?? 'DOCENTE'} vistaPrevia={false} esAdmin={props.esAdmin} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await screen.findByRole('menuitem', { name: 'Cerrar sesión' })
  }

  it('un docente común no ve los links a las pantallas de admin', async () => {
    await abrir({})
    expect(screen.queryByRole('menuitem', { name: /Panel de administrador/ })).toBeNull()
    expect(screen.queryByText('Administración')).toBeNull()
    expect(document.querySelector('a[href^="/admin"]')).toBeNull()
  })

  it('el menú ya no carga la lista de admin: el panel está en el botón de la barra y en «Mi cuenta» (AT1)', async () => {
    await abrir({ esAdmin: true })
    expect(document.querySelector('a[href^="/admin"]')).toBeNull()
    expect(screen.queryByText('Administración')).toBeNull()
  })

  it('tampoco con esAdmin en false explícito', async () => {
    await abrir({ esAdmin: false })
    expect(document.querySelector('a[href^="/admin"]')).toBeNull()
  })

})

describe('MenuUsuario — qué hay en el menú (AG2)', () => {
  async function abrir(props: { rol: 'DOCENTE' | 'ALUMNO'; vistaPrevia?: boolean; esAdmin?: boolean }) {
    fetchMock.mockResolvedValue(new Response('{}', { status: 404 }))
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Irina Ejemplo" email="irina@x.com" rol={props.rol} vistaPrevia={props.vistaPrevia ?? false} esAdmin={props.esAdmin} />)
    await usuario.click(screen.getByRole('button', { name: /Abrir el menú de tu cuenta/ }))
    await screen.findByRole('menuitem', { name: 'Cerrar sesión' })
  }
  const item = (nombre: RegExp | string) => screen.queryByRole('menuitem', { name: nombre })

  it('el docente tiene un solo lugar para el plan: «Mi plan», que lleva a /precios, incluso antes de que cargue', async () => {
    await abrir({ rol: 'DOCENTE' })
    const miPlan = item(/^Mi plan/)
    expect(miPlan?.getAttribute('href')).toBe('/precios')
    expect(miPlan?.textContent).toContain('Ver planes y precios')
    expect(document.querySelectorAll('a[href="/precios"]')).toHaveLength(1)
  })

  it('el docente ve Ayuda y una sola entrada «Ver como alumno»', async () => {
    await abrir({ rol: 'DOCENTE' })
    expect(item('Ayuda')?.getAttribute('href')).toBe('/ayuda')
    expect(item(/^Ver como alumno/)?.getAttribute('href')).toBe('/aulas')
    expect(screen.queryByText('Avisos por mail')).toBeNull()
    expect(screen.queryByText('Ver la vista de alumno')).toBeNull()
  })

  it('AT1 · el menú del docente baja a siete renglones y el resto está en «Mi cuenta»', async () => {
    window.localStorage.clear()
    await abrir({ rol: 'DOCENTE' })
    const renglones = screen.getAllByRole('menuitem').map((el) => (el.textContent ?? '').trim())
    // El renglón de arriba (tu nombre) lleva a «Mi cuenta»; «Mi inicio» son tres opciones de un mismo grupo.
    expect(renglones).toHaveLength(7)
    expect(renglones[0]).toContain('Irina Ejemplo')
    expect(item(/^Irina Ejemplo/)?.getAttribute('href')).toBe('/cuenta')
    expect(renglones.filter((r) => /^(Mi plan|Tus primeros pasos|Ver la demo|Ayuda|Ver como alumno|Cerrar sesión)/.test(r))).toHaveLength(6)
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3)
  })

  it('AT1 · lo que salió del menú: Cómo das clases, Mails que recibís, Novedades, ¿Cómo hago…? y el cambio de rol', async () => {
    await abrir({ rol: 'DOCENTE' })
    for (const nombre of [/^Cómo das clases/, /^Mails que recibís/, /^Novedades/, /^¿Cómo hago/, /^Usar mi cuenta como alumno/, /^Cambiar mi cuenta a/]) {
      expect(item(nombre), String(nombre)).toBeNull()
    }
    expect(document.querySelector('a[href="/cuenta/avisos"], a[href="/novedades"]')).toBeNull()
  })

  it('el cambio real de rol es del alumno en el menú: «Cambiar mi cuenta a docente»; el docente lo tiene en «Mi cuenta»', async () => {
    await abrir({ rol: 'ALUMNO' })
    expect(item('Cambiar mi cuenta a docente')).toBeTruthy()
    cleanup()
    await abrir({ rol: 'DOCENTE' })
    expect(item('Usar mi cuenta como alumno')).toBeNull()
  })

  it('el alumno ve Ayuda y «Mi cuenta», pero no el plan ni las novedades del docente', async () => {
    await abrir({ rol: 'ALUMNO' })
    expect(item('Ayuda')).toBeTruthy()
    expect(item(/^Mi plan/)).toBeNull()
    expect(item('Novedades')).toBeNull()
    // EQE2.2: el renglón de su nombre lleva a su «Mi cuenta», sin lo del docente.
    expect(item(/^Irina Ejemplo/)?.getAttribute('href')).toBe('/cuenta')
    expect(item(/^Irina Ejemplo/)?.textContent).toContain('Tu nombre, borrar la cuenta')
    expect(item('Cambiar mi cuenta a docente')).toBeTruthy()
  })

  it('en la vista previa de alumno no hay plan ni novedades, y se vuelve al panel', async () => {
    await abrir({ rol: 'DOCENTE', vistaPrevia: true })
    expect(item(/^Mi plan/)).toBeNull()
    expect(item('Volver a mi panel')?.getAttribute('href')).toBe('/teacher')
    expect(item(/^Mi cuenta|^Irina Ejemplo/)?.getAttribute('href')).toBe('/cuenta')
  })

  it('el admin no ve «Mi plan» (no tiene plan)', async () => {
    await abrir({ rol: 'DOCENTE', esAdmin: true })
    expect(item(/^Mi plan/)).toBeNull()
  })

  describe('«Tus primeros pasos» (AM7)', () => {
    beforeEach(() => window.localStorage.clear())

    it('el docente lo ve y, al tocarlo, reabre la lista cerrada y avisa a la pantalla', async () => {
      window.localStorage.setItem('maestria-primeros-pasos', JSON.stringify({ cerrado: true, vistaIncompleta: true, felicitado: false }))
      const avisos = vi.fn()
      window.addEventListener(EVENTO_PRIMEROS_PASOS, avisos)
      // El renglón es un `<a href>`: jsdom no navega y avisa «Not implemented». Se frena la navegación (después de los handlers de React).
      const frenar = (e: Event) => e.preventDefault()
      document.addEventListener('click', frenar)
      await abrir({ rol: 'DOCENTE' })
      const entrada = item(/^Tus primeros pasos/)
      expect(entrada?.getAttribute('href')).toBe('/teacher')
      await userEvent.setup({ delay: null }).click(entrada!)
      expect(leerMarcas(window.localStorage).cerrado).toBe(false)
      expect(avisos).toHaveBeenCalled()
      window.removeEventListener(EVENTO_PRIMEROS_PASOS, avisos)
      document.removeEventListener('click', frenar)
    })

    it('no está para el alumno, en la vista previa, ni después de la felicitación', async () => {
      await abrir({ rol: 'ALUMNO' })
      expect(item(/^Tus primeros pasos/)).toBeNull()
      cleanup()
      await abrir({ rol: 'DOCENTE', vistaPrevia: true })
      expect(item(/^Tus primeros pasos/)).toBeNull()
      cleanup()
      window.localStorage.setItem('maestria-primeros-pasos', JSON.stringify({ cerrado: false, vistaIncompleta: true, felicitado: true }))
      await abrir({ rol: 'DOCENTE' })
      expect(item(/^Tus primeros pasos/)).toBeNull()
    })
  })
})

describe('MenuUsuario — Mi inicio (AN1)', () => {
  async function abrir(inicio: 'alumnos' | 'cursos' | 'ambos' | null, modalidad: 'particular' | 'curso' | null = 'curso') {
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Laura" email="l@x.com" rol="DOCENTE" vistaPrevia={false} modalidad={modalidad} inicio={inicio} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await screen.findByRole('menuitemradio', { name: 'Las dos' })
    return usuario
  }

  it('marca el perfil que sale de la modalidad, sin preguntar', async () => {
    await abrir(null, 'particular')
    expect(screen.getByRole('menuitemradio', { name: 'Mis alumnos' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('menuitemradio', { name: 'Mis cursos' }).getAttribute('aria-checked')).toBe('false')
  })

  it('elegir «Las dos» lo guarda en este navegador y en la cookie, sin tocar la modalidad', async () => {
    window.localStorage.clear()
    const recargar = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...window.location, href: 'http://localhost/teacher', reload: recargar, assign: vi.fn() }, configurable: true })
    const usuario = await abrir('cursos')
    await usuario.click(screen.getByRole('menuitemradio', { name: 'Las dos' }))
    expect(window.localStorage.getItem('maestria:inicio')).toBe('ambos')
    expect(document.cookie).toContain('maestria_inicio=ambos')
    expect(recargar).toHaveBeenCalled()
    // Es de vista: no escribe nada en el servidor (ni modalidad ni plan).
    expect(fetchMock.mock.calls.filter(([, pedido]) => pedido?.method === 'PATCH')).toHaveLength(0)
  })

  it('el alumno no ve «Mi inicio»', async () => {
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Ana" email={null} rol="ALUMNO" vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    await screen.findByRole('menuitem', { name: 'Cerrar sesión' })
    expect(screen.queryByRole('menuitemradio')).toBeNull()
  })
})

describe('MenuUsuario · L43 · C561 · el renglón resaltado', () => {
  it('el texto suave pasa a `text-texto` en todo renglón resaltado (4,44:1 en claro)', async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}))
    const usuario = userEvent.setup({ delay: null })
    render(<MenuUsuario nombre="Karina Álvarez" email="eqa-l43@ejemplo.test" rol="DOCENTE" vistaPrevia={false} />)
    await usuario.click(screen.getByRole('button', { name: 'Abrir el menú de tu cuenta' }))
    const menu = await screen.findByRole('menu')
    const conTextoSuave = [...menu.querySelectorAll('[role^="menuitem"]')].filter((item) => item.querySelector('.text-texto-suave'))
    expect(conTextoSuave.length).toBeGreaterThan(0)
    for (const item of conTextoSuave) expect(item.className).toContain('focus:[&_.text-texto-suave]:text-texto')
  })
})
