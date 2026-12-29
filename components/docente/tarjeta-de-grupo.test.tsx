// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TarjetaDeGrupo } from './tarjeta-de-grupo'
import { MIS_GRUPOS } from '@/lib/textos'

/**
 * M3. La tarjeta de *Mis grupos* abre la página del grupo con UN clic y con
 * Enter; Copiar link y Cerrar grupo hacen lo suyo sin abrirla.
 */
const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn() }) }))

const grupo = { id: 4, name: 'Matemática 1 Virtual', join_code: 'XYZ789', member_count: 25, assignment_count: 3 }

function dibujar(alCerrar = vi.fn()) {
  render(
    <ul>
      <TarjetaDeGrupo grupo={grupo} materia="Matemática · 1.º Sup." ocupado={false} alCerrar={alCerrar} />
    </ul>,
  )
  return { alCerrar }
}

beforeEach(() => {
  push.mockClear()
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
})
afterEach(cleanup)

describe('tarjeta de grupo', () => {
  it('LS447 · la tarjeta entera es del enlace (área extendida), no de un onClick del contenedor', () => {
    dibujar()
    const tarjeta = screen.getByTestId('tarjeta-grupo-4')
    const enlace = screen.getByRole('link', { name: 'Matemática 1 Virtual: abrir el grupo' })
    expect(tarjeta.className).toMatch(/(^| )relative( |$)/)
    expect(enlace.className).toContain('after:absolute')
    expect(enlace.className).toContain('after:inset-0')
    // Copiar link y Cerrar grupo quedan por encima del área extendida.
    for (const nombre of ['Copiar link del grupo Matemática 1 Virtual', 'Cerrar grupo']) {
      expect(screen.getByRole('button', { name: nombre }).closest('.z-10'), nombre).not.toBeNull()
    }
    // Un clic en el texto de la tarjeta ya no navega por sí solo: navega el enlace.
    fireEvent.click(screen.getByText(/Código XYZ789/))
    expect(push).not.toHaveBeenCalled()
  })

  it('LS447 · el clic en el enlace navega por el router (y Ctrl+clic lo deja al navegador)', async () => {
    dibujar()
    const enlace = screen.getByRole('link', { name: 'Matemática 1 Virtual: abrir el grupo' })
    await userEvent.click(enlace)
    expect(push).toHaveBeenCalledWith('/teacher/grupos/4')
    push.mockClear()
    fireEvent.click(enlace, { ctrlKey: true })
    expect(push).not.toHaveBeenCalled()
  })

  it('con el teclado: Tab llega al nombre y Enter abre', async () => {
    dibujar()
    const enlace = screen.getByRole('link', { name: 'Matemática 1 Virtual: abrir el grupo' })
    expect(enlace.getAttribute('href')).toBe('/teacher/grupos/4')
    enlace.focus()
    await userEvent.keyboard('{Enter}')
    expect(push).toHaveBeenCalledTimes(1)
    expect(push).toHaveBeenCalledWith('/teacher/grupos/4')
  })

  it('Copiar link copia y no navega', async () => {
    dibujar()
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link del grupo Matemática 1 Virtual' }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('/aula/XYZ789'))
    expect(push).not.toHaveBeenCalled()
    expect(await screen.findByText('Copiado')).toBeTruthy()
  })

  it('Cerrar grupo cierra y no navega', async () => {
    const { alCerrar } = dibujar()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar grupo' }))
    expect(alCerrar).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})

describe('tarjeta de grupo — modalidad (AF1, AC1)', () => {
  function conModalidad(particular: boolean) {
    render(
      <ul>
        <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={vi.fn()} particular={particular} />
      </ul>,
    )
  }

  it('particular: «Tu link para alumnos», la materia como enlace, el link con «Copiar link», la explicación y cuántos entraron', () => {
    conModalidad(true)
    const titulo = screen.getByText(MIS_GRUPOS.particular.rotuloTarjeta)
    // El enlace de apertura es la materia (no el nombre del grupo).
    const materia = screen.getByRole('link', { name: 'Matemática' })
    expect(materia.getAttribute('href')).toBe('/teacher/grupos/4')
    expect(titulo.compareDocumentPosition(materia) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText(MIS_GRUPOS.particular.explicacion('XYZ789'))).toBeTruthy()
    expect(screen.getByText(MIS_GRUPOS.particular.entraron(25))).toBeTruthy()
    // EQB36.2 · La particular no tiene grupos: el nombre accesible habla de la materia.
    expect(screen.getAllByRole('button', { name: MIS_GRUPOS.particular.copiarLink('Matemática') })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /grupo/i })).toBeNull()
  })

  it('particular: no hay «Cerrar grupo» ni el nombre del grupo repetido', () => {
    conModalidad(true)
    expect(screen.queryByRole('button', { name: MIS_GRUPOS.cerrar })).toBeNull()
    expect(screen.queryByText('Matemática 1 Virtual')).toBeNull()
    expect(screen.queryByText(/Código XYZ789/)).toBeNull()
  })

  it('curso: no cambia — sin «Tu link para alumnos» y con el link debajo del nombre', () => {
    conModalidad(false)
    expect(screen.queryByText(MIS_GRUPOS.particular.rotuloTarjeta)).toBeNull()
    expect(screen.queryByText(MIS_GRUPOS.particular.explicacion('XYZ789'))).toBeNull()
    const nombre = screen.getByRole('link', { name: 'Matemática 1 Virtual: abrir el grupo' })
    const copiar = screen.getByRole('button', { name: 'Copiar link del grupo Matemática 1 Virtual' })
    expect(nombre.compareDocumentPosition(copiar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin indicar modalidad se comporta como curso', () => {
    render(
      <ul>
        <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={vi.fn()} />
      </ul>,
    )
    expect(screen.queryByText(MIS_GRUPOS.particular.rotuloTarjeta)).toBeNull()
  })
})

describe('tarjeta de grupo (AT3) · cuenta a los invitados', () => {
  it('curso: «27 alumnos (2 invitados, todavía no entraron)», el total del cupo', () => {
    render(
      <ul>
        <TarjetaDeGrupo grupo={{ ...grupo, member_count: 25, invited_count: 2, student_count: 27 }} materia="Matemática" ocupado={false} alCerrar={vi.fn()} />
      </ul>,
    )
    expect(screen.getByText(/27 alumnos \(2 invitados, todavía no entraron\)/)).toBeTruthy()
  })

  it('sin invitados, igual que antes', () => {
    render(
      <ul>
        <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={vi.fn()} />
      </ul>,
    )
    expect(screen.getByText(/25 alumnos · 3 tareas mandadas/)).toBeTruthy()
  })

  it('particular: dice cuántos entraron y cuántos invitados faltan', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'x' }), { status: 500 })))
    render(
      <ul>
        <TarjetaDeGrupo grupo={{ ...grupo, member_count: 1, invited_count: 1, student_count: 2 }} materia="Matemática" ocupado={false} alCerrar={vi.fn()} particular />
      </ul>,
    )
    // EQB36.2 · La cantidad queda para cuando no se pudo leer el nombre.
    expect(await screen.findByText('Entró 1 alumno. Hay 1 invitado que todavía no entró.')).toBeTruthy()
    vi.unstubAllGlobals()
  })
})

