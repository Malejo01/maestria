// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Caparazon } from './caparazon'
import { NAVEGACION } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

const ruta = vi.hoisted(() => ({ pathname: '/aulas', consulta: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => ruta.pathname,
  useSearchParams: () => new URLSearchParams(ruta.consulta),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('next-auth/react', () => ({ signIn: vi.fn(), signOut: vi.fn(), useSession: () => ({ data: null, status: 'unauthenticated' }) }))

// LS136 · La campanita y las demás lecturas de la barra piden datos con fetch: sin un servidor, contestaban con un error después
// de la última aserción y movían el estado fuera de act (17 avisos). Por defecto la lectura queda colgada.
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  ruta.pathname = '/aulas'
  ruta.consulta = ''
})

describe('Caparazon — «Saltar al contenido» (AG)', () => {
  it('es lo primero que se enfoca y lleva al contenido principal', () => {
    render(
      <Caparazon quien={null}>
        <p>contenido</p>
      </Caparazon>,
    )
    const salto = screen.getByRole('link', { name: NAVEGACION.saltar })
    expect(salto.getAttribute('href')).toBe('#contenido')
    const enfocables = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, [tabindex="0"]'))
    expect(enfocables[0]).toBe(salto)
    const principal = document.getElementById('contenido')
    expect(principal?.tagName).toBe('MAIN')
    expect(principal?.contains(screen.getByText('contenido'))).toBe(true)
  })
})

describe('Caparazon — anillo de foco (EQB9.9)', () => {
  it('el encabezado dibuja el anillo de foco de 3 px en todo lo que contiene', () => {
    render(<Caparazon quien={null}><p>contenido</p></Caparazon>)
    expect(document.querySelector('header')?.className).toContain('[&_:focus-visible]:[outline-width:3px]')
  })
})

describe('Caparazon — alto de la barra (BJ9)', () => {
  it('publica el alto real del header en --alto-barra y lo quita al desmontar', () => {
    const original = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = () => ({ height: 68 }) as DOMRect
    try {
      const { unmount } = render(
        <Caparazon quien={null}>
          <p>contenido</p>
        </Caparazon>,
      )
      expect(document.documentElement.style.getPropertyValue('--alto-barra')).toBe('68px')
      unmount()
      expect(document.documentElement.style.getPropertyValue('--alto-barra')).toBe('')
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original
    }
  })
})

describe('Caparazon — un solo «Agregar alumno» por pantalla (AQ2)', () => {
  const docente = { nombre: 'Mónica', email: null, rol: 'DOCENTE' as const, esInvitado: false, esAdmin: false, modalidad: 'particular' as const }
  const botonDeLaBarra = () => document.querySelector('header a[data-recorrido="alumno"]') as HTMLElement

  it('en «Hoy» el «+ Alumno» de la barra se oculta en cualquier ancho: ya están los accesos grandes', () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(botonDeLaBarra().className).toContain('hidden')
  })

  it('en las otras secciones sigue a mano', () => {
    ruta.pathname = '/teacher'
    ruta.consulta = 'seccion=tareas'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(botonDeLaBarra().className).not.toContain('hidden')
  })
})

describe('Caparazon — «¿Qué querés hacer?» en la barra del docente (AT1)', () => {
  const docente = { nombre: 'Mónica', email: null, rol: 'DOCENTE' as const, esInvitado: false, esAdmin: false, modalidad: 'particular' as const }
  const alumno = { nombre: 'Ana', email: null, rol: 'ALUMNO' as const, esInvitado: false, esAdmin: false }

  it('el docente lo tiene en la barra, con la lupa para el celular', () => {
    ruta.pathname = '/teacher'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(document.querySelector('header [data-buscador-barra] input[role="combobox"]')).toBeTruthy()
    expect(document.querySelector('header [data-lupa-del-buscador]')).toBeTruthy()
  })

  it('también en «Mi cuenta», que es una pantalla del docente', () => {
    ruta.pathname = '/cuenta'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(document.querySelector('header [data-buscador-barra]')).toBeTruthy()
  })

  it('el alumno, el invitado, el visitante y el docente mirando como alumno no lo tienen', () => {
    render(<Caparazon quien={alumno}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-barra]')).toBeNull()
    cleanup()
    render(<Caparazon quien={{ ...alumno, esInvitado: true }}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-barra]')).toBeNull()
    cleanup()
    render(<Caparazon quien={null}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-barra]')).toBeNull()
    cleanup()
    ruta.pathname = '/aulas'
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    expect(document.querySelector('[data-buscador-barra]')).toBeNull()
    expect(document.querySelector('[data-lupa-del-buscador]')).toBeNull()
  })
})

import { RESERVA_DEL_REPORTE } from '@/lib/reserva-del-reporte'

