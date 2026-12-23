// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bienvenida } from './bienvenida'
import { JOIN_CODE_LENGTH } from '@/lib/classrooms'
import { ONBOARDING_ALUMNO } from '@/lib/textos'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }))
vi.mock('@/hooks/use-refrescar-sesion', () => ({ useRefrescarSesion: () => async () => {} }))

const cuerpos: unknown[] = []
beforeEach(() => {
  cuerpos.length = 0
  push.mockClear()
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
    const seguir = await screen.findByRole('button', { name: 'Seguir' })
    // La primera pantalla no roba el foco: recién se abrió.
    await vaciarPromesas()
    expect(document.activeElement).toBe(document.body)
    await userEvent.click(seguir)
    const titulo2 = await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.activeElement).toBe(titulo2))
    // CD1: la salida de la segunda pantalla ya no es «Mis tareas»: guarda y va a «Me preparo solo».
    await userEvent.click(screen.getByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta'))
  })
})

describe('Bienvenida · CD1, el alumno sin profe', () => {
  it('«No tengo profe: me preparo solo» guarda el rol y va a /autodidacta, sin pasar por «Mis tareas»', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    expect(screen.queryByRole('button', { name: 'Todavía no tengo código' })).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(cuerpos).toContainEqual({ role: 'ALUMNO' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta'))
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
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.tareas.boton }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta'))
    expect(patches).toBe(2)
  })

  it('al terminar marca «Primeros pasos» como visto: un solo recorrido', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(url === '/api/student/viewer' ? '{"id":"u-1"}' : '{}', { status: 200 })))
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await userEvent.click(await screen.findByRole('button', { name: ONBOARDING_ALUMNO.grupo.sinCodigo }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta'))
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
    await waitFor(() => expect(push).toHaveBeenCalledWith('/preparar?programa=abcdefg&codigo=INST-27'))
    expect(localStorage.getItem('maestria:programa-del-link')).toBeNull()
    sessionStorage.clear()
  })

  it('sin programa recordado sigue yendo a /autodidacta con el código', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    sessionStorage.setItem('maestria:codigo-del-link', 'INST-27')
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta?codigo=INST-27'))
    sessionStorage.clear()
  })

  it('un programa vencido (más de 2 horas) se ignora', async () => {
    localStorage.setItem('maestria-rol-elegido', 'alumno')
    localStorage.setItem('maestria:viene-de-preparar', String(Date.now() + 100000))
    localStorage.setItem('maestria:programa-del-link', JSON.stringify({ slug: 'abcdefg', vence: Date.now() - 1 }))
    render(<Bienvenida />)
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/autodidacta'))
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
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir' }))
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
