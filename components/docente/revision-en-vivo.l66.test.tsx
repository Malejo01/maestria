// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'
import type { Question } from '@/lib/types'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { RevisionEnVivo } from './revision-en-vivo'

/** L66 (revisión) · El 402 de un pedido anterior a la IA queda en el hook; no puede cerrar una tarea armada solo con el banco. Datos ficticios. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const delBanco = { id: 'b1', type: 'true_false', question: 'Pregunta del banco', correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema' } as unknown as Question
const despuesDeUn402 = {
  estado: 'error', preguntas: [], avisos: [], total: 0, cancelar: vi.fn(),
  bloqueo: { error: 'x', plan: { motivo: 'tope_cuestionarios' } },
} as unknown as GeneracionEnVivo

function abrir(cuerpo: Record<string, unknown> | null) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
  const alBloquear = vi.fn()
  const alCerrar = vi.fn()
  render(
    <RevisionEnVivo
      vivo={despuesDeUn402}
      fuente={{ tipo: 'generar', cuerpo, delBanco: cuerpo ? [] : [delBanco], materia: 'Materia', mode: 'teorico', topics: [{ id: 't', name: 'Tema' }] }}
      resolverMateria={async () => 3}
      cuerpoParaAgregar={null}
      alCerrar={alCerrar} alCrearBorrador={vi.fn()} alCambiar={vi.fn()} alGuardar={vi.fn()} alBloquear={alBloquear} alMandar={vi.fn()} alProbar={vi.fn()}
    />,
  )
  return { alBloquear, alCerrar }
}

describe('RevisionEnVivo · después de un 402', () => {
  it('«Solo del banco» abre la revisión, sin el muro', () => {
    const { alBloquear, alCerrar } = abrir(null)
    expect(screen.getByText('Pregunta del banco')).toBeTruthy()
    expect(alBloquear).not.toHaveBeenCalled()
    expect(alCerrar).not.toHaveBeenCalled()
  })

  it('el pedido a la IA que recibió el 402 sí cierra y muestra el muro', () => {
    const { alBloquear, alCerrar } = abrir({ mode: 'teorico' })
    expect(alBloquear).toHaveBeenCalledTimes(1)
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })
})
