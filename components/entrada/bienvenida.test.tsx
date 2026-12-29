// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bienvenida } from './bienvenida'
import { JOIN_CODE_LENGTH } from '@/lib/classrooms'
import { ONBOARDING_ALUMNO } from '@/lib/textos'

const { push, replace, getSession } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), getSession: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace }), useSearchParams: () => new URLSearchParams() }))
vi.mock('next-auth/react', () => ({ getSession }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

const cuerpos: unknown[] = []
beforeEach(() => {
  cuerpos.length = 0
  push.mockClear()
  replace.mockClear()
  getSession.mockReset()
  getSession.mockResolvedValue(null)
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.body) cuerpos.push(JSON.parse(String(init.body)))
    return new Response('{}', { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

describe('Bienvenida · AC1, la modalidad del docente', () => {
  it('el docente sin modalidad elegida ve «¿Cómo das clases?» una vez y se guarda con el rol', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo das clases?')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: /Doy clases particulares/ }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'DOCENTE', modalidad: 'particular' }))
  })

  it('ofrece tres opciones y «Las dos» se guarda como curso (BJ1)', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    render(<Bienvenida />)
    await screen.findByText('¿Cómo das clases?')
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      expect.stringContaining('Doy clases particulares'),
      expect.stringContaining('Doy clases en un curso'),
      expect.stringContaining('Las dos'),
    ])
    await userEvent.click(screen.getByRole('radio', { name: /Las dos/ }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'DOCENTE', modalidad: 'curso' }))
    expect(localStorage.getItem('maestria:inicio')).toBe('ambos')
  })

  it('«Particulares» y «En un curso» no tocan el perfil de inicio (BJ1)', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('radio', { name: /Doy clases en un curso/ }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'DOCENTE', modalidad: 'curso' }))
    expect(localStorage.getItem('maestria:inicio')).toBeNull()
  })

  it('con la modalidad que trajo el link (portada o /profes), no pregunta', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    localStorage.setItem('maestria-modalidad-elegida', 'curso')
    render(<Bienvenida />)
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'DOCENTE', modalidad: 'curso' }))
    expect(screen.queryByText('¿Cómo das clases?')).toBeNull()
    expect(localStorage.getItem('maestria-modalidad-elegida')).toBeNull()
  })
})

describe('Bienvenida · AQ4, el foco en las pantallas del alumno', () => {
  it('al seguir de una pantalla a la otra el foco va al título nuevo, no se pierde en el body', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    render(<Bienvenida />)
    const seguir = await screen.findByRole('button', { name: 'Tengo un código' })
    // La primera pantalla no roba el foco: recién se abrió.
    await vaciarPromesas()
    expect(document.activeElement).toBe(document.body)
    await userEvent.click(seguir)
    const titulo2 = await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.activeElement).toBe(titulo2))
    // CD1: la salida de la segunda pantalla ya no es «Mis tareas»: guarda y va a «Me preparo solo».
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta'))
  })
})

describe('Bienvenida · CD1, el alumno sin profe', () => {
  it('«No tengo profe: me preparo solo» guarda el rol y va a /autodidacta, sin pasar por «Mis tareas»', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tengo un código' }))
    expect(screen.queryByRole('button', { name: 'Todavía no tengo código' })).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta'))
  })

  it('si falla el guardado, el reintento conserva el destino /autodidacta', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    let patches = 0
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        patches += 1
        return new Response('{}', { status: patches === 1 ? 500 : 200 })
      }
      return new Response('{}', { status: 200 })
    }))
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tengo un código' }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta'))
    expect(patches).toBe(2)
  })

  it('al terminar marca «Primeros pasos» como visto: un solo recorrido', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(url === '/api/student/viewer' ? '{"id":"u-1"}' : '{}', { status: 200 })))
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tengo un código' }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta'))
    expect(localStorage.getItem('maestria-primera-vez:u-1')).toBe('1')
  })
})

