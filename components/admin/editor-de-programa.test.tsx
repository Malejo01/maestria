// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test', displayName: 'Admin' }) }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  listarProgramas: async () => [
    { id: 1, slug: null, nombre: 'Un nombre de materia bastante largo para ver cómo se acomoda en el celular', carrera: 'Una carrera ficticia con nombre largo', anio: 2, nivel: 'Superior', estado: 'borrador', unidades: 4, temas: 20, creadoEl: '2026-12-11T10:00:00.000Z', actualizadoEl: '2026-12-11T10:00:00.000Z', publicadoEl: null },
  ],
}))

import { EditorDePrograma } from './editor-de-programa'
import ProgramasAdminPage from '@/app/admin/programas/page'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

afterEach(cleanup)

const PROGRAMA = {
  id: 1,
  slug: 'abcdefg',
  estado: 'publicado' as const,
  nombre: 'Materia ficticia',
  carrera: 'Carrera ficticia',
  anio: 2,
  nivel: 'Superior',
  archivoNombre: 'programa-ficticio.pdf',
  version: '2026-12-11 10:00:00.123456+00',
  temario: [
    { id: 'u-1', name: 'Unidad uno con un nombre larguísimo para que ocupe varias líneas en una pantalla de 320', topics: [{ id: 'u-1-t-1', name: 'Un tema con un nombre larguísimo que en el celular no entra en una sola línea' }, { id: 'u-1-t-2', name: 'Otro' }] },
    { id: 'u-2', name: 'Unidad dos', topics: [{ id: 'u-2-t-1', name: 'Tema' }] },
  ],
}

/**
 * Clases que valen por debajo de `sm` (sin prefijo de breakpoint) y fuerzan un ancho: a 320 px desbordan.
 * `w-full`, `w-auto`, `min-w-0`, `max-w-full` y los `size-*` de los íconos están bien.
 */
function anchosFijosSinPrefijo(raiz: HTMLElement): string[] {
  const malos: string[] = []
  for (const el of Array.from(raiz.querySelectorAll('*'))) {
    if (el instanceof SVGElement) continue
    for (const clase of (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)) {
      if (clase.includes(':')) continue // sm:, md:, hover:, disabled:…
      if (/^(w|min-w|basis)-(\d|\[|px$|screen)/.test(clase) && clase !== 'min-w-0') malos.push(`${el.tagName.toLowerCase()}.${clase}`)
      if (/^w-\d/.test(clase) && !/^w-(full|auto)$/.test(clase)) malos.push(`${el.tagName.toLowerCase()}.${clase}`)
    }
  }
  return malos
}

describe('BR1e · el editor y la lista a menos de sm: nada fuerza un ancho fijo', () => {
  it('el editor', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    expect(anchosFijosSinPrefijo(container)).toEqual([])
  })

  it('los campos de unidad y de tema ocupan toda la fila en celular (los botones pasan abajo)', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const campos = Array.from(container.querySelectorAll<HTMLTextAreaElement>('[data-unidad] textarea'))
    expect(campos.length).toBe(5) // 2 unidades + 3 temas
    for (const campo of campos) {
      expect(campo.className).toContain('flex-[1_1_100%]')
      expect(campo.className).toContain('sm:flex-[1_1_0%]')
      expect(campo.className).toContain('min-w-0')
    }
    // La fila puede envolver: sin eso los botones no bajan.
    for (const campo of campos) expect(campo.parentElement?.className).toContain('flex-wrap')
  })

  it('cada botón de acción mide al menos 44 px (size-11 o min-h-11)', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    for (const boton of Array.from(container.querySelectorAll('button'))) {
      expect(/(^|\s)(size-11|min-h-11)(\s|$)/.test(boton.className), boton.getAttribute('aria-label') ?? boton.textContent ?? '').toBe(true)
    }
  })

  it('la lista de programas', async () => {
    const { container } = render(await ProgramasAdminPage())
    expect(container.querySelector('[data-programa]')).not.toBeNull()
    expect(anchosFijosSinPrefijo(container)).toEqual([])
  })
})

