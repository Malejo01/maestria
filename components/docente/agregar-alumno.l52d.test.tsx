// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { AgregarAlumno } from './agregar-alumno'
import { cuerpoDeBloqueo, type ResumenDelPlan } from '@/lib/planes'
import { PLAN } from '@/lib/textos'

/** L52 (C624) · Con el plan vencido, «Sumar alumno» muestra el límite sin pasar por el formulario. Datos ficticios. */
Element.prototype.scrollIntoView = vi.fn()
vi.mock('@/components/docente/subir-programa', () => ({ SubirPrograma: () => null }))

const limite = (sinPlan: { materias: number[]; grupos: number[] } = { materias: [], grupos: [] }) => ({
  bloqueo: cuerpoDeBloqueo({ estado: 'vencido', nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2, tipo: 'particular' } as ResumenDelPlan, 'vencido'),
  sinPlan,
})
const abrir = (vencido: ReturnType<typeof limite> | null, onCambiar = vi.fn()) =>
  render(<AgregarAlumno abierto onCambiar={onCambiar} materias={[{ id: 9, nombre: 'Álgebra eqa' }]} alAgregar={vi.fn()} hayLa051 vencido={vencido} />)

afterEach(cleanup)

describe('AgregarAlumno con el plan vencido', () => {
  it('muestra el límite y no el formulario; «Volver» lo cierra', () => {
    const onCambiar = vi.fn()
    abrir(limite(), onCambiar)
    expect(screen.getByText(PLAN.vencimiento.tituloPlan)).toBeTruthy()
    expect(screen.queryByLabelText('Nombre y apellido')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: PLAN.limite.volver }))
    expect(onCambiar).toHaveBeenCalledWith(false)
  })
  it.each([
    ['con el plan al día', null],
    ['con una materia de un curso del instituto (no cuenta para el plan)', limite({ materias: [9], grupos: [] })],
  ])('%s, el formulario', (_caso, vencido) => {
    abrir(vencido)
    expect(screen.getByLabelText('Nombre y apellido')).toBeTruthy()
    expect(screen.queryByText(PLAN.vencimiento.tituloPlan)).toBeNull()
  })
})