describe('Bienvenida · BI7c, quien viene de /preparar', () => {
  it('ve UNA pantalla, y «Seguir» guarda el rol y va al programa con el código', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    render(<Bienvenida />)
    expect(await screen.findByRole('heading', { name: 'Preparate para tu examen' })).toBeTruthy()
    expect(screen.queryByText(/tu profe/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
    expect(localStorage.getItem('maestria:viene-de-preparar')).toBeNull()
    sessionStorage.clear()
  })
})

describe('Bienvenida · BR2, quien viene del link de un programa', () => {
  it('«Seguir» lo devuelve a la página del programa (con el código), no a /autodidacta, y se olvida del programa', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'abcdefg', vence: Date.now() + 100000 }))
    sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/preparar?programa=abcdefg&codigo=INST-27'))
    expect(localStorage.getItem('maestria:programa-del-link')).toBeNull()
    sessionStorage.clear()
  })

  it('sin programa recordado sigue yendo a /autodidacta con el código', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta?codigo=INST-27'))
    sessionStorage.clear()
  })

  it('un programa vencido (más de 2 horas) se ignora', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'abcdefg', vence: Date.now() - 1 }))
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/autodidacta'))
  })
})

describe('Bienvenida · LS168, la vuelta de Google a /preparar sin las marcas del navegador', () => {
  afterEach(() => window.history.pushState({}, '', '/'))

  it('sin rol ni marcas, pero en /preparar: una sola pantalla, sin selector de rol ni tour', async () => {
    window.history.pushState({}, '', '/preparar?codigo=INST-27')
    render(<Bienvenida />)
    expect(await screen.findByRole('heading', { name: 'Preparate para tu examen' })).toBeTruthy()
    expect(screen.queryByText(/Soy docente/)).toBeNull()
    expect(screen.queryByText(/tu profe/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
  })

  it('en otra ruta y sin marcas: el selector de rol de siempre', async () => {
    window.history.pushState({}, '', '/aulas')
    render(<Bienvenida />)
    expect(await screen.findByText(/Soy docente/)).toBeTruthy()
  })

  it('con las marcas de siempre en otra ruta, sigue como antes (una pantalla)', async () => {
    window.history.pushState({}, '', '/aulas')
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    render(<Bienvenida />)
    expect(await screen.findByRole('heading', { name: 'Preparate para tu examen' })).toBeTruthy()
  })
})

describe('Bienvenida · LS122 · «el código está incompleto» se anuncia en una región que ya estaba', () => {
  it('la región viva existe antes del texto y el texto entra en el mismo nodo', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Tengo un código' }))
    const campo = await screen.findByRole('textbox')
    const region = document.querySelector('[role="status"]') as HTMLElement
    expect(region.getAttribute('role')).toBe('status')
    // jsdom no aplica CSS: la clase es lo único que distingue «se oculta sin salir del árbol» de `empty:hidden`.
    expect(region.className).toContain('empty:sr-only')
    expect(region.className).not.toContain('empty:hidden')
    expect(region.textContent).toBe('')
    await userEvent.type(campo, 'AB{Enter}')
    await waitFor(() => expect(region.textContent).toBe(ONBOARDING_ALUMNO.grupo.incompleto(JOIN_CODE_LENGTH)))
    expect(document.querySelector('[role="status"]')).toBe(region)
  })
})

describe('Bienvenida · EQB30.1 (H14), recargar en «¿Cómo das clases?»', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('elegir «Soy docente» deja el paso en la URL y al recargar sigue ahí', async () => {
    window.history.replaceState(null, '', '/?ref=prueba')
    const { unmount } = render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: /Soy docente/ }))
    await screen.findByText('¿Cómo das clases?')
    expect(window.location.search).toBe('?ref=prueba&paso=modalidad')
    expect(localStorage.length).toBe(0)
    unmount()

    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo das clases?')).toBeTruthy()
    expect(cuerpos).toEqual([])
  })

  it('al guardar se saca el paso de la URL', async () => {
    window.history.replaceState(null, '', '/?paso=modalidad')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('radio', { name: /Doy clases en un curso/ }))
    await waitFor(() => expect(window.location.search).toBe(''))
    expect(cuerpos).toContainEqual({ role: 'DOCENTE', modalidad: 'curso' })
  })

  it('«Volver» deja en «¿Cómo entrás?», sin el paso en la URL y sin guardar nada', async () => {
    window.history.replaceState(null, '', '/?paso=modalidad')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(window.location.search).toBe('')
    expect(cuerpos).toEqual([])
  })

  it('EQB30.2b · «Volver» olvida el rol que venía de la entrada: al recargar sigue en «¿Cómo entrás?»', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    const { unmount } = render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    expect(localStorage.getItem('maestria-rol-elegido')).toBeNull()
    unmount()

    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(screen.queryByText('¿Cómo das clases?')).toBeNull()
  })

  it('si el guardado falla vuelve a «¿Cómo entrás?» sin el paso en la URL', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    window.history.replaceState(null, '', '/?paso=modalidad')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('radio', { name: /Doy clases en un curso/ }))
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(window.location.search).toBe('')
  })
})

