// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TraerDeExamenViejo } from './traer-de-examen-viejo'
import { ImportarDeMoodle } from './importar-de-moodle'
import { olvidarLecturas } from '@/lib/pedir-json'
import { EXAMEN_VIEJO, IMPORTAR_MOODLE } from '@/lib/textos'

/** LS336 · Si la lista de materias no carga, la docente lo ve (y no se le dice «armá una materia», que sería falso). */
beforeEach(() => {
  olvidarLecturas()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/programs') return new Response(JSON.stringify({ error: 'boom' }), { status: 500 })
      return new Response(JSON.stringify({ disponible: false }), { status: 200 })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('materias que no cargan', () => {
  it('traer de un examen viejo: aviso role=alert y no «Primero armá una materia»', async () => {
    render(<TraerDeExamenViejo />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(EXAMEN_VIEJO.noCargoMaterias)
    expect(screen.queryByText(EXAMEN_VIEJO.sinMaterias)).toBeNull()
  })

  it('importar de Moodle: aviso role=alert', async () => {
    render(<ImportarDeMoodle />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(IMPORTAR_MOODLE.noCargoMaterias)
  })
})
