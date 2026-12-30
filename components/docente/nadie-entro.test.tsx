// @vitest-environment jsdom
/** L62 (ux71-2) · El bloque de «Hoy» para volver a copiar el link cuando no entró nadie. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EstaSemana } from './esta-semana'
import { NadieEntro } from './nadie-entro'

vi.mock('@/components/docente/grupo-del-curso', () => ({ useEsGrupoDelCurso: () => false, MandarElLinkDelCurso: () => null }))

afterEach(cleanup)

describe('Todavía no entró nadie', () => {
  it('lo dice, copia /aula/CODIGO y confirma', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<NadieEntro codigo="ABC234" modalidad="particular" />)
    expect(screen.getByText('Todavía no entró nadie. Pasale el link a tu alumno.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Copiar el link' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Link copiado' })).toBeTruthy())
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/aula/ABC234`)
  })
  it('a quien trabaja con cursos le habla en plural', () => {
    render(<NadieEntro codigo="ABC234" modalidad="curso" />)
    expect(screen.getByText('Todavía no entró nadie. Pasales el link a tus alumnos.')).toBeTruthy()
  })
})

describe('«Esta semana» cuando ya hay una tarea y no entró nadie', () => {
  const datos = { resumen: { filas: [], total: 0, practicaron: 0, conActividad: 0, frase: '', nadie: true }, ultimaTarea: null, programaPendiente: null, examenes: [], cursos: [] }
  const montar = (linkSinEntradas?: string) => render(<EstaSemana lectura={{ datos: { ...datos, linkSinEntradas }, fallo: false, leer: async () => {} }} sinAgregar modalidad="particular" />)

  it('no pide sumar al primer alumno: dice que se llena cuando entre', () => {
    montar('ABC234')
    expect(screen.getByText('Acá vas a ver cómo le va cuando entre con el link.')).toBeTruthy()
  })
  it('sin tarea mandada, el texto de siempre', () => {
    montar()
    expect(screen.getByText(/cuando sumás a tu primer alumno/)).toBeTruthy()
  })
})
