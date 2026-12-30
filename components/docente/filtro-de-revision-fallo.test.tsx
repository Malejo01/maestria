// @vitest-environment jsdom
/** EQJ4 · Si no se pudo leer, el encabezado no dice que no hay nada ni que la tarea no es de la docente. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FiltroDeRevision } from '@/components/docente/filtro-de-revision'
import { REVISION_DEL_ALUMNO as T } from '@/lib/textos'

afterEach(cleanup)

describe('EQJ4 · FiltroDeRevision con la lectura caída', () => {
  it('sin saber quién es: solo el error, con «Reintentar»', () => {
    render(<FiltroDeRevision alumno={null} tarea={null} hayAlgo={false} falloDeLectura />)
    expect(screen.queryByText(T.sinResultado)).toBeNull()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
  it('con el alumno: su título y el error, sin «No hay respuestas para mirar»', () => {
    render(<FiltroDeRevision alumno="Ana" tarea="Fracciones" hayAlgo={false} falloDeLectura />)
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
    expect(screen.queryByText(T.vacio('Ana'))).toBeNull()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  })
  it('sin falla, como antes', () => {
    render(<FiltroDeRevision alumno="Ana" tarea="Fracciones" hayAlgo={false} />)
    expect(screen.getByText(T.vacio('Ana'))).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })
})
