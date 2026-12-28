// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { PreguntasErradas } from './preguntas-erradas'
import { FiltroDeRevision } from './filtro-de-revision'

afterEach(cleanup)

describe('CE7a · PreguntasErradas', () => {
  it('lista cada pregunta con lo que marcó y la correcta, y la cuenta', () => {
    render(
      <PreguntasErradas
        preguntas={[
          { id: 1, consigna: '¿Capital de Francia?', marco: 'A) Roma', correcta: 'B) París', tema: 'Capitales' },
          { id: 2, consigna: '2 + 2', marco: '', correcta: '4', tema: null },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Lo que erró en esta tarea' })).toBeTruthy()
    expect(screen.getByText('2 preguntas erradas')).toBeTruthy()
    const una = document.querySelector('[data-pregunta-errada="1"]')!
    expect(una.querySelector('[data-marco]')?.textContent).toBe('A) Roma')
    expect(una.querySelector('[data-correcta]')?.textContent).toBe('B) París')
    expect(document.querySelector('[data-pregunta-errada="2"] [data-marco]')?.textContent).toBe('No respondió')
  })

  it('sin preguntas no dibuja nada', () => {
    const { container } = render(<PreguntasErradas preguntas={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('EQE4.5 · si la docente corrigió la clave después, lo dice en esa pregunta y no en las otras', () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null, claveCorregida: true }, { id: 2, consigna: 'r', marco: 'x', correcta: 'y', tema: null }]} />)
    expect(document.querySelector('[data-pregunta-errada="1"] [data-clave-corregida]')?.textContent).toContain('Corregiste la respuesta correcta')
    expect(document.querySelectorAll('[data-clave-corregida]')).toHaveLength(1)
  })

  it('con una sola, singular', () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null }]} />)
    expect(screen.getByText('1 pregunta errada')).toBeTruthy()
  })

  it('CH3 · sin dato dice que no quedó guardado, no «No respondió»', () => {
    render(<PreguntasErradas preguntas={[{ id: 3, consigna: 'q', marco: '', correcta: '', tema: null, sinDato: true }]} />)
    const m = document.querySelector('[data-pregunta-errada="3"] [data-marco]')!
    expect(m.textContent).toBe('No quedó guardado lo que marcó')
    expect(screen.queryByText('No respondió')).toBeNull()
    expect(document.querySelector('[data-pregunta-errada="3"] [data-correcta]')?.textContent).toBe('No disponible')
  })

  it('CH8b · sin dato: tono propio (borde punteado, texto suave, ícono oculto) y la línea que dice de quién es la falta', () => {
    render(<PreguntasErradas preguntas={[{ id: 3, consigna: 'q', marco: '', correcta: '', tema: null, sinDato: true }, { id: 4, consigna: 'r', marco: '', correcta: '', tema: null }]} />)
    const caja = document.querySelector('[data-pregunta-errada="3"] [data-sin-dato]')!
    expect(caja.className).toContain('border-dashed')
    expect(caja.querySelector('[data-marco]')?.className).toContain('text-texto-suave')
    expect(caja.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByText('Este intento se guardó sin esa respuesta. No es algo que hizo el alumno.')).toBeTruthy()
    // Un «No respondió» común no lleva ese tono ni esa línea.
    expect(document.querySelector('[data-pregunta-errada="4"] [data-sin-dato]')).toBeNull()
    expect(document.querySelectorAll('[data-sin-dato-nota]').length).toBe(1)
  })

  it('CH8b · la sección tiene un id estable al que baja el enlace del filtro', () => {
    render(
      <>
        <FiltroDeRevision alumno="Carla" tarea="T" hayAlgo erradas={3} />
        <PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null }]} />
      </>,
    )
    const enlace = screen.getByRole('link', { name: 'Ir a lo que erró (3)' })
    expect(enlace.getAttribute('href')).toBe('#lo-que-erro')
    expect(document.getElementById('lo-que-erro')?.hasAttribute('data-preguntas-erradas')).toBe(true)
    expect(document.getElementById('lo-que-erro')?.className).toContain('scroll-mt')
  })

  it('CH8b · sin erradas, el filtro no ofrece el enlace', () => {
    render(<FiltroDeRevision alumno="Carla" tarea="T" hayAlgo={false} erradas={0} />)
    expect(screen.queryByRole('link', { name: /Ir a lo que erró/ })).toBeNull()
  })
})

