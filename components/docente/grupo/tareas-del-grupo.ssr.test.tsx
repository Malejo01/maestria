// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { TareasDelGrupo } from './tareas-del-grupo'
import type { TareaDelInforme } from './use-informe-del-grupo'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
// Lo que importa acá es el link que recibe «Quién falta» para armar los mensajes.
vi.mock('./quien-falta', () => ({
  QuienFalta: (p: { recordatorio?: { link: string } }) => <span data-link={p.recordatorio?.link ?? 'sin-recordatorio'} />,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const tarea: TareaDelInforme = {
  id: 7,
  title: 'Fracciones',
  questionCount: 5,
  opensAt: null,
  dueAt: null,
  maxAttempts: null,
  submittedCount: 1,
  pendingCount: 2,
  attemptCount: 1,
  averageScore: 7,
}
const elemento = <TareasDelGrupo grupoId={4} codigo="ABC234" tareas={[tarea]} alCambiar={() => {}} />

describe('EQB22.2 · el link del recordatorio no depende de window al hidratar', () => {
  it('mismo HTML con y sin window, y sin el dominio no hay recordatorio', () => {
    const conWindow = renderToString(elemento)
    vi.stubGlobal('window', undefined)
    expect(renderToString(elemento)).toBe(conWindow)
    expect(conWindow).toContain('data-link="sin-recordatorio"')
  })

  it('ya montado, el recordatorio lleva el dominio', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => (url === '/api/teacher/grupos-del-curso' ? Promise.resolve(new Response('{"codigos":[]}')) : new Promise<Response>(() => {}))))
    const { container } = render(elemento)
    await waitFor(() => expect(container.querySelector('[data-link]')!.getAttribute('data-link')).toBe(`${window.location.origin}/aula/ABC234`))
  })
})
