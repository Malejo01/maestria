// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { MuroDelTercerAlumno, VistaDelMuro } from './muro-del-tercer-alumno'
import { esMuroDelTercerAlumno } from './pantalla-de-limite'
import { MURO } from '@/lib/textos'
import type { CuerpoDeBloqueo } from '@/lib/planes'
import { CURSO_DEL_ALTA, CURSO_POR_LINK, PLANES_GRATIS, vocabularioDe } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

vi.mock('@/components/pagos/resumen-de-pago', () => ({ ResumenDePago: () => <div data-testid="resumen-de-pago" /> }))

afterEach(async () => {
  cleanup()
  // Radix programa un timer al cerrar un diálogo: se le da un turno para que corra antes del teardown (LS8).
  if (!vi.isFakeTimers()) await new Promise<void>((resolver) => setTimeout(resolver, 0))
})

const AHORA = new Date('2026-11-27T15:00:00Z')
const pinta = (props: Partial<Parameters<typeof VistaDelMuro>[0]> = {}) =>
  render(
    <Dialog open>
      <DialogContent>
        <VistaDelMuro
          cupoGratis={2}
          precioBloque={15000}
          evidencia={{ alumnos: 2, ejercicios: 46, desde: '2026-11-18T18:00:00Z', temaMasFlojo: 'Funciones' }}
          ahora={AHORA}
          pago={<div data-testid="pago">¿Tenés un código?</div>}
          onVolver={vi.fn()}
          {...props}
        />
      </DialogContent>
    </Dialog>,
  )

