// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ShareQuizDialog } from './share-quiz-dialog'
import { olvidarLecturas } from '@/lib/pedir-json'
import { cuerpoDeBloqueo } from '@/lib/planes'
import type { TeacherQuiz } from '@/lib/types'

/** L49-d (C595, C596, C597) · «Mandar la tarea»: fechas al revés, intentos y el 402. */
const quiz = { id: 9, teacherProgramId: 3, title: 'T', subjectName: 'M', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz
const GRUPO = { id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 3, member_count: 0 }
const RESUMEN = { estado: 'vencido', tipo: 'particular', nivel: 1, alumnos: 2, cupo: 2, cupoGratis: 2, cuestionarios: null, topeCuestionarios: 10, modalidad: 'particular' } as never
const VENCIDO = cuerpoDeBloqueo(RESUMEN, 'vencido', {})
const SOLO_PARTICULAR = cuerpoDeBloqueo(RESUMEN, 'solo_particular', {})
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

let posts: unknown[] = []
function servidor({ grupos = [GRUPO], alAbrir = {}, alMandar }: { grupos?: (typeof GRUPO)[]; alAbrir?: object; alMandar?: () => Response } = {}) {
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(url)
        return alMandar ? alMandar() : json({ ok: true })
      }
      if (url === '/api/teacher/classrooms') return json({ classrooms: grupos })
      if (url.startsWith('/api/teacher/onboarding/grupo')) return json({ cursoDelInstituto: false, ...alAbrir })
      if (url.includes('/destinatarios')) return json({ disponible: false, permitido: false, alumnos: [] })
      return json({ alumnos: [] })
    }),
  )
}
const abrir = async (onOpenChange = vi.fn()) => {
  render(<ShareQuizDialog open onOpenChange={onOpenChange} onExportMoodle={() => {}} quiz={quiz} />)
  return onOpenChange
}
const mandar = async () => {
  const boton = (await screen.findByRole('button', { name: 'Mandar la tarea' })) as HTMLButtonElement
  await waitFor(() => expect(boton.disabled).toBe(false))
  fireEvent.click(boton)
  return boton
}
const opciones = () => fireEvent.click(screen.getByRole('button', { name: /fechas/i }))
const escribir = (etiqueta: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } })

afterEach(async () => {
  cleanup()
  olvidarLecturas()
  await new Promise<void>((r) => setTimeout(r, 0))
  vi.unstubAllGlobals()
})

describe('C595 · «Desde» tiene que ser antes que «Hasta»', () => {
  it.each([
    ['al revés', '2030-05-10T10:00', '2030-05-09T10:00'],
    ['iguales', '2030-05-10T10:00', '2030-05-10T10:00'],
  ])('%s: no manda, lo dice debajo de «Desde» y el foco va ahí', async (_n, desde, hasta) => {
    servidor()
    await abrir()
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    opciones()
    escribir(/^Hasta/, hasta)
    escribir(/^Desde/, desde)
    await mandar()
    const campo = screen.getByLabelText(/^Desde/)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    const error = screen.getByText('“Desde” tiene que ser antes que “Hasta”.')
    expect(campo.getAttribute('aria-describedby')).toContain(error.id)
    expect(posts).toEqual([])
    escribir(/^Desde/, '2030-05-01T10:00')
    expect(screen.queryByText('“Desde” tiene que ser antes que “Hasta”.')).toBeNull()
  })
  it('si lo dice el servidor, va al mismo lugar', async () => {
    servidor({ alMandar: () => json({ error: 'La fecha límite…', codigo: 'cierre_antes_de_apertura' }, 400) })
    const { CODIGO_CIERRE_ANTES_DE_APERTURA } = await import('@/lib/classrooms')
    servidor({ alMandar: () => json({ error: 'La fecha límite…', codigo: CODIGO_CIERRE_ANTES_DE_APERTURA }, 400) })
    await abrir()
    await mandar()
    expect(await screen.findByText('“Desde” tiene que ser antes que “Hasta”.')).toBeTruthy()
    expect(screen.queryByText('La fecha límite…')).toBeNull()
  })
})

describe('C596 · intentos', () => {
  it.each(['1.5', '1001', '0'])('«%s» dice el rango', async (valor) => {
    servidor()
    await abrir()
    await screen.findByRole('button', { name: 'Mandar la tarea' })
    opciones()
    escribir('Cuántas veces la pueden hacer', valor)
    await mandar()
    expect(await screen.findByText('Escribí un número entero, de 1 a 1000.')).toBeTruthy()
    expect(posts).toEqual([])
  })
})

describe('C597 · el 402 en «Mandar»', () => {
  const promesa = /Después te damos el link/
  it('al abrir: muestra la pantalla de límite, sin «Mandar» ni la promesa, y «Volver» cierra', async () => {
    servidor({ alAbrir: { bloqueo: VENCIDO.error, limite: VENCIDO } })
    const onOpenChange = await abrir()
    expect(await screen.findByRole('button', { name: 'Volver' })).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Tu plan venció' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mandar la tarea' })).toBeNull()
    expect(screen.queryByText(promesa)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
  it('al mandar: la pantalla de límite; «Volver» deja el formulario con «Mandar» apagado y sin la promesa', async () => {
    servidor({ alMandar: () => json(VENCIDO, 402) })
    const onOpenChange = await abrir()
    await mandar()
    fireEvent.click(await screen.findByRole('button', { name: 'Volver' }))
    expect(onOpenChange).not.toHaveBeenCalled()
    const boton = screen.getByRole('button', { name: 'Mandar la tarea' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(screen.queryByText(promesa)).toBeNull()
    expect(screen.getByText(VENCIDO.error)).toBeTruthy()
  })
  it('al crear el grupo que faltaba: la misma pantalla', async () => {
    servidor({ grupos: [], alMandar: () => json(VENCIDO, 402) })
    await abrir()
    await mandar()
    expect(await screen.findByRole('dialog', { name: 'Tu plan venció' })).toBeTruthy()
    expect(posts).toEqual(['/api/teacher/onboarding/grupo'])
  })
  it('un 402 de «solo Particular» sin alumnos elegidos igual se muestra', async () => {
    servidor({ alMandar: () => json(SOLO_PARTICULAR, 402) })
    await abrir()
    await mandar()
    expect(await screen.findByRole('dialog', { name: 'No viene con el plan Aula' })).toBeTruthy()
  })
})
