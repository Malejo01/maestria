// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { armarVistaDelPrograma } from '@/lib/progreso-compartido'
import { AlumnosDelPrograma } from './alumnos-del-programa'

afterEach(cleanup)
const numeros = { entraron: 5, hicieronElDiagnostico: 4, practicaronDosOMas: 2, rindieron: 1, aceptaron: 1, sobre: 'todos' as const }

describe('AlumnosDelPrograma (BR3)', () => {
  it('muestra los números de todos y el detalle sin nota numérica', () => {
    render(
      <AlumnosDelPrograma
        vista={{ numeros, alumnos: [{ nombre: 'Alumna Ficticia', fechaExamen: '2026-12-20', practicas: 3, ultimoUso: '2026-12-10T12:00:00Z', comoTeFue: null, progreso: [{ unidad: 'Límites', nivel: 'flojo', temas: [{ tema: 'Continuidad', nivel: 'flojo' }] }] }] }}
      />,
    )
    expect(screen.getByText('Entraron').nextSibling?.textContent).toBe('5')
    expect(screen.getByText(/1 de 5 aceptaron compartir/)).toBeTruthy()
    expect(screen.getByText('Alumna Ficticia')).toBeTruthy()
    expect(screen.getByText('Flojo')).toBeTruthy()
  })
  it('con pocos que no aceptaron, los números dicen que cuentan solo a los que aceptaron', () => {
    render(<AlumnosDelPrograma vista={{ numeros: { ...numeros, entraron: 3, aceptaron: 2, sobre: 'aceptaron' }, alumnos: [] }} />)
    expect(screen.getByText('Aceptaron compartir')).toBeTruthy()
    expect(screen.getByText('Hicieron el diagnóstico (de los que aceptaron)')).toBeTruthy()
    expect(screen.getByText(/cuentan solo a las 2 personas que aceptaron/)).toBeTruthy()
  })
  it('quien no aceptó no aparece en el HTML, ni con nombre ni por sus datos', () => {
    const alumnos = [
      { userId: 'a', nombre: 'Alumna Visible', fechaExamen: null, archivada: false, consentimiento: { compartir: true, compartidoEn: '2026-12-01T00:00:00Z', retiradoEn: null }, diagnosticos: 1, practicas: 0, resultados: [] },
      { userId: 'b', nombre: 'Alumna Reservada', fechaExamen: null, archivada: false, consentimiento: { compartir: false, compartidoEn: null, retiradoEn: null }, diagnosticos: 1, practicas: 0, resultados: [] },
    ]
    const { container } = render(<AlumnosDelPrograma vista={armarVistaDelPrograma([], alumnos, '2026-12-11')} />)
    expect(container.innerHTML).toContain('Alumna Visible')
    expect(container.innerHTML).not.toContain('Reservada')
  })
  it('sin nadie que comparta, lo dice y no hay detalle', () => {
    render(<AlumnosDelPrograma vista={{ numeros: { ...numeros, aceptaron: 0 }, alumnos: [] }} />)
    expect(screen.getByText('Todavía nadie aceptó compartir su progreso.')).toBeTruthy()
  })
})
