// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GuardarEnMiBanco } from './guardar-en-mi-banco'
import { olvidarBancoDisponible } from '@/lib/use-banco-disponible'
import { BANCO_GUARDADAS as T } from '@/lib/textos'

const pregunta = { type: 'true_false', question: '2 es par', correctAnswer: true, explanation: '' }
let disponible = true
let yaEstaba = false
let falla = false
const llamadas: { url: string; init?: RequestInit }[] = []

beforeEach(() => {
  olvidarBancoDisponible()
  llamadas.length = 0
  disponible = true
  yaEstaba = false
  falla = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init })
      if (!init) return new Response(JSON.stringify({ disponible }), { status: 200 })
      if (falla) return new Response(JSON.stringify({ error: 'x' }), { status: 500 })
      return new Response(JSON.stringify({ id: 1, yaEstaba }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('GuardarEnMiBanco (AP3)', () => {
  it('válvula: sin la 061 no aparece', async () => {
    disponible = false
    render(<GuardarEnMiBanco pregunta={pregunta} numero={1} />)
    await waitFor(() => expect(llamadas).toHaveLength(1))
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('con la 061 guarda la pregunta con su materia y queda marcada', async () => {
    render(<GuardarEnMiBanco pregunta={pregunta} numero={2} quizId={41} materiaId={13} />)
    const boton = await screen.findByRole('button', { name: T.guardarAria(2) })
    fireEvent.click(boton)
    await screen.findByText(T.guardada)
    const post = llamadas.find((l) => l.init?.method === 'POST')!
    expect(JSON.parse(String(post.init!.body))).toEqual({ pregunta, quizId: 41, materiaId: 13 })
    expect((boton as HTMLButtonElement).disabled).toBe(true)
  })

  it('si ya estaba lo dice, y si falla deja volver a probar', async () => {
    yaEstaba = true
    render(<GuardarEnMiBanco pregunta={pregunta} numero={1} />)
    fireEvent.click(await screen.findByRole('button', { name: T.guardarAria(1) }))
    await screen.findByText(T.yaEstaba)
    cleanup()
    falla = true
    render(<GuardarEnMiBanco pregunta={pregunta} numero={1} />)
    fireEvent.click(await screen.findByRole('button', { name: T.guardarAria(1) }))
    await screen.findByText(T.noSePudo)
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false)
  })

  it('resuelve la materia al tocar cuando la revisión todavía no la tiene', async () => {
    render(<GuardarEnMiBanco pregunta={pregunta} numero={1} resolverMateria={async () => 99} />)
    fireEvent.click(await screen.findByRole('button', { name: T.guardarAria(1) }))
    await screen.findByText(T.guardada)
    const post = llamadas.find((l) => l.init?.method === 'POST')!
    expect(JSON.parse(String(post.init!.body)).materiaId).toBe(99)
  })
})
