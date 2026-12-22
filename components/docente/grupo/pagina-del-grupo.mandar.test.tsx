// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'
import { olvidarLecturas } from '@/lib/pedir-json'

/**
 * EQB17.1 (P0, del recorrido EQB16) · «Mandar tarea» desde la página del grupo no hacía nada: el hijo cierra la lista
 * (`onCambiar(false)`) y abre su diálogo de mandar, pero la página lo desmontaba al cerrar la lista y el diálogo se perdía.
 * Van MandarTareaAlGrupo y ShareQuizDialog de verdad: el estado «elegida» vive adentro del hijo y el foco lo manejan los diálogos.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/docente/armar-diagnostico', () => ({ ArmarDiagnostico: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('./reportes-del-grupo', () => ({ ReportesDelGrupo: () => null }))
vi.mock('./aviso-de-invitados', () => ({ AvisoDeInvitados: () => null }))
vi.mock('./planilla-del-grupo', () => ({ PlanillaDelGrupo: () => null }))
vi.mock('./tareas-del-grupo', () => ({ TareasDelGrupo: () => null }))
vi.mock('./temas-del-grupo', () => ({ TemasDelGrupo: () => null }))
vi.mock('./diagnosticos-del-grupo', () => ({
  DiagnosticosDelGrupo: () => null,
  // Con un diagnóstico, el botón principal es «Mandar tarea» (AS6).
  useDiagnosticosDelGrupo: () => ({ datos: { disponible: true, grupo: { id: 4 }, diagnosticos: [{ id: 1 }] }, leer: vi.fn() }),
}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const grupo: GrupoDeLaPagina = {
  id: 4,
  nombre: 'Física de Prueba',
  codigo: 'ABC123',
  estado: 'open',
  materiaId: 1,
  materia: 'Física',
  nivel: 'Secundario',
  grado: '4to Año',
}

const T = PAGINA_DEL_GRUPO.elegirTarea

describe('PaginaDelGrupo — «Mandar tarea» (EQB17.1 y 17.2b)', () => {
  it('elegir una tarea abre el diálogo de mandar; al cerrarlo el foco vuelve a «Mandar tarea», las dos veces', async () => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        if (url.startsWith('/api/teacher/quizzes?'))
          return new Response(JSON.stringify({ quizzes: [{ id: 7, title: 'Tarea de prueba', created_at: '2026-12-01T12:00:00Z', question_count: 3, user_id: 'd', teacher_program_id: 1 }] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], classrooms: [], summary: null }))
      }),
    )
    render(<PaginaDelGrupo grupo={grupo} pestana="alumnos" nuevo={false} />)
    const [boton] = await screen.findAllByRole('button', { name: PAGINA_DEL_GRUPO.mandarTarea })
    for (let vez = 0; vez < 2; vez += 1) {
      // En jsdom el clic no enfoca: en el navegador, sí.
      boton.focus()
      fireEvent.click(boton)
      fireEvent.click(await screen.findByText('Tarea de prueba'))
      // Queda un solo diálogo, el de mandar: la lista ya se cerró.
      await waitFor(() => {
        expect(screen.queryByText(T.detalle)).toBeNull()
        expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
      })
      fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(boton))
    }
  })
})
