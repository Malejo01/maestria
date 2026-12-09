import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.hoisted(() => vi.fn())
const viewerMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: viewerMock }))
vi.mock('@/components/docente/revisar-tarea', () => ({ RevisarTarea: () => null }))

import { tituloDeTareaDelDocente } from './titulo-de-tarea-server'
import { generateMetadata } from '@/app/(app)/teacher/tareas/[id]/revisar/page'
import { TITULOS } from '@/lib/textos'

beforeEach(() => {
  sqlMock.mockReset()
  viewerMock.mockReset()
})

describe('BD15 · tituloDeTareaDelDocente', () => {
  it('el docente dueño recibe el título', async () => {
    viewerMock.mockResolvedValue({ id: 'doc-1' })
    sqlMock.mockResolvedValue([{ title: 'Fracciones 2' }])
    expect(await tituloDeTareaDelDocente('5')).toBe('Fracciones 2')
  })
  it('otro docente: la consulta no devuelve filas y da null', async () => {
    viewerMock.mockResolvedValue({ id: 'doc-2' })
    sqlMock.mockResolvedValue([])
    expect(await tituloDeTareaDelDocente('5')).toBeNull()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })
  it('sin viewer da null', async () => {
    viewerMock.mockResolvedValue(null)
    expect(await tituloDeTareaDelDocente('5')).toBeNull()
  })
  it.each(['abc', '0', '-1'])('el id %s da null sin consultar', async (id) => {
    viewerMock.mockResolvedValue({ id: 'doc-1' })
    expect(await tituloDeTareaDelDocente(id)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('generateMetadata de revisar con una tarea ajena usa el título genérico', async () => {
    viewerMock.mockResolvedValue({ id: 'doc-2' })
    sqlMock.mockResolvedValue([])
    const meta = await generateMetadata({ params: Promise.resolve({ id: '5' }) })
    expect(meta.title).toBe(TITULOS.revisarTarea)
  })
})
