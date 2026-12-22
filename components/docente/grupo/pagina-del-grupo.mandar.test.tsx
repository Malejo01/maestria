// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

/**
 * EQB17.1 (P0, del recorrido EQB16) · «Mandar tarea» desde la página del grupo no hacía nada: el hijo cierra la lista
 * (`onCambiar(false)`) y abre su diálogo de mandar, pero la página lo desmontaba al cerrar la lista y el diálogo se perdía.
 * El doble de MandarTareaAlGrupo reproduce ese contrato: el estado «elegida» vive adentro del hijo.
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
vi.mock('./mandar-tarea-al-grupo', () => ({
  MandarTareaAlGrupo: ({ abierto, onCambiar }: { abierto: boolean; onCambiar: (a: boolean) => void }) => {
    const [elegida, setElegida] = useState(false)
    return (
      <>
        {abierto && (
          <button type="button" onClick={() => { setElegida(true); onCambiar(false) }}>
            elegir-tarea-de-prueba
          </button>
        )}
        {elegida && <div role="dialog" aria-label="dialogo-de-mandar" />}
      </>
    )
  },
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

describe('PaginaDelGrupo — «Mandar tarea» (EQB17.1)', () => {
  it('elegir una tarea cierra la lista y el diálogo de mandar sigue abierto', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad: 'curso' }, renovar: null }))
        if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
        return new Response(JSON.stringify({ students: [], topics: [], assignments: [], summary: null }))
      }),
    )
    render(<PaginaDelGrupo grupo={grupo} pestana="alumnos" nuevo={false} />)
    const [boton] = await screen.findAllByRole('button', { name: PAGINA_DEL_GRUPO.mandarTarea })
    fireEvent.click(boton)
    fireEvent.click(await screen.findByRole('button', { name: 'elegir-tarea-de-prueba' }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'dialogo-de-mandar' })).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'elegir-tarea-de-prueba' })).toBeNull()
  })
})
