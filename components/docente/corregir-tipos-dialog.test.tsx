// @vitest-environment jsdom
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CorregirTiposDialog } from './corregir-tipos-dialog'
import { guardarPreguntas } from '@/lib/guardar-preguntas'
import type { Question, TeacherQuiz } from '@/lib/types'

/**
 * N2. El diálogo de antes → después: todas tildadas, se puede destildar una,
 * y nada se guarda antes de Aplicar. Y el guardado de Mis tareas: con intentos,
 * copia.
 */
vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))

const siNo: Question = {
  id: 'q1', type: 'true_false', topic: 'div', topicName: 'Divisibilidad',
  question: 'Aplicando el criterio, ¿es el número 1.242 divisible por 9?', correctAnswer: true, explanation: '',
}
const abierta: Question = {
  id: 'q2', type: 'true_false', topic: 'ine', topicName: 'Inecuaciones',
  question: 'Al multiplicar por un negativo, ¿qué sucede con el sentido de la desigualdad?', correctAnswer: true, explanation: '',
}
const siNoCorregida: Question = { ...siNo, question: 'El número 1.242 es divisible por 9.', origin: 'ai_regenerada' }
const abiertaCorregida: Question = {
  id: 'q2', type: 'multiple_choice', topic: 'ine', topicName: 'Inecuaciones',
  question: '¿Qué pasa con el sentido de la desigualdad?', options: ['Se invierte', 'Se mantiene', 'Desaparece', 'Depende'], correctAnswer: 0, explanation: '',
}

const pedidos: { url: string; init?: RequestInit }[] = []
let respuestas: Record<string, { status: number; cuerpo: unknown }[]> = {}