/** EQC1.1 · Responde la consulta del código con lo que se pida; el resto, 200. */
function conConsulta(consulta: () => Promise<Response>) {
  const pedidos: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push(`${init?.method ?? 'GET'} ${url}`)
    if (init?.body) cuerpos.push(JSON.parse(String(init.body)))
    if (url.startsWith('/api/classrooms/join')) return consulta()
    return new Response('{}', { status: 200 })
  }))
  return pedidos
}

async function llegarAlCodigo() {
  localStorage.setItem('maestria-rol-elegido', 'alumno')
  render(<Bienvenida />)
  await userEvent.click(await screen.findByRole('button', { name: 'Tengo un código' }))
  return (await screen.findByRole('textbox')) as HTMLInputElement
}

const buscar = () => screen.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.entrar })

describe('Bienvenida · EQC1.1, los pasos del alumno en la URL', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('cada paso queda anotado (sin el código) y al recargar en «2 de 3» vuelve ahí', async () => {
    window.history.replaceState(null, '', '/?ref=prueba')
    const { unmount } = render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: /Soy alumno/ }))
    expect(window.location.search).toBe('?ref=prueba&paso=alumno-1')
    await userEvent.click(screen.getByRole('button', { name: 'Tengo un código' }))
    await userEvent.type(await screen.findByRole('textbox'), 'ABC234')
    expect(window.location.search).toBe('?ref=prueba&paso=alumno-2')
    unmount()

    render(<Bienvenida />)
    expect(await screen.findByText(ONBOARDING_ALUMNO.paso(2, 3))).toBeTruthy()
    expect(cuerpos).toEqual([])
  })

  it('con el rol elegido en la entrada también respeta el paso de la URL', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    window.history.replaceState(null, '', '/?paso=alumno-3')
    render(<Bienvenida />)
    expect(await screen.findByText(ONBOARDING_ALUMNO.tareas.titulo)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    await waitFor(() => expect(window.location.search).toBe('?paso=alumno-2'))
  })

  it('con un paso inválido va al selector de rol y limpia la URL', async () => {
    window.history.replaceState(null, '', '/?paso=alumno-9')
    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(window.location.search).toBe('')
  })
})

