// @vitest-environment jsdom
/** L67-2 · «+ Agregar otra pregunta»: el pedido de la revisión, armado igual que en la pantalla de la materia, llega al modelo. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { RevisionEnVivo } from './revision-en-vivo'
import { cuerpoDeGeneracion } from '@/lib/revision-en-vivo'

const vivo = {
  estado: 'listo', total: 1, avisos: [], error: null, bloqueo: null,
  preguntas: [{ id: 'v1', indice: 0, pregunta: { id: 'q1', type: 'true_false', question: '¿La parábola tiene dos focos?', correctAnswer: false, explanation: 'x', topic: 't1', topicName: 'La parábola' } }],
  generar: vi.fn(), completarFaltantes: vi.fn(), reintentar: vi.fn(), reemplazar: vi.fn(), quitar: vi.fn(), agregar: vi.fn(), cancelar: vi.fn(),
} as unknown as GeneracionEnVivo

const base = cuerpoDeGeneracion({
  subject: 'Geometría analítica', nivel: 'Secundario', grado: '4to Año', topics: [{ id: 't1', name: 'La parábola' }], mode: 'teorico', questionCount: 1,
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('L67-2 · «+ Agregar otra pregunta»', () => {
  it('la materia, el tema, el año y la pregunta que ya está llegan al modelo', async () => {
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    const nada = vi.fn()
    render(
      <RevisionEnVivo
        vivo={vivo}
        fuente={{ tipo: 'generar', cuerpo: base, delBanco: [], materia: 'Geometría analítica', mode: 'teorico', topics: [{ id: 't1', name: 'La parábola' }] }}
        resolverMateria={async () => 3}
        cuerpoParaAgregar={base}
        alCerrar={nada} alCrearBorrador={nada} alCambiar={nada} alGuardar={nada} alBloquear={nada} alMandar={nada} alProbar={nada}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Agregar otra/ }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Geometría analítica', 'La parábola', '4º Año', 'La parábola tiene dos focos')
  })
})
