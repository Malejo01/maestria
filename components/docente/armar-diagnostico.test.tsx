// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ArmarDiagnostico } from './armar-diagnostico'
import { DIAGNOSTICO } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const unidades = [
  {
    id: 'u1',
    name: 'Unidad I · Números',
    topics: ['Naturales', 'Enteros', 'Fracciones', 'Decimales', 'Porcentaje'].map((name, i) => ({ id: `t${i}`, name })),
  },
]

function servidor() {
  return vi.fn(async (url: string) => {
    if (url === '/api/teacher/diagnosticos') return new Response(JSON.stringify({ diagnosticoId: 7 }), { status: 200 })
    if (url.endsWith('/cuestionarios')) return new Response(JSON.stringify({ quizId: 41, preguntas: 5 }), { status: 200 })
    return new Response('{}', { status: 404 })
  })
}

describe('BM2h · mientras genera', () => {
  it('dice cuánto suele tardar', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/teacher/diagnosticos') return new Response(JSON.stringify({ diagnosticoId: 7 }), { status: 200 })
      return new Promise<Response>(() => {})
    }))
    render(
      <ArmarDiagnostico abierto onCambiar={() => {}} destino={{ alumno: 'u9' }} nombre="Bruno" materia="Matemática" unidades={unidades} temasDificiles={[]} alTerminar={() => {}} />,
    )
    fireEvent.click(screen.getByRole('radio', { name: /Integral/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar' }))
    expect(await screen.findByText(DIAGNOSTICO.dialogo.generando(1, 1))).toBeTruthy()
    expect(screen.getByText(DIAGNOSTICO.dialogo.tardaHasta)).toBeTruthy()
  })
})

describe('L1 · al terminar de generar el diagnóstico', () => {
  it('dice que falta aprobar; antes de aprobar no se ofrece editar y sí revisá y aprobá', async () => {
    vi.stubGlobal('fetch', servidor())
    render(
      <ArmarDiagnostico
        abierto
        onCambiar={() => {}}
        destino={{ alumno: 'u9' }}
        nombre="Bruno Quiroga"
        materia="Matemática"
        unidades={unidades}
        temasDificiles={[]}
        alTerminar={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: /Integral/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar' }))

    expect(await screen.findByText('Listo. Quedaron armados para Bruno Quiroga, falta que los apruebes.')).toBeTruthy()
    const titulo = 'Integral'
    // AD1: sin aprobar, nada se manda: está «Revisá y aprobá» y no «Editar preguntas».
    expect(screen.getByRole('button', { name: `Revisá y aprobá ${titulo}` })).toBeTruthy()
    expect(screen.queryByRole('button', { name: `Editar preguntas de ${titulo}` })).toBeNull()
    expect(screen.getByRole('button', { name: `Ver ${titulo} como alumno` })).toBeTruthy()
    expect(screen.getByRole('button', { name: `Hacer ${titulo} vos` })).toBeTruthy()
    expect(screen.getByRole('link', { name: `Imprimir ${titulo}` }).getAttribute('href')).toBe('/teacher/diagnosticos/imprimir/41?alumno=u9')
    // A 390 px las mismas acciones van en el menú "…".
    expect(screen.getByRole('button', { name: `Qué hacer con ${titulo}` })).toBeTruthy()
    // Ya está guardado: no hay un botón de guardar.
    expect(screen.queryByRole('button', { name: /Guardar/ })).toBeNull()
  })

  it('sin nombre (grupo) no nombra a nadie', async () => {
    vi.stubGlobal('fetch', servidor())
    render(
      <ArmarDiagnostico
        abierto
        onCambiar={() => {}}
        destino={{ alumno: 'u9' }}
        materia="Matemática"
        unidades={unidades}
        temasDificiles={[]}
        alTerminar={() => {}}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Generar' }))
    expect(await screen.findByText('Listo. Quedaron armados, falta que los apruebes.')).toBeTruthy()
  })
})

describe('AG · nombres accesibles de cierre', () => {
  it('nunca hay dos botones llamados «Cerrar»: la X se nombra distinto', async () => {
    vi.stubGlobal('fetch', servidor())
    render(
      <ArmarDiagnostico abierto onCambiar={() => {}} destino={{ alumno: 'u9' }} nombre="Bruno Quiroga" materia="Matemática" unidades={unidades} temasDificiles={[]} alTerminar={() => {}} />,
    )
    expect(screen.getByRole('button', { name: DIAGNOSTICO.dialogo.cerrarSinArmar })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Integral/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Generar' }))
    await screen.findByText('Listo. Quedaron armados para Bruno Quiroga, falta que los apruebes.')
    expect(screen.getAllByRole('button', { name: 'Cerrar' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: DIAGNOSTICO.dialogo.cerrarVentana })).toBeTruthy()
  })
})