describe('Bienvenida · EQC1.1, el código se consulta antes de guardar el rol', () => {
  it.each([
    [404, 'No encontramos ningún grupo con ese código.'],
    [403, 'Ese grupo está cerrado.'],
    [400, 'El código tiene 6 caracteres.'],
  ])('con %i muestra el mensaje en el campo, con foco, código intacto y sin guardar; al editar se borra', async (status, mensaje) => {
    conConsulta(async () => new Response(JSON.stringify({ error: mensaje }), { status }))
    const campo = await llegarAlCodigo()
    await userEvent.type(campo, 'ABC234')
    await userEvent.click(buscar())
    const error = await screen.findByText(mensaje)
    await vaciarPromesas()
    expect(error.getAttribute('role')).toBe('status')
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(campo.getAttribute('aria-describedby')).toBe(error.id)
    expect(document.activeElement).toBe(campo)
    expect(campo.value).toBe('ABC234')
    expect(cuerpos).toEqual([])
    expect(replace).not.toHaveBeenCalled()

    await userEvent.type(campo, '{Backspace}')
    expect(screen.queryByText(mensaje)).toBeNull()
    expect(campo.getAttribute('aria-invalid')).toBe('false')
  })

  it('con el código que existe recién ahí guarda el rol y va a la pantalla del grupo', async () => {
    const pedidos = conConsulta(async () => new Response('{}', { status: 200 }))
    await userEvent.type(await llegarAlCodigo(), 'abc234')
    await userEvent.click(buscar())
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aula/ABC234'))
    const consulta = pedidos.indexOf('GET /api/classrooms/join?code=ABC234')
    expect(consulta).toBeGreaterThanOrEqual(0)
    expect(consulta).toBeLessThan(pedidos.indexOf('PATCH /api/user/profile'))
  })

  it.each([
    ['un 500', async () => new Response('{}', { status: 500 })],
    ['la red caída', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('con %s sigue como antes', async (_caso, consulta) => {
    const pedidos = conConsulta(consulta)
    await userEvent.type(await llegarAlCodigo(), 'ABC234')
    await userEvent.click(buscar())
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aula/ABC234'))
    expect(pedidos).toContain('GET /api/classrooms/join?code=ABC234')
  })

  it('mientras busca el botón lo dice y un doble toque no manda dos pedidos', async () => {
    let responder: (r: Response) => void = () => {}
    const pedidos = conConsulta(() => new Promise<Response>((ok) => { responder = ok }))
    await userEvent.type(await llegarAlCodigo(), 'ABC234')
    await userEvent.click(buscar())
    const boton = screen.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.buscando })
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(boton)
    await userEvent.type(screen.getByRole('textbox'), '{Enter}')
    expect(pedidos.filter((p) => p.includes('/api/classrooms/join'))).toHaveLength(1)
    responder(new Response('{}', { status: 200 }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aula/ABC234'))
  })

  it('si mientras busca se vuelve atrás, la respuesta no guarda nada', async () => {
    let responder: (r: Response) => void = () => {}
    conConsulta(() => new Promise<Response>((ok) => { responder = ok }))
    await userEvent.type(await llegarAlCodigo(), 'ABC234')
    await userEvent.click(buscar())
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    responder(new Response('{}', { status: 200 }))
    await vaciarPromesas()
    expect(cuerpos).toEqual([])
    expect(replace).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Tengo un código' }))
    expect(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.entrar })).toBeTruthy()
  })
})

describe('Bienvenida · EQC1.1, tiene profe pero todavía no el código', () => {
  it('el enlace lleva a «3 de 3» y el rol se guarda recién al terminar', async () => {
    await llegarAlCodigo()
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.codigoDespues }))
    expect(await screen.findByText(ONBOARDING_ALUMNO.paso(3, 3))).toBeTruthy()
    expect(cuerpos).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
    expect(replace).not.toHaveBeenCalled()
  })

  it('el botón del código dice «Buscar mi grupo»', () => {
    expect(ONBOARDING_ALUMNO.grupo.entrar).toBe('Buscar mi grupo')
  })
})

describe('Bienvenida · EQC1.1, con el rol ya guardado no se vuelve a mostrar', () => {
  const alumno = { user: { role: 'ALUMNO', isOnboarded: true } }

  it('una copia vieja de la raíz no muestra «¿Cómo entrás?»: reemplaza por el inicio', async () => {
    getSession.mockResolvedValue(alumno)
    render(<Bienvenida />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/aulas'))
    await vaciarPromesas()
    expect(screen.queryByText('¿Cómo entrás?')).toBeNull()
  })

  it('dentro de la app (con onComplete) suelta el contenido sin navegar', async () => {
    getSession.mockResolvedValue(alumno)
    const onComplete = vi.fn()
    render(<Bienvenida onComplete={onComplete} />)
    await waitFor(() => expect(onComplete).toHaveBeenCalled())
    expect(replace).not.toHaveBeenCalled()
  })

  it('si no se puede leer la sesión, el selector de siempre', async () => {
    getSession.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
  })
})

describe('Bienvenida · EQC1.1, con rol guardado ninguna puerta lo pisa', () => {
  const docente = { user: { role: 'DOCENTE', isOnboarded: true } }

  it.each([
    ['con ?paso=alumno-3', '/?paso=alumno-3', {}],
    ['con ?paso=modalidad', '/?paso=modalidad', {}],
    ['con el rol recordado de la entrada', '/', { 'maestria-rol-elegido': 'alumno' }],
    ['con la modalidad del link', '/', { 'maestria-rol-elegido': 'docente', 'maestria-modalidad-elegida': 'curso' }],
    ['viniendo de /preparar', '/preparar', {}],
  ])('%s no muestra la pantalla ni guarda nada', async (_caso, url, recordado) => {
    getSession.mockResolvedValue(docente)
    for (const [clave, valor] of Object.entries(recordado)) localStorage.setItem(clave, valor as string)
    window.history.replaceState(null, '', url)
    render(<Bienvenida />)
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/teacher'))
    await vaciarPromesas()
    expect(screen.queryByRole('heading')).toBeNull()
    expect(cuerpos).toEqual([])
  })
})

describe('Bienvenida · EQC1.1, «1 de 3» tiene salida', () => {
  it('«Volver» va a «¿Cómo entrás?», sin paso ni rol recordado, y al recargar sigue ahí', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    const { unmount } = render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(window.location.search).toBe('')
    expect(localStorage.getItem('maestria-rol-elegido')).toBeNull()
    unmount()

    render(<Bienvenida />)
    expect(await screen.findByText('¿Cómo entrás?')).toBeTruthy()
    expect(cuerpos).toEqual([])
  })
})

