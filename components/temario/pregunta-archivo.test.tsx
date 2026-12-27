// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PreguntaArchivo, PlanConCambio } from './pregunta-archivo'
import { SeccionPlanOficial } from './seccion-plan-oficial'
import { WIZARD_TEMARIO } from '@/lib/textos'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'

afterEach(cleanup)

describe('PreguntaArchivo (AS8b · I4 e I6)', () => {
  it('con plan oficial: dos botones y «O escribir los temas a mano» como link chico', () => {
    const onEscribir = vi.fn()
    render(<PreguntaArchivo hayPlanOficial onSi={vi.fn()} onNo={vi.fn()} onEscribir={onEscribir} />)
    expect(screen.getByRole('button', { name: /^Sí, subirlo/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: WIZARD_TEMARIO.pregunta.no })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'O escribir los temas a mano' }))
    expect(onEscribir).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Agregar temas personalizados/)).toBeNull()
  })

  it('sin plan oficial para el nivel y el año: no se ofrece, quedan «Sí» y «No, escribir los temas a mano»', () => {
    const onNo = vi.fn()
    const onEscribir = vi.fn()
    render(<PreguntaArchivo hayPlanOficial={false} onSi={vi.fn()} onNo={onNo} onEscribir={onEscribir} />)
    expect(screen.queryByRole('button', { name: 'No, elegir del plan oficial' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'O escribir los temas a mano' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'No, escribir los temas a mano' }))
    expect(onEscribir).toHaveBeenCalledTimes(1)
    expect(onNo).not.toHaveBeenCalled()
  })
})

describe('Plan oficial (AS8b · I5)', () => {
  const props = {
    nivel: 'Secundario' as const,
    grado: '2do Año',
    abierta: true,
    onAlternar: vi.fn(),
    curriculumSubjects: ['Geografía'],
    browseMateria: 'Geografía',
    onElegirMateria: vi.fn(),
    topicSearch: '',
    onBuscar: vi.fn(),
    isLoadingAxes: false,
    hayEjes: true,
    filteredAxes: [{ eje: 'Dimensión Ambiental', temas: ['Clima', 'Suelo', 'Agua'] }, { eje: 'Uno solo', temas: ['Mapas'] }],
    openAxes: [] as string[],
    onAlternarEje: vi.fn(),
    addedTopicKeys: new Set<string>(),
    onAgregarEje: vi.fn(),
    onAgregarTema: vi.fn(),
  }

  it('los ejes arrancan plegados y muestran «(N temas)»', () => {
    render(<SeccionPlanOficial {...props} />)
    const eje = screen.getByRole('button', { name: /^Dimensión Ambiental/ })
    expect(eje.getAttribute('aria-expanded')).toBe('false')
    expect(eje.textContent).toContain('(3 temas)')
    expect(screen.getByRole('button', { name: /^Uno solo/ }).textContent).toContain('(1 tema)')
    expect(screen.queryByText('Clima')).toBeNull()
  })

  it('un eje abierto muestra sus temas; buscando se abren los que coinciden', () => {
    const { rerender } = render(<SeccionPlanOficial {...props} openAxes={['Dimensión Ambiental']} />)
    expect(screen.getByText('Clima')).toBeTruthy()
    rerender(<SeccionPlanOficial {...props} topicSearch="clima" />)
    expect(screen.getByText('Clima')).toBeTruthy()
  })

  it('una sola línea para cambiar de camino, arriba de la lista', () => {
    const onCambiar = vi.fn()
    render(
      <PlanConCambio visible texto="← Cambiar: subir un archivo" onCambiar={onCambiar}>
        <p>la lista</p>
      </PlanConCambio>,
    )
    const salida = screen.getByRole('button', { name: '← Cambiar: subir un archivo' })
    const lista = screen.getByText('la lista')
    expect(salida.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(salida)
    expect(onCambiar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Volver a la pregunta' })).toBeNull()
  })
})

describe('EQB30.2 · el asistente nombra la provincia', () => {
  it('el detalle, la pregunta y los dos caminos al plan dicen de qué provincia es', () => {
    const { pregunta, detalle } = WIZARD_TEMARIO
    for (const texto of [detalle, pregunta.detalle, pregunta.no, pregunta.cambiarAPlan]) expect(texto).toContain(`plan oficial de ${DEFAULT_JURISDICTION}`)
  })
})