describe('EQB23.1 · particular con invitados sin entrar', () => {
  const conUno = (join_code: string) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ alumnos: [{ nombre: 'eqb-Julia Recorrido', pendiente: { codigo: join_code } }] }), { status: 200 })))
    render(
      <ul>
        <TarjetaDeGrupo grupo={{ ...grupo, member_count: 0, invited_count: 1, student_count: 1 }} materia="Matemática" ocupado={false} alCerrar={vi.fn()} particular />
      </ul>,
    )
  }

  it('con un solo invitado, lo nombra', async () => {
    conUno('XYZ789')
    expect(await screen.findByText('eqb-Julia todavía no entró.')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('con varios, la cantidad, sin repetir «no entró nadie»', () => {
    expect(MIS_GRUPOS.particular.entraron(0, 3)).toBe('Hay 3 invitados que todavía no entraron.')
    expect(MIS_GRUPOS.particular.entraron(0)).toBe('Todavía no entró nadie.')
    expect(MIS_GRUPOS.particular.entraron(2, 1, 'Julia')).toBe('Entraron 2 alumnos. Julia todavía no entró.')
  })
})

describe('LS5 · vocabulario de cursos', () => {
  it('con modalidad curso el botón dice «Cerrar curso»', async () => {
    const { vocabularioDe } = await import('@/lib/textos')
    render(
      <ul>
        <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={vi.fn()} vocabulario={vocabularioDe('curso')} />
      </ul>,
    )
    expect(screen.getByRole('button', { name: 'Cerrar curso' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cerrar grupo' })).toBeNull()
  })
})

describe('tarjeta de un curso que no recibe por link (EQB28.2)', () => {
  const pintar = (member_count: number) =>
    render(
      <ul>
        <TarjetaDeGrupo grupo={{ ...grupo, member_count, recibePorLink: false }} materia="Matemática" ocupado={false} alCerrar={vi.fn()} cursoQueRecibe="3.º A" />
      </ul>,
    )

  it('sin nadie: no ofrece copiar, dice cuál recibe y lleva a los planes', () => {
    pintar(0)
    expect(screen.getByText('Con el plan gratis, el link recibe alumnos en un solo grupo: 3.º A. Para sumar este grupo, mirá los planes.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver los planes' }).getAttribute('href')).toBe('/precios')
    expect(screen.queryByRole('button', { name: MIS_GRUPOS.copiarLink(grupo.name) })).toBeNull()
    // EQB28.2c · Ni el código: dictado, también rechaza.
    expect(screen.getByTestId('tarjeta-grupo-4').textContent).not.toMatch(/XYZ789|Código/)
    expect(screen.getByText(MIS_GRUPOS.resumen(null, 0, 3))).toBeTruthy()
  })

  it('con alumnos por nombre, el link queda y el aviso lo aclara', () => {
    pintar(2)
    expect(screen.getByText(MIS_GRUPOS.resumen(grupo.join_code, 2, 3))).toBeTruthy()
    expect(screen.getByText(/Los que cargaste por nombre sí entran\./)).toBeTruthy()
    expect(screen.getByRole('button', { name: MIS_GRUPOS.copiarLink(grupo.name) })).toBeTruthy()
  })
})

describe('EQB36.2 · particular con la lectura lenta', () => {
  it('mientras busca el nombre no dice «Hay 1 invitado»; cuando llega, lo nombra', async () => {
    let responder!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (responder = r))))
    render(
      <ul>
        <TarjetaDeGrupo grupo={{ ...grupo, member_count: 3, invited_count: 1, student_count: 4 }} materia="Matemática" ocupado={false} alCerrar={vi.fn()} particular />
      </ul>,
    )
    expect(screen.getByText('Entraron 3 alumnos.')).toBeTruthy()
    expect(screen.queryByText(/invitado/)).toBeNull()
    responder(new Response(JSON.stringify({ alumnos: [{ nombre: 'eqb-Dante Recorrido', pendiente: { codigo: 'XYZ789' } }] }), { status: 200 }))
    expect(await screen.findByText('Entraron 3 alumnos. eqb-Dante todavía no entró.')).toBeTruthy()
    vi.unstubAllGlobals()
  })
})

describe('C556 y C561 · la tarjeta del link', () => {
  const dibujarLink = (mostrarNombre: boolean) =>
    render(
      <ul>
        <TarjetaDeGrupo grupo={grupo} materia="Matemática" ocupado={false} alCerrar={() => {}} particular mostrarNombre={mostrarNombre} />
      </ul>,
    )

  it('C561 · el nombre de la materia mide 44 px', () => {
    dibujarLink(false)
    expect(screen.getByRole('link', { name: 'Matemática' }).className.split(' ')).toContain('min-h-11')
    expect(screen.queryByText(grupo.name)).toBeNull()
  })

  it('C556 · con otro grupo de la materia, el enlace y «Copiar» dicen cuál es', () => {
    dibujarLink(true)
    expect(screen.getByRole('link', { name: /Matemática 1 Virtual/ })).toBeTruthy()
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe(MIS_GRUPOS.particular.copiarLink(`Matemática · ${grupo.name}`))
  })
})