beforeEach(() => {
  pedidos.length = 0
  respuestas = {
    corregir: [{
      status: 200,
      cuerpo: { propuestas: [
        { indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: siNoCorregida, via: 'ia' },
        { indice: 1, problema: 'vf-pregunta-abierta', antes: abierta, despues: abiertaCorregida, via: 'ia' },
      ] },
    }],
  }
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    pedidos.push({ url, init })
    const clave = url.endsWith('/corregir-tipos') ? 'corregir' : 'patch'
    const r = respuestas[clave]?.shift() ?? { status: 500, cuerpo: {} }
    return new Response(JSON.stringify(r.cuerpo), { status: r.status, headers: { 'Content-Type': 'application/json' } })
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CorregirTiposDialog', () => {
  it('LS29: bajo StrictMode pide la corrección una sola vez (cada pedido puede gastar una llamada de IA)', async () => {
    render(
      <StrictMode>
        <CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />
      </StrictMode>,
    )
    await screen.findByText(/Aplicar/i)
    expect(pedidos.filter((p) => p.url.endsWith('/corregir-tipos'))).toHaveLength(1)
  })

  it('muestra antes → después con todas tildadas y aplica sólo las elegidas', async () => {
    const alAplicar = vi.fn()
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto onOpenChange={() => {}} alAplicar={alAplicar} />)
    expect(await screen.findByText('El número 1.242 es divisible por 9.')).toBeTruthy()
    expect(screen.getByText('Se invierte')).toBeTruthy()
    const casillas = screen.getAllByRole('checkbox')
    expect(casillas.every((c) => c.getAttribute('aria-checked') === 'true')).toBe(true)

    // Nada se guardó todavía: el único pedido fue el de las propuestas.
    expect(pedidos.map((p) => p.url)).toEqual(['/api/teacher/quizzes/41/corregir-tipos'])

    await userEvent.click(casillas[1])
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar 1 cambio' }))
    expect(alAplicar).toHaveBeenCalledWith([siNoCorregida, abierta], 1)
  })

  it('EQB11.1: el pie queda fuera del área con scroll y la cabecera también', async () => {
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    const aplicar = await screen.findByRole('button', { name: 'Aplicar 2 cambios' })
    const lista = screen.getByTestId('corregir-lista')
    expect(lista.className).toContain('overflow-y-auto')
    expect(lista.contains(aplicar)).toBe(false)
    expect(lista.contains(screen.getByText('Corregir las preguntas marcadas'))).toBe(false)
    const pie = aplicar.parentElement as HTMLElement
    expect(pie.className).toContain('border-t')
    expect(pie.className).toContain('bg-superficie-base')
    expect((pie.parentElement as HTMLElement).className).toContain('max-h-[90dvh]')
  })

  it('EQB11.1: cada propuesta lleva su píldora, neutra y con Sparkles la de IA', async () => {
    respuestas.corregir = [{ status: 200, cuerpo: { propuestas: [
      { indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: siNoCorregida, via: 'regla' },
      { indice: 1, problema: 'vf-pregunta-abierta', antes: abierta, despues: abiertaCorregida, via: 'ia' },
    ] } }]
    const { container } = render(<CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    await screen.findByText('Cambio simple')
    const ia = screen.getByText('Reescrita con IA · revisala')
    expect(ia.querySelector('svg')).not.toBeNull()
    expect(ia.className).not.toContain('flojo')
    expect(document.body.querySelector('[data-via="regla"]')?.className).not.toContain('flojo')
    expect(container).toBeTruthy()
  })

  it('EQB11.1: cada casilla tiene un nombre accesible con el número y la consigna', async () => {
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    const casilla = await screen.findByRole('checkbox', { name: /^Aplicar el cambio de la pregunta 2: Al multiplicar/ })
    expect(casilla.className).toContain('after:-inset-3')
  })

  it('EQB11.1: si falla, dice «Cerrar» (no «Cancelar») y no muestra el texto crudo del servidor', async () => {
    respuestas.corregir = [{ status: 503, cuerpo: { error: 'IA no disponible: ECONNRESET 10.0.0.1' } }]
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    await screen.findByText(/No pudimos cargar las correcciones/)
    expect(screen.queryByText(/ECONNRESET/)).toBeNull()
    expect(screen.getByText(/Tus datos están a salvo/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Cerrar' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
  })

  it('EQB11b: con la carga fallida la X y el botón del pie tienen nombres distintos', async () => {
    respuestas.corregir = [{ status: 503, cuerpo: {} }]
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    await screen.findByText(/No pudimos cargar las correcciones/)
    expect(screen.getAllByRole('button', { name: 'Cerrar' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Cerrar ventana' })).toBeTruthy()
  })

  it('EQB11b: mientras aplica, dice «Aplicando…» si no guarda y «Guardando…» si guarda', async () => {
    for (const [guarda, texto] of [[false, 'Aplicando…'], [true, 'Guardando…']] as const) {
      respuestas.corregir = [{ status: 200, cuerpo: { propuestas: [{ indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: siNoCorregida, via: 'regla' }] } }]
      const user = userEvent.setup({ delay: null })
      render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto guarda={guarda} onOpenChange={() => {}} alAplicar={() => new Promise<void>(() => {})} />)
      await user.click(await screen.findByRole('button', { name: /^Aplicar 1 cambio/ }))
      expect(await screen.findByRole('button', { name: texto })).toBeTruthy()
      cleanup()
    }
  })

  it('EQB11b: `alCerrarFoco` se corre al cerrar y, con preventDefault, el foco queda donde lo dejó', async () => {
    const alCerrarFoco = vi.fn((e: Event) => {
      e.preventDefault()
      document.getElementById('destino')?.focus()
    })
    function Marco() {
      const [abierto, setAbierto] = useState(true)
      return (
        <>
          <button id="destino">Destino</button>
          <CorregirTiposDialog quizId={41} preguntas={[siNo, abierta]} abierto={abierto} onOpenChange={setAbierto} alAplicar={vi.fn()} alCerrarFoco={alCerrarFoco} />
        </>
      )
    }
    const user = userEvent.setup({ delay: null })
    render(<Marco />)
    await screen.findByText(/Aplicar/i)
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(alCerrarFoco).toHaveBeenCalled())
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('destino')))
  })

  it('EQB11.1: el texto de carga avisa que puede tardar', async () => {
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toContain('pueden tardar unos segundos')
    await screen.findByRole('button', { name: /Aplicar/ })
  })

  it('una que no se pudo corregir queda como está, sin casilla', async () => {
    respuestas.corregir = [{ status: 200, cuerpo: { propuestas: [
      { indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: null, via: 'ia', motivo: 'La IA cambió el valor de verdad.' },
    ] } }]
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={() => {}} />)
    expect(await screen.findByText(/La IA cambió el valor de verdad/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /Aplicar/ })).toBeNull()
  })

  it('EQB13.4: si ninguna se pudo corregir, el pie dice «Cerrar» y ofrece «Reintentar», que vuelve a pedirlas', async () => {
    respuestas.corregir = [
      { status: 200, cuerpo: { propuestas: [{ indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: null, via: 'ia', motivo: 'La IA no respondió.' }] } },
      { status: 200, cuerpo: { propuestas: [{ indice: 0, problema: 'vf-pregunta-si-no', antes: siNo, despues: siNoCorregida, via: 'ia' }] } },
    ]
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={() => {}} />)
    expect(await screen.findByText(/La IA no respondió/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: /Aplicar 1 cambio/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('EQB13.4b: si ninguna tiene corrección automática (via: null), no se ofrece «Reintentar»: volvería lo mismo', async () => {
    respuestas.corregir = [
      { status: 200, cuerpo: { propuestas: [{ indice: 0, problema: 'inecuacion-como-valor', antes: siNo, despues: null, via: null, motivo: 'No hay una corrección automática para este caso.' }] } },
    ]
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={() => {}} />)
    expect(await screen.findByText(/No hay una corrección automática/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
  })

  it('EQB13.4: el encabezado va alineado a la izquierda, como la lista, y las píldoras tienen borde', async () => {
    render(<CorregirTiposDialog quizId={41} preguntas={[siNo]} abierto onOpenChange={() => {}} alAplicar={() => {}} />)
    await screen.findByRole('button', { name: /Aplicar/ })
    expect(screen.getByRole('heading').parentElement!.className).toContain('text-left')
    expect(document.querySelector('[data-via]')!.className).toContain('border-borde')
  })
})

describe('guardarPreguntas (Mis tareas)', () => {
  const quiz = { id: 41, questions: [siNo], questionCount: 1, title: 'x' } as unknown as TeacherQuiz

  it('sin intentos guarda en el lugar', async () => {
    respuestas.patch = [{ status: 200, cuerpo: { quiz: { id: 41, question_count: 1, questions: [siNoCorregida] } } }]
    const r = await guardarPreguntas(quiz, [siNoCorregida])
    expect(r).toMatchObject({ ok: true, copiado: false, quiz: { id: 41 } })
    expect(JSON.parse(String(pedidos[0].init?.body)).strategy).toBe('in_place')
  })

  it('con intentos (409) guarda como copia y mueve las asignaciones', async () => {
    respuestas.patch = [
      { status: 409, cuerpo: { requiresDecision: true, impact: {} } },
      { status: 200, cuerpo: { quiz: { id: 52, question_count: 1, questions: [siNoCorregida] }, copiado: true, reasignadas: 2 } },
    ]
    const r = await guardarPreguntas(quiz, [siNoCorregida])
    expect(r).toMatchObject({ ok: true, copiado: true, reasignadas: 2, quiz: { id: 52 } })
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(JSON.parse(String(pedidos[1].init?.body)).strategy).toBe('copy')
  })
})
