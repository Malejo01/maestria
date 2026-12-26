// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { IntentoDelHistorial } from './intento-del-historial'
import type { QuizAttempt } from '@/lib/types'

afterEach(cleanup)

const Icono = () => <svg />
const base: QuizAttempt = { id: '1', subject: 'Didáctica', mode: 'practico', topics: [], total_questions: 10, correct_answers: 7, score: 7, completed_at: '2026-12-01' }
const dibujar = (intento: QuizAttempt) =>
  render(
    <ul>
      <IntentoDelHistorial intento={intento} Icono={Icono} fecha="1/12" abierto={false} alAlternar={() => {}}>
        <div />
      </IntentoDelHistorial>
    </ul>,
  )

describe('BJ7 · el historial y la nota de «Me preparo solo»', () => {
  it('un intento común muestra su nota y si aprobó', () => {
    const { container } = dibujar(base)
    expect(container.textContent).toMatch(/7/)
    expect(container.textContent).toMatch(/Aprobado/i)
  })

  it('BX5 · una tarea con 5 dice «Para repasar» y «Se aprueba con 6», sin «Desaprobado»', () => {
    const { container } = dibujar({ ...base, score: 5, correct_answers: 5 })
    expect(container.textContent).toContain('Para repasar')
    expect(container.textContent).toContain('Se aprueba con 6')
    expect(container.textContent).not.toMatch(/Desaprobado/i)
  })

  it.each(['practico', 'teorico', 'mixto', 'simulacro', 'revancha', 'probar'])('BX5 · una práctica libre en modo %s con 5 no dice «Para repasar» ni «Se aprueba con 6»', (mode) => {
    const { container } = dibujar({ ...base, mode, score: 5, correct_answers: 5, assignment_id: null })
    expect(container.textContent).not.toMatch(/Para repasar|Se aprueba con|Aprobado|Desaprobado|\/10/i)
    expect(container.textContent).toContain('5 de 10 bien')
  })

  it.each(['practico', 'teorico', 'mixto'])('BX5 · una tarea de grupo en modo %s con 5 sí dice «Para repasar»', (mode) => {
    const { container } = dibujar({ ...base, mode, score: 5, correct_answers: 5, assignment_id: 12 })
    expect(container.textContent).toContain('Para repasar')
    expect(container.textContent).toContain('Se aprueba con 6')
  })

  it('un intento de una materia autodidacta no muestra nota ni aprobado; sí cuántas salieron bien', () => {
    const { container } = dibujar({ ...base, score: undefined, autodidacta: true })
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|\/10/i)
    expect(container.textContent).toContain('7 de 10 bien')
    expect(screen.getByText('Didáctica')).toBeTruthy()
  })
})

describe('EQB34.2c · sin nada calificado en una práctica', () => {
  it('la fila dice «Quedó sin calificar», como el detalle, y no promete una revisión', () => {
    const { container } = dibujar({ ...base, score: undefined, autodidacta: true, correct_answers: 0, incorrect_answers: 0 })
    expect(container.textContent).toContain('Quedó sin calificar')
    expect(container.textContent).not.toContain('revisión')
  })
})

describe('EQB36.1 · una tarea sin nada calificado', () => {
  const pendiente = { ...base, assignment_id: 12, total_questions: 3, correct_answers: 0, incorrect_answers: 0, score: 0 }

  it('no muestra nota, «0/3» ni aprobado: dice que espera a la docente', () => {
    const { container } = dibujar(pendiente)
    expect(container.textContent).toContain('Espera que tu docente la corrija')
    expect(container.textContent).not.toMatch(/0\/3|de 10|Aprobado|Desaprobado|Para repasar|Se aprueba con/)
  })

  it('con algo calificado sigue la nota', () => {
    const { container } = dibujar({ ...pendiente, incorrect_answers: 1 })
    expect(container.textContent).toContain('0/1 calificada')
    expect(container.textContent).not.toContain('Espera que tu docente')
  })
})

describe('EQB39.2 · una tarea corregida a medias', () => {
  const parcial = { ...base, assignment_id: 12, total_questions: 5, correct_answers: 3, incorrect_answers: 0, score: 10 }

  it('la nota es por ahora y no dice si aprobó', () => {
    const { container } = dibujar(parcial)
    expect(container.textContent).toContain('Nota por ahora')
    expect(container.textContent).toContain('faltan 2 que corrige tu docente')
    expect(container.textContent).toContain('3/3 calificadas')
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|Para repasar|Se aprueba con/)
  })

  it('completa, como siempre', () => {
    const { container } = dibujar({ ...parcial, incorrect_answers: 2 })
    expect(container.textContent).toContain('Aprobado')
    expect(container.textContent).not.toContain('por ahora')
  })
})

