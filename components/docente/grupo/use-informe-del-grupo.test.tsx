// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'

/** LS2 · El informe del grupo: la respuesta de un grupo viejo no pisa la del grupo nuevo. Datos ficticios. */
const m = vi.hoisted(() => ({ pendientes: new Map<string, (r: unknown) => void>() }))
vi.mock('@/lib/pedir-json', () => ({
  pedirJson: (url: string) => new Promise((resolver) => m.pendientes.set(url, resolver)),
}))

import { useInformeDelGrupo } from './use-informe-del-grupo'

const informe = (nombre: string) => ({ data: { students: [{ id: nombre }], topics: [], assignments: [], summary: null } })

describe('useInformeDelGrupo', () => {
  it('una respuesta vieja que llega después de la nueva no la pisa', async () => {
    const { result, rerender } = renderHook(({ id }) => useInformeDelGrupo(id), { initialProps: { id: 1 } })
    await waitFor(() => expect(m.pendientes.has('/api/teacher/classrooms/1/report')).toBe(true))
    rerender({ id: 2 })
    await waitFor(() => expect(m.pendientes.has('/api/teacher/classrooms/2/report')).toBe(true))
    await act(async () => m.pendientes.get('/api/teacher/classrooms/2/report')!(informe('del grupo 2')))
    await act(async () => m.pendientes.get('/api/teacher/classrooms/1/report')!(informe('del grupo 1')))
    expect((result.current.informe?.students as unknown as { id: string }[])[0].id).toBe('del grupo 2')
  })

  it('el recargo manual (`leer()`) sigue aplicando su resultado', async () => {
    const { result } = renderHook(() => useInformeDelGrupo(5))
    await waitFor(() => expect(m.pendientes.has('/api/teacher/classrooms/5/report')).toBe(true))
    await act(async () => m.pendientes.get('/api/teacher/classrooms/5/report')!(informe('inicial')))
    m.pendientes.delete('/api/teacher/classrooms/5/report')
    let manual: Promise<void>
    act(() => {
      manual = result.current.leer()
    })
    await waitFor(() => expect(m.pendientes.has('/api/teacher/classrooms/5/report')).toBe(true))
    await act(async () => {
      m.pendientes.get('/api/teacher/classrooms/5/report')!(informe('manual'))
      await manual
    })
    expect((result.current.informe?.students as unknown as { id: string }[])[0].id).toBe('manual')
  })
})