describe('Bienvenida · EQC1.1, la sesión que no contesta', () => {
  afterEach(() => vi.useRealTimers())

  async function colgada() {
    let responder: (s: unknown) => void = () => {}
    getSession.mockReturnValue(new Promise((ok) => { responder = ok }))
    vi.useFakeTimers()
    const vista = render(<Bienvenida />)
    expect(screen.queryByText('¿Cómo entrás?')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(3000))
    return { ...vista, responder: (s: unknown) => act(async () => responder(s)) }
  }

  it('pasado el tope se sigue al paso que corresponde', async () => {
    await colgada()
    expect(screen.getByText('¿Cómo entrás?')).toBeTruthy()
  })

  it('sin saber si ya tiene rol, la modalidad recordada no se guarda sola: se pregunta', async () => {
    localStorage.setItem('maestria-rol-elegido', 'docente')
    localStorage.setItem('maestria-modalidad-elegida', 'curso')
    const { responder } = await colgada()
    expect(cuerpos).toEqual([])
    expect(screen.getByRole('heading')).toBeTruthy()
    await responder({ user: { role: 'DOCENTE', isOnboarded: true } })
    expect(cuerpos).toEqual([])
    expect(replace).toHaveBeenCalledWith('/teacher')
  })

  it('si después dice que ya tiene rol, se sale sin guardar nada', async () => {
    window.history.replaceState(null, '', '/?paso=alumno-3')
    const { responder } = await colgada()
    expect(screen.getByText(ONBOARDING_ALUMNO.tareas.titulo)).toBeTruthy()
    await responder({ user: { role: 'DOCENTE', isOnboarded: true } })
    expect(replace).toHaveBeenCalledWith('/teacher')
    expect(screen.queryByRole('heading')).toBeNull()
    expect(window.location.search).toBe('')
    expect(cuerpos).toEqual([])
  })

  it('si la respuesta tardía llega cuando ya se está guardando, no interrumpe', async () => {
    window.history.replaceState(null, '', '/?paso=alumno-3')
    const { responder } = await colgada()
    vi.useRealTimers()
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
    await responder({ user: { role: 'ALUMNO', isOnboarded: true } })
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('Bienvenida · EQC1.1, la búsqueda del código', () => {
  it('«Buscando tu grupo…» entra en la región viva que ya estaba, y al salir se corta el pedido', async () => {
    let senal: AbortSignal | null | undefined
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      if (!url.startsWith('/api/classrooms/join')) return Promise.resolve(new Response('{}', { status: 200 }))
      senal = init?.signal
      return new Promise<Response>(() => {})
    }))
    const campo = await llegarAlCodigo()
    const region = document.querySelector('[role="status"]') as HTMLElement
    await userEvent.type(campo, 'ABC234')
    await userEvent.click(buscar())
    expect(region.textContent).toBe(ONBOARDING_ALUMNO.grupo.buscando)
    expect(campo.getAttribute('aria-invalid')).toBe('false')
    expect(senal?.aborted).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.volver }))
    expect(senal?.aborted).toBe(true)
  })
})