describe('EQC1.9 · qué tarea es cada tarjeta', () => {
  const tarea = { ...base, assignment_id: 12, title: 'Tarea 2 · Fracciones' }

  it('una tarea se llama como la tarea y la materia va en la línea chica', () => {
    dibujar(tarea)
    expect(screen.getByText('Tarea 2 · Fracciones')).toBeTruthy()
    expect(screen.getByText('Didáctica').className).toContain('nota')
    // El nombre accesible del botón es su texto visible (sin aria-label), con la tarea y la materia.
    const boton = screen.getByRole('button', { name: /Tarea 2 · Fracciones.*Didáctica/ })
    expect(boton.getAttribute('aria-label')).toBeNull()
  })

  it('una práctica se llama «Práctica»', () => {
    dibujar({ ...base, assignment_id: null, title: null })
    expect(screen.getByText('Práctica')).toBeTruthy()
    expect(screen.getByText('Didáctica')).toBeTruthy()
  })

  it('una materia de «Me preparo solo» también es «Práctica», con su materia', () => {
    const { container } = dibujar({ ...base, score: undefined, assignment_id: null, title: null, autodidacta: true })
    expect(screen.getByText('Práctica')).toBeTruthy()
    expect(screen.getByText('Didáctica')).toBeTruthy()
    expect(container.textContent).toContain('7 de 10 bien')
  })

  it('un intento de una tarea borrada no dice «Práctica» ni queda sin título', () => {
    const { container } = dibujar({ ...base, assignment_id: null, title: null, tarea_quitada: true })
    expect(screen.getByText('Tarea que ya no está')).toBeTruthy()
    expect(screen.getByText('Didáctica')).toBeTruthy()
    expect(container.textContent).not.toContain('Práctica')
  })

  it.each([null, '', '   '])('una tarea con nota y título %o dice «Tarea»', (title) => {
    const { container } = dibujar({ ...base, assignment_id: 12, title })
    expect(screen.getByText('Tarea')).toBeTruthy()
    expect(screen.getByText('Didáctica')).toBeTruthy()
    expect(container.textContent).not.toContain('Práctica')
  })

  it('sin el dato del título (repaso de un intento suelto) se llama como la materia, una sola vez', () => {
    const { container } = dibujar({ ...base, assignment_id: 12 })
    expect(screen.getAllByText('Didáctica')).toHaveLength(1)
    expect(container.textContent).not.toContain('Práctica')
  })

  it.each(['Didáctica · tarea del 10/12', 'Repaso de DIDACTICA'])('si el título «%s» ya nombra la materia, no se repite', (title) => {
    const { container } = dibujar({ ...tarea, title })
    expect(screen.getByText(title)).toBeTruthy()
    expect(screen.queryByText('Didáctica')).toBeNull()
    expect(container.textContent!.match(/did[aá]ctica/gi)).toHaveLength(1)
  })

  it('una materia contenida en otra palabra no cuenta como nombrada', () => {
    dibujar({ ...tarea, subject: 'Arte', title: 'Reparto de tareas' })
    expect(screen.getByText('Arte')).toBeTruthy()
  })

  it('un diagnóstico lleva su título, y «Diagnóstico» y la materia se leen una sola vez', () => {
    const { container } = dibujar({ ...base, score: undefined, correct_answers: undefined, assignment_id: 3, diagnostico: true, title: 'Diagnóstico integral · Didáctica' })
    expect(screen.getByText('Diagnóstico integral · Didáctica')).toBeTruthy()
    expect(container.textContent).toContain('Hecho el 1/12')
    expect(container.textContent!.match(/Diagnóstico/g)).toHaveLength(1)
    expect(container.textContent!.match(/Didáctica/g)).toHaveLength(1)
    expect(container.textContent).toContain('No lleva nota')
  })

  it('un diagnóstico cuyo título no lo dice conserva «Diagnóstico hecho el…» y muestra la materia', () => {
    const { container } = dibujar({ ...base, score: undefined, assignment_id: 3, diagnostico: true, title: 'Para empezar el año' })
    expect(screen.getByText('Para empezar el año')).toBeTruthy()
    expect(screen.getByText('Didáctica')).toBeTruthy()
    expect(container.textContent).toContain('Diagnóstico hecho el 1/12')
  })

  it('un título largo parte en renglones', () => {
    const title = 'Trabajo de repaso integrador sobre fracciones, decimales y porcentajes para el examen'
    dibujar({ ...tarea, title })
    const clases = screen.getByText(title).className
    expect(clases).toContain('break-words')
    expect(clases).not.toMatch(/truncate|whitespace-nowrap/)
  })
})

describe('EQC1.9 · una tarea borrada no muestra nota', () => {
  // Al borrar la tarea se pierde el vínculo con el cuestionario, y con él si era un diagnóstico, que no lleva nota para el
  // alumno (AK). El intento no guarda el tipo: ante la duda, la tarjeta cuenta aciertos y no muestra nota ni estado.
  it.each([7, 5])('con %i de 10 dice cuántas salieron bien, sin nota, «Aprobado» ni «Para repasar»', (bien) => {
    const { container } = dibujar({ ...base, score: bien, correct_answers: bien, assignment_id: null, title: null, tarea_quitada: true })
    expect(screen.getByText('Tarea que ya no está')).toBeTruthy()
    expect(container.textContent).toContain(`${bien} de 10 bien`)
    expect(container.textContent).not.toMatch(/Aprobado|Desaprobado|Para repasar|Se aprueba con|\/10/i)
  })
})

describe('EQC7.2 · la práctica dice de qué tema fue', () => {
  const practica = { ...base, assignment_id: null, title: null }
  it.each([
    [['Suma de fracciones'], 'Práctica: Suma de fracciones'],
    [['Fracciones', 'Decimales', 'Fracciones', ' '], 'Práctica: Fracciones y 1 más'],
    [[], 'Práctica'],
  ])('con los temas %o', (topics, titulo) => {
    dibujar({ ...practica, topics })
    expect(screen.getByText(titulo)).toBeTruthy()
  })
  it('una tarea, o una que ya no está, no cambian', () => {
    dibujar({ ...base, assignment_id: 3, title: 'Parcial', topics: ['Suma'] })
    expect(screen.getByText('Parcial')).toBeTruthy()
    cleanup()
    dibujar({ ...base, assignment_id: null, title: null, tarea_quitada: true, topics: ['Suma'] })
    expect(screen.getByText('Tarea que ya no está')).toBeTruthy()
  })
})