describe('CO3 · Armarle un repaso con estas', () => {
  const con = (id: number, clave?: string, tema: string | null = 'Capitales') => ({ id, consigna: `q${id}`, marco: 'x', correcta: 'y', tema, ...(clave ? { clave } : {}) })
  const repaso = { materiaId: 7, alumnoId: 'u-1', alumno: 'Carla' }

  it('L17-c · la misma pregunta en 3 intentos: 1 tarjeta, «La erró 3 veces», la última respuesta, y el botón cuenta lo mismo', () => {
    render(<PreguntasErradas preguntas={[{ ...con(5, '9:0', 'Importadas'), marco: 'A) 1' }, { ...con(8, '9:0', 'Importadas'), marco: 'C) 3' }, { ...con(2, '9:0', 'Importadas'), marco: 'D) 4' }].map((p) => ({ ...p, consigna: 'q' }))} repaso={repaso} />)
    expect(document.querySelectorAll('[data-pregunta-errada]')).toHaveLength(1)
    expect(screen.getByText('1 pregunta errada')).toBeTruthy()
    expect(screen.getByText('La erró 3 veces')).toBeTruthy()
    expect(screen.getByText('La última vez que la erró marcó')).toBeTruthy()
    expect(document.querySelector('[data-marco]')?.textContent).toBe('C) 3')
    const enlace = screen.getByRole('link', { name: 'Armarle un repaso con esta (1)' })
    expect(enlace.getAttribute('href')).not.toContain('Importadas')
    expect(document.querySelector('[data-repaso-distintas]')).toBeNull()
  })

  it('L17-c · el botón va arriba de la lista; errada una vez no cuenta veces', () => {
    render(<PreguntasErradas preguntas={[con(1, '9:0')]} repaso={repaso} />)
    const enlace = document.querySelector('[data-armar-repaso-alumno]')!
    expect(enlace.compareDocumentPosition(screen.getByRole('list')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(/La erró/)).toBeNull()
    expect(screen.getByText('Lo que marcó')).toBeTruthy()
  })

  it('L17-c · si el botón cuenta menos que las tarjetas, dice por qué', () => {
    render(<PreguntasErradas preguntas={[con(1, '9:0'), con(2)]} repaso={repaso} />)
    expect(document.querySelector('[data-repaso-distintas]')?.textContent).toBe('Se abre con 1 de las 2: las que ya no están en la tarea no entran.')
  })

  it('sin claves no hay botón', () => {
    render(<PreguntasErradas preguntas={[con(1)]} repaso={repaso} />)
    expect(document.querySelector('[data-armar-repaso-alumno]')).toBeNull()
  })

  it('sin repaso (no es de la docente) no hay botón aunque haya claves', () => {
    render(<PreguntasErradas preguntas={[con(1, '9:0')]} />)
    expect(document.querySelector('[data-armar-repaso-alumno]')).toBeNull()
  })

  it('con claves: texto con N distintas, ayuda unida, 44 px y href con origen, claves y alumno', () => {
    render(<PreguntasErradas preguntas={[con(1, '9:0'), con(2, '9:2'), con(3, '9:2'), con(4)]} repaso={repaso} />)
    const enlace = screen.getByRole('link', { name: 'Armarle un repaso con estas (2)' })
    const q = new URL(enlace.getAttribute('href')!, 'http://x').searchParams
    expect(q.get('origen')).toBe('repaso')
    expect(q.get('materia')).toBe('7')
    expect(q.getAll('preguntas')).toEqual(['9:0', '9:2'])
    expect(q.get('alumno')).toBe('u-1')
    const ayuda = document.getElementById(enlace.getAttribute('aria-describedby')!)!
    expect(ayuda.textContent).toBe('Se abre Armar con estas preguntas y con Carla elegido. Podés sumar o sacar antes de mandar.')
    expect(enlace.className).toMatch(/min-h-11|h-11|min-h-\[44px\]/)
  })
})

describe('L14-c · lo que erró se lee con las fórmulas dibujadas', () => {
  it('la consigna, lo que marcó y la correcta no muestran ningún `$`', async () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: '¿Cuánto es $\\frac{10}{4}$?', marco: '$\\frac{2}{5}$', correcta: '$\\frac{5}{2}$ (2,5)', tema: null }]} />)
    const tarjeta = document.querySelector('[data-pregunta-errada="1"]')!
    await waitFor(() => expect(tarjeta.querySelectorAll('.katex').length).toBe(3), { timeout: 4000 })
    expect(tarjeta.textContent).not.toContain('$')
    expect(tarjeta.querySelector('[data-correcta]')?.textContent).toContain('(2,5)')
  })
})

describe('C391 · el número de veces viene de la consulta', () => {
  it('1 fila con veces 60 dice «La erró 60 veces»', () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null, veces: 60 }]} />)
    expect(screen.getByText('La erró 60 veces')).toBeTruthy()
    expect(screen.getByText('1 pregunta errada')).toBeTruthy()
  })
})