describe('VistaDelMuro (AB6)', () => {
  it('con evidencia: primero lo que practicaron, después la oferta, la garantía y el código', () => {
    pinta()
    const evidencia = screen.getByText('Tus 2 alumnos hicieron 46 ejercicios en 9 días. El tema más flojo: funciones.')
    const oferta = screen.getByText(/Sumá hasta 5 alumnos por \$\s?15\.000 al mes\./)
    // La evidencia va antes que la oferta.
    expect(evidencia.compareDocumentPosition(oferta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Si en 14 días ninguno de tus alumnos practicó, te devuelvo el pago.')).toBeTruthy()
    expect(screen.getByText(/Sin débito automático/)).toBeTruthy()
    expect(screen.getByTestId('pago').textContent).toMatch(/¿Tenés un código\?/)
  })

  it('sin evidencia: el texto honesto, sin números inventados', () => {
    pinta({ evidencia: { alumnos: 0, ejercicios: 0, desde: null, temaMasFlojo: null } })
    expect(screen.getByText('Todavía no practicaron: probá primero con tus 2 alumnos.')).toBeTruthy()
    expect(document.querySelector('[data-evidencia]')?.getAttribute('data-evidencia')).toBe('no')
  })

  it('sin la variable de precio: la oferta no dice ningún monto', () => {
    pinta({ precioBloque: null })
    const oferta = document.querySelector('[data-oferta]')?.textContent ?? ''
    expect(oferta).toBe('Sumá hasta 5 alumnos con el plan Particular.')
    expect(oferta).not.toMatch(/\$/)
  })
})

describe('esMuroDelTercerAlumno', () => {
  const bloqueo = (plan: Partial<CuerpoDeBloqueo['plan']>) => ({ error: '', plan: { motivo: 'sin_cupo', estado: 'gratis', tipo: 'particular', ...plan } }) as CuerpoDeBloqueo
  it('sólo para el gratis sin cupo (Particular)', () => {
    expect(esMuroDelTercerAlumno(bloqueo({}))).toBe(true)
    expect(esMuroDelTercerAlumno(bloqueo({ estado: 'activo' }))).toBe(false)
    expect(esMuroDelTercerAlumno(bloqueo({ motivo: 'tope_cuestionarios' }))).toBe(false)
    expect(esMuroDelTercerAlumno(bloqueo({ tipo: 'aula' }))).toBe(false)
  })
})

/** EQB27.1 · En curso el muro no vende el plan Particular: manda el link. */
describe('MuroDelTercerAlumno según la modalidad', () => {
  const curso = (id: number, name: string, member_count = 0, status = 'open') => ({ id, name, join_code: `COD${id}`, status, member_count })
  const montar = (modalidad: 'curso' | 'particular', cursos: unknown[] = [curso(1, '3.º A')], destino?: number | null) => {
    olvidarLecturas()
    const pedidos: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      pedidos.push(url)
      return new Response(JSON.stringify(url === '/api/teacher/classrooms' ? { classrooms: cursos } : { evidencia: null }), { status: 200 })
    })
    render(
      <Dialog open>
        <DialogContent>
          <MuroDelTercerAlumno cupoGratis={2} precioBloque={15000} modalidad={modalidad} alumnosPorCurso={35} destino={destino} onVolver={vi.fn()} />
        </DialogContent>
      </Dialog>,
    )
    return pedidos
  }
  afterEach(() => vi.unstubAllGlobals())

  it('curso: el mensaje y el link del curso, sin plan Particular ni pago', async () => {
    montar('curso')
    expect(screen.getByRole('heading', { name: CURSO_POR_LINK.titulo })).toBeTruthy()
    expect(screen.getByText(CURSO_POR_LINK.texto(2, 35))).toBeTruthy()
    expect(await screen.findByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º A') })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Particular|\$/)
    expect(screen.queryByTestId('resumen-de-pago')).toBeNull()
  })

  it('curso con un curso que ya recibe por link: ese link; si ninguno, uno por curso con su nombre', async () => {
    montar('curso', [curso(1, '3.º A', 3), { ...curso(2, '3.º B'), recibePorLink: false }, curso(3, 'Viejo', 9, 'closed')])
    expect(await screen.findByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º A') })).toBeTruthy()
    cleanup()
    montar('curso', [curso(1, '3.º A'), curso(2, '3.º B')])
    expect(await screen.findByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º A') })).toBeTruthy()
    expect(screen.getByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º B') })).toBeTruthy()
  })

  it('EQB27.1b · con más de un curso abierto avisa que el gratis recibe en uno solo; con uno, no', async () => {
    montar('curso', [curso(1, '3.º A'), curso(2, '3.º B')])
    expect(await screen.findByText(CURSO_POR_LINK.unSoloCursoElPrimero)).toBeTruthy()
    cleanup()
    montar('curso', [curso(1, '3.º A', 3), { ...curso(2, '3.º B'), recibePorLink: false }])
    expect(await screen.findByText(CURSO_POR_LINK.unSoloCurso('3.º A'))).toBeTruthy()
    cleanup()
    montar('curso', [curso(1, '3.º A'), curso(3, 'Viejo', 9, 'closed')])
    await screen.findByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º A') })
    expect(screen.queryByText(/recibe por link en un solo curso/)).toBeNull()
  })

  it('EQB29.1 · el curso elegido no recibe: el aviso con el que sí y ningún botón que copie el de otro', async () => {
    montar('curso', [{ ...curso(1, '3.º A', 3), recibePorLink: true }, { ...curso(2, '3.º B'), recibePorLink: false }], 2)
    expect(await screen.findByRole('heading', { name: CURSO_DEL_ALTA.sinLinkTitulo('3.º B') })).toBeTruthy()
    expect(screen.getByText(CURSO_POR_LINK.noRecibe('3.º A', vocabularioDe('curso')))).toBeTruthy()
    expect(screen.getByRole('link', { name: PLANES_GRATIS.irAPrecios }).getAttribute('href')).toBe('/precios')
    expect(screen.queryByRole('button', { name: /Copiar el link/ })).toBeNull()
    expect(screen.queryByText(CURSO_POR_LINK.texto(2, 35))).toBeNull()
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
  })

  it('EQB29.1 · el curso elegido recibe: un solo botón, el de ese curso, con su nombre', async () => {
    montar('curso', [curso(1, '3.º A'), curso(2, '3.º B')], 2)
    expect(await screen.findByRole('button', { name: CURSO_POR_LINK.copiarDe('3.º B') })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Copiar el link/ })).toHaveLength(1)
    expect(screen.getByRole('heading', { name: CURSO_POR_LINK.titulo })).toBeTruthy()
  })

  it('EQB29.1 · mientras se lee el curso elegido no se promete ningún link', () => {
    montar('curso', [curso(2, '3.º B')], 2)
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
    expect(screen.getByText(CURSO_DEL_ALTA.buscando)).toBeTruthy()
  })

  it('EQB29.1b · alta sin curso destino: no ofrece copiar el link de otra materia', () => {
    const pedidos = montar('curso', [curso(1, '3.º A', 3)], null)
    expect(screen.getByRole('heading', { name: CURSO_DEL_ALTA.sinCursoTitulo })).toBeTruthy()
    expect(screen.getByText(CURSO_DEL_ALTA.sinCurso)).toBeTruthy()
    // EQB30.2 · Además de «Volver», el camino para crearlo.
    expect(screen.getByRole('link', { name: CURSO_DEL_ALTA.crearCurso }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos&crear=grupo')
    expect(screen.queryByRole('button', { name: /Copiar el link/ })).toBeNull()
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
    expect(pedidos).not.toContain('/api/teacher/classrooms')
  })

  it('EQB31.2 · el link lleva la materia del alta', () => {
    render(
      <Dialog open>
        <DialogContent>
          <MuroDelTercerAlumno cupoGratis={2} precioBloque={null} modalidad="curso" alumnosPorCurso={35} destino={null} materiaDelAlta={7} onVolver={vi.fn()} />
        </DialogContent>
      </Dialog>,
    )
    expect(screen.getByRole('link', { name: CURSO_DEL_ALTA.crearCurso }).getAttribute('href')).toBe('/teacher?seccion=alumnos&vista=grupos&crear=grupo&materia=7')
  })
  it('curso sin ningún curso abierto: lo dice', async () => {
    montar('curso', [])
    expect(await screen.findByText(CURSO_POR_LINK.sinCurso)).toBeTruthy()
  })

  it('particular: como siempre, con la oferta y el pago', () => {
    const pedidos = montar('particular')
    expect(document.querySelector('[data-oferta]')).toBeTruthy()
    expect(screen.getByTestId('resumen-de-pago')).toBeTruthy()
    expect(screen.queryByText(CURSO_POR_LINK.titulo)).toBeNull()
    expect(pedidos).not.toContain('/api/teacher/classrooms')
  })
})


describe('EQB30.2 · «Crear el curso» cierra el diálogo del alta', () => {
  it('avisa antes de navegar', () => {
    const alIr = vi.fn()
    render(
      <Dialog open>
        <DialogContent>
          <MuroDelTercerAlumno cupoGratis={2} precioBloque={null} modalidad="curso" alumnosPorCurso={35} destino={null} alIr={alIr} onVolver={vi.fn()} />
        </DialogContent>
      </Dialog>,
    )
    const enlace = screen.getByRole('link', { name: CURSO_DEL_ALTA.crearCurso })
    enlace.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(enlace)
    expect(alIr).toHaveBeenCalledTimes(1)
  })
})

/** §36 de B · Qué se puede seguir haciendo sin pagar, y no hablar de un solo alumno cuando hay dos. */
describe('el muro · §36', () => {
  const unSoloPractico = { alumnos: 1, ejercicios: 8, desde: null, temaMasFlojo: null }

  it('dice que puede seguir gratis con sus alumnos, con el número del tope', () => {
    pinta({ alumnos: 2 })
    expect(screen.getByText(MURO.seguirGratis(2))).toBeTruthy()
    expect(MURO.seguirGratis(2)).toBe('Podés seguir gratis con tus 2 alumnos.')
    expect(MURO.seguirGratis(1)).toBe('Podés seguir gratis con tu alumno.')
  })

  it('con menos alumnos que el tope (una planilla que no entra), no lo dice', () => {
    pinta({ alumnos: 0 })
    expect(screen.queryByText(MURO.seguirGratis(2))).toBeNull()
  })

  it('tiene dos y practicó uno: «Uno de tus 2 alumnos hizo…»', () => {
    pinta({ alumnos: 2, evidencia: unSoloPractico })
    expect(screen.getByText('Uno de tus 2 alumnos hizo 8 ejercicios.')).toBeTruthy()
  })

  it('tiene uno solo: como siempre', () => {
    pinta({ alumnos: 1, evidencia: unSoloPractico })
    expect(screen.getByText('Tu alumno hizo 8 ejercicios.')).toBeTruthy()
  })
})