describe('Caparazon — el pie fijo no tapa el contenido (AT5)', () => {
  it('el relleno de abajo suma la altura medida del pie fijo (--alto-barra-de-accion)', () => {
    ruta.pathname = '/teacher'
    const docente = { nombre: 'Mónica', email: null, rol: 'DOCENTE' as const, esInvitado: false, esAdmin: false, modalidad: 'particular' as const }
    render(<Caparazon quien={docente}><p>x</p></Caparazon>)
    const clases = document.getElementById('contenido')!.className
    // BD9: la misma reserva que el botón de reportar (lib/reserva-del-reporte.ts), con la barra inferior y el pie fijo.
    expect(clases).toContain(RESERVA_DEL_REPORTE.celular)
    expect(clases).toContain(RESERVA_DEL_REPORTE.escritorio)
    expect(clases).toContain('--alto-barra-de-accion')
  })

  it('sin barra inferior también: el visitante lleva el mismo suma', () => {
    ruta.pathname = '/'
    render(<Caparazon quien={null}><p>x</p></Caparazon>)
    expect(document.getElementById('contenido')!.className).toContain(RESERVA_DEL_REPORTE.celular)
  })
})

describe('Caparazon — landmarks (LS5)', () => {
  const alumno = { nombre: 'Ana', email: 'ana@x.com', rol: 'ALUMNO' as const, esInvitado: false, esAdmin: false }

  it('las dos navegaciones (barra de arriba y de abajo) tienen nombres distintos', () => {
    render(
      <Caparazon quien={alumno}>
        <p>contenido</p>
      </Caparazon>,
    )
    const nombres = Array.from(document.querySelectorAll('nav')).map((n) => n.getAttribute('aria-label'))
    expect(nombres).toContain(NAVEGACION.etiquetaNav)
    expect(nombres).toContain(NAVEGACION.etiquetaNavInferior)
    expect(new Set(nombres).size).toBe(nombres.length)
  })

  it('sin cuestionario hay un solo <main>: el del caparazón', () => {
    render(
      <Caparazon quien={alumno}>
        <p>contenido</p>
      </Caparazon>,
    )
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.getElementById('contenido')?.tagName).toBe('MAIN')
  })

  it('con el cuestionario a pantalla completa el caparazón no expone landmark `main` (queda el del cuestionario) y conserva #contenido', () => {
    useAppStore.setState({ activeView: 'quiz' })
    try {
      render(
        <Caparazon quien={alumno}>
          <p>contenido</p>
        </Caparazon>,
      )
      const principal = document.getElementById('contenido')!
      expect(principal.getAttribute('role')).toBe('presentation')
      expect(screen.queryByRole('main')).toBeNull()
    } finally {
      // LS136 · El caparazón sigue montado y escucha el almacén: el cambio va dentro de act.
      act(() => useAppStore.setState({ activeView: 'dashboard' }))
    }
  })

  it('abrir y cerrar el cuestionario no remonta el contenido: el mismo nodo y el estado de adentro se conservan', () => {
    function Contador() {
      const [n, setN] = useState(0)
      return <button onClick={() => setN(n + 1)}>cuenta {n}</button>
    }
    render(
      <Caparazon quien={alumno}>
        <Contador />
      </Caparazon>,
    )
    const principal = document.getElementById('contenido')!
    fireEvent.click(screen.getByText('cuenta 0'))
    const boton = screen.getByText('cuenta 1')
    act(() => useAppStore.setState({ activeView: 'quiz' }))
    expect(document.getElementById('contenido')).toBe(principal)
    expect(principal.tagName).toBe('MAIN')
    expect(screen.getByText('cuenta 1', { selector: 'button' })).toBe(boton)
    act(() => useAppStore.setState({ activeView: 'dashboard' }))
    expect(document.getElementById('contenido')).toBe(principal)
    expect(principal.getAttribute('role')).toBeNull()
    expect(screen.getByText('cuenta 1')).toBe(boton)
  })
})

describe('Caparazon — el pie «Términos y condiciones» no salta (CJ5)', () => {
  it('`main` tiene al menos el alto de la pantalla: el pie empieza siempre bajo el borde, con poco o mucho contenido', () => {
    ruta.pathname = '/history'
    render(<Caparazon quien={null}><p>x</p></Caparazon>)
    const main = document.getElementById('contenido')!
    expect(main.className).toContain('min-h-dvh')
    // Sigue siendo hermano directo del pie (el pie no se esconde ni se fija: sigue en el flujo, después del contenido).
    const pie = document.querySelector('footer')!
    expect(main.nextElementSibling).toBe(pie)
    expect(pie.className).not.toMatch(/fixed|sticky|hidden/)
  })
})
