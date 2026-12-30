// @vitest-environment jsdom
/** L59 (K13) · En el plan gratis, los tres lugares que faltaban avisan como «Mis tareas» y no exportan. */
import { readFileSync } from 'node:fs'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MandarTareaAlGrupo } from './mandar-tarea-al-grupo'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { avisoSinMoodle } from '@/lib/puede-exportar'
import { PLANES_GRATIS } from '@/lib/textos'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
const { toast, exportar } = vi.hoisted(() => ({ toast: vi.fn(), exportar: vi.fn() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('@/lib/exportar-moodle-perezoso', () => ({ exportarParaMoodleAlPedirlo: exportar }))
vi.mock('@/components/share-quiz-dialog', () => ({
  ShareQuizDialog: ({ quiz, onExportMoodle }: { quiz: unknown; onExportMoodle: (f: 'xml') => void }) =>
    quiz ? <button type="button" onClick={() => onExportMoodle('xml')}>exportar</button> : null,
}))

afterEach(() => {
  cleanup()
  olvidarLecturas()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const plan = (permite: boolean, materias: number[] = []) => ({ plan: { permiteImprimirYMoodle: permite }, ...(materias.length ? { sinPlan: { materias, grupos: [] } } : {}) })
const conPlan = (cuerpo: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url === '/api/teacher/plan' ? cuerpo : { quizzes: [{ id: 1, title: 'Tarea A', question_count: 2, created_at: '2026-11-19T15:00:00Z' }] }))))

const aviso = { title: MENSAJE_CON_UN_PLAN, description: PLANES_GRATIS.verPlanes }

describe('avisoSinMoodle', () => {
  it('en el gratis devuelve el aviso de «Mis tareas»; con plan pago o en un curso del instituto, nada', async () => {
    conPlan(plan(false))
    await expect(avisoSinMoodle(1)).resolves.toEqual(aviso)
    olvidarLecturas()
    conPlan(plan(false, [1]))
    await expect(avisoSinMoodle(1)).resolves.toBeNull()
    olvidarLecturas()
    conPlan(plan(true))
    await expect(avisoSinMoodle(1)).resolves.toBeNull()
  })
})

function EnLaPagina() {
  const [abierto, setAbierto] = useState(true)
  return <MandarTareaAlGrupo abierto={abierto} onCambiar={setAbierto} grupoId={4} materiaId={1} alMandar={() => {}} />
}

describe('los tres lugares', () => {
  it('mandar al grupo: en el gratis avisa y no exporta', async () => {
    conPlan(plan(false))
    render(<EnLaPagina />)
    fireEvent.click(await screen.findByText('Tarea A'))
    fireEvent.click(await screen.findByText('exportar'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith(aviso))
    expect(exportar).not.toHaveBeenCalled()
  })

  it.each(['components/docente/grupo/tareas-del-grupo.tsx', 'components/subject-content.tsx'])('%s pregunta por el plan antes de exportar', (ruta) => {
    const codigo = readFileSync(ruta, 'utf8')
    const pregunta = codigo.indexOf('await avisoSinMoodle(')
    expect(pregunta).toBeGreaterThan(-1)
    expect(codigo.indexOf('exportarParaMoodleAlPedirlo(', pregunta)).toBeGreaterThan(pregunta)
  })
})