describe('BR1f · nombres de unidad y tema en un textarea que crece solo', () => {
  const montar = () => render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)

  it('son textarea de una fila, con field-sizing, sin scroll propio y con su etiqueta y tope', () => {
    const { container } = montar()
    const campos = Array.from(container.querySelectorAll<HTMLTextAreaElement>('[data-unidad] textarea'))
    expect(campos).toHaveLength(5)
    for (const campo of campos) {
      expect(campo.rows).toBe(1)
      expect(campo.className).toContain('field-sizing-content')
      expect(campo.className).toContain('resize-none')
      expect(campo.className).toContain('overflow-hidden')
      expect(campo.className).toContain('min-h-11')
      expect(campo.getAttribute('aria-label')).toBeTruthy()
      expect(campo.maxLength).toBe(200)
    }
    expect(container.querySelectorAll('[data-unidad] input')).toHaveLength(0)
  })

  it('Enter no agrega una línea', () => {
    montar()
    const campo = screen.getByLabelText('Nombre de la unidad 2', { exact: true })
    const sinPrevenir = fireEvent.keyDown(campo, { key: 'Enter' })
    expect(sinPrevenir).toBe(false) // preventDefault: el navegador no inserta el salto
  })

  it('un pegado con saltos de línea se aplana a un espacio', () => {
    montar()
    const campo = screen.getByLabelText('Nombre de la unidad 2', { exact: true }) as HTMLTextAreaElement
    fireEvent.change(campo, { target: { value: 'Primera\r\n  segunda\n\n\ntercera' } })
    expect(campo.value).toBe('Primera segunda tercera')
  })

  it('el nombre largo se ve completo: el texto entero está en el campo (no hay recorte por ancho)', () => {
    montar()
    const largo = screen.getByLabelText('Nombre de la unidad 1', { exact: true }) as HTMLTextAreaElement
    expect(largo.value).toBe(PROGRAMA.temario[0].name)
  })

  it('sumar un tema deja el foco en el campo nuevo', async () => {
    const { container } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Sumar tema a la unidad 2' }))
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    const activo = document.activeElement as HTMLElement
    expect(activo.tagName).toBe('TEXTAREA')
    expect(activo.getAttribute('aria-label')).toBe('Tema 2 de la unidad 2')
    expect(container.contains(activo)).toBe(true)
  })
})

describe('LS220 · las flechas deshabilitadas del editor se ven en oscuro', () => {
  it('«Subir» de la primera unidad y del primer tema: deshabilitadas, con el ícono en texto-suave y el cuadro tenue, sin opacidad ni ocultarlas', () => {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    for (const nombre of ['Subir la unidad 1', 'Subir el tema 1 de la unidad 1']) {
      const flecha = screen.getByRole('button', { name: nombre }) as HTMLButtonElement
      expect(flecha.disabled).toBe(true)
      const clases = flecha.className
      // Tokens del sistema: ícono texto-suave sobre superficie-base con borde tenue; opacity-100 anula la mitad de opacidad del primitivo.
      expect(clases).toContain('disabled:text-texto-suave')
      expect(clases).toContain('disabled:bg-superficie-base')
      expect(clases).toContain('disabled:border-borde')
      expect(clases).toContain('disabled:opacity-100')
      expect(flecha.querySelector('svg')).toBeTruthy()
    }
  })
})

describe('L19-d · publicar y archivar dicen el portal', () => {
  const BORRADOR = { ...PROGRAMA, estado: 'borrador' as const, slug: null }
  const VISIBLE = { nombre: 'Instituto Demo', visible: true }
  const APAGADO = { nombre: 'Instituto Demo', visible: false }

  afterEach(() => vi.unstubAllGlobals())

  async function publicar(portal?: { nombre: string; visible: boolean } | null) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ programa: { slug: 'abcdefg', estado: 'publicado', nombre: 'Materia ficticia', version: 'v2' } }), { status: 200, headers: { 'content-type': 'application/json' } })),
    )
    const { container } = render(<EditorDePrograma programa={BORRADOR} base="https://ejemplo.test" portal={portal} />)
    fireEvent.click(screen.getByRole('button', { name: T.estado.publicar }))
    const aviso = () => container.querySelector('[data-aviso-de-estado]')?.textContent
    await waitFor(() => expect(aviso()).not.toBe(''))
    return aviso()
  }

  it('con el portal visible', async () => {
    expect(await publicar(VISIBLE)).toBe('Publicado. Ya se ve en el portal de Instituto Demo.')
  })

  it('con el portal apagado', async () => {
    expect(await publicar(APAGADO)).toBe(T.estado.publicadoPortalApagado('Instituto Demo'))
  })

  it('sin portal, el texto de siempre', async () => {
    expect(await publicar(null)).toBe(T.estado.publicado)
  })

  async function abrirArchivar(portal: { nombre: string; visible: boolean } | null) {
    render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" portal={portal} />)
    fireEvent.click(screen.getByRole('button', { name: T.estado.archivar }))
    return screen.findByRole('alertdialog')
  }

  it.each([VISIBLE, APAGADO])('el diálogo de archivar con portal suma la línea (visible: $visible)', async (portal) => {
    const dialogo = await abrirArchivar(portal)
    // Todo adentro de lo que el lector de pantalla lee al abrir (aria-describedby).
    const descripcion = document.getElementById(dialogo.getAttribute('aria-describedby') ?? '')
    expect(descripcion?.textContent).toBe(`${T.estado.archivarDetalle} ${T.estado.archivarEnPortal('Instituto Demo')}`)
    // Un nombre largo sin espacios no ensancha el diálogo.
    expect(descripcion?.className).toContain('[overflow-wrap:anywhere]')
  })

  it('sin portal el diálogo no la suma', async () => {
    const dialogo = await abrirArchivar(null)
    expect(dialogo.textContent).not.toContain('portal')
  })
})
