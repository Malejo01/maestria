// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** BK7 · El enlace «Tengo un código de mi profe» al pie de la lista: para el alumno, no para el docente en vista previa. */
const sesion = vi.hoisted(() => ({ rol: 'ALUMNO' as string | null }))
const archivo = vi.hoisted(() => ({ nombre: 'Antropologia_social.pdf' }))
const viewer = vi.hoisted(() => ({ id: null as string | null }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => viewer.id }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: sesion.rol ? { user: { role: sesion.rol } } : null, status: sesion.rol ? 'authenticated' : 'unauthenticated' }) }))
// LS270b: el selector de archivo se reemplaza por un botón que «elige» un programa (lo que importa es el formulario de abajo).
vi.mock('@/components/autodidacta/archivo-del-programa', () => ({
  ArchivoDelPrograma: ({ onElegido }: { onElegido: (f: File) => void }) => (
    <button type="button" onClick={() => onElegido(new File(['x'], archivo.nombre, { type: 'application/pdf' }))}>
      Elegir programa de prueba
    </button>
  ),
}))

import { AutodidactaCliente as Pagina } from './autodidacta-cliente'
import { limitesDeLaFechaDeExamen } from '@/lib/autodidacta'
import { AUTODIDACTA } from '@/lib/textos'
import { armarBorrador, claveDeBorrador, serializarBorrador } from '@/lib/borrador-cuestionario'
import type { Answer, Question, QuizConfig } from '@/lib/types'

let estadoDeLaLista: Record<string, unknown>
let preguntasDeRepaso: unknown[] = []
beforeEach(() => {
  preguntasDeRepaso = []
  estadoDeLaLista = { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (String(url).includes('/api/student/repaso') ? { preguntas: preguntasDeRepaso } : estadoDeLaLista),
    })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/autodidacta · «Tengo un código de mi profe»', () => {
  it('un alumno lo ve y lleva al campo del código', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    const enlace = await screen.findByRole('link', { name: 'Tengo un código de mi profe' })
    expect(enlace.getAttribute('href')).toBe('/aulas?codigo=1#join-code')
  })
  it('un docente en vista previa no lo ve', async () => {
    sesion.rol = 'DOCENTE'
    render(<Pagina />)
    await screen.findByText('Historia')
    expect(screen.queryByRole('link', { name: 'Tengo un código de mi profe' })).toBeNull()
  })
})

describe('/autodidacta · BO2 · sin declaración de mayor de 18 al entrar', () => {
  it('sin mayor_de_18_el se ve la lista y el formulario, no «Antes de empezar» ni «mayores de 18»', async () => {
    estadoDeLaLista = { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] }
    render(<Pagina />)
    expect(await screen.findByText('Historia')).toBeTruthy()
    expect(screen.queryByText(/Antes de empezar/)).toBeNull()
    expect(screen.queryByText(/mayores? de 18/i)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('/autodidacta · BK5c', () => {
  it('con todas aprobadas y ninguna activa: «Tus materias aprobadas están más abajo», sin «Todavía no subiste…»', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [], archivadas: [{ id: 9, nombre: 'Álgebra' }] }
    render(<Pagina />)
    expect(await screen.findByText('Tus materias aprobadas están más abajo.')).toBeTruthy()
    expect(screen.queryByText(/Todavía no subiste/)).toBeNull()
  })
  it('L6 · la pantalla vacía: un solo camino, el formulario con el título del vacío (sin botón «Subir mi primera materia»)', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [], archivadas: [] }
    render(<Pagina />)
    expect(await screen.findByRole('heading', { name: 'Todavía no subiste ninguna materia.' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Subir mi primera materia/ })).toBeNull()
    // C540: un solo párrafo (el de la entrada), así «Crear mi materia» sube.
    expect(screen.queryByText(/Subí el programa de lo que estudiás/)).toBeNull()
    expect(screen.getByText(AUTODIDACTA.entradaDetalle)).toBeTruthy()
    expect(screen.getByRole('heading', { name: AUTODIDACTA.ninguna })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Nueva materia' })).toBeNull()
    expect(document.querySelectorAll('form')).toHaveLength(1)
  })
  it('L6 · con materias, el formulario sigue llamándose «Nueva materia» (CD3: al abrirlo con «Agregar otra materia»)', async () => {
    render(<Pagina />)
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar otra materia' }))
    expect(await screen.findByRole('heading', { name: 'Nueva materia' })).toBeTruthy()
  })
  it('con la fecha pasada, la lista dice cuándo fue', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [{ id: 1, nombre: 'Historia', fechaExamen: '2020-03-04', temas: 3 }] }
    render(<Pagina />)
    expect(await screen.findByText(/El examen fue el 4\/3\/2020/)).toBeTruthy()
    expect(screen.queryByText(/El examen es hoy/)).toBeNull()
  })
})

describe('/autodidacta · LS270b · la fecha del examen al crear la materia', () => {
  const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
  const posts: { url: string; cuerpo: unknown }[] = []
  let respuestaDeCrear: { ok: boolean; status: number; cuerpo: unknown }

  beforeEach(() => {
    posts.length = 0
    estadoDeLaLista = { disponible: true, materias: [], archivadas: [] }
    respuestaDeCrear = { ok: true, status: 200, cuerpo: { id: 77 } }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
        if (url === '/api/curriculum/parse-program') {
          return { ok: true, status: 200, json: async () => ({ units: [{ name: 'Unidad 1', topics: [{ name: 'Cultura' }] }], titulo: 'Antropología' }) }
        }
        if (init?.method === 'POST') {
          posts.push({ url, cuerpo: init.body ? JSON.parse(init.body) : null })
          return { ok: respuestaDeCrear.ok, status: respuestaDeCrear.status, json: async () => respuestaDeCrear.cuerpo }
        }
        return { ok: true, status: 200, json: async () => estadoDeLaLista }
      }),
    )
  })

  async function abrirElFormulario() {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir programa de prueba' }))
    await screen.findByLabelText(AUTODIDACTA.nombre)
    await waitFor(() => expect((screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement).value).not.toBe(''))
    return screen.getByLabelText(AUTODIDACTA.fechaExamen) as HTMLInputElement
  }

  it('el campo lleva min = hoy y max = hoy + 2 años (los límites que acepta el servidor)', async () => {
    const campo = await abrirElFormulario()
    const { min, max } = limitesDeLaFechaDeExamen()
    expect(campo.min).toBe(min)
    expect(campo.max).toBe(max)
  })

  it('BX4 · «Crear mi materia» deshabilitado dice qué falta (sin fecha) y lo asocia al botón', async () => {
    const campo = await abrirElFormulario()
    const boton = screen.getByRole('button', { name: AUTODIDACTA.crear }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    const aviso = screen.getByText(AUTODIDACTA.faltaParaCrear(false, true))
    expect(boton.getAttribute('aria-describedby')).toBe(aviso.id)
    fireEvent.change(campo, { target: { value: limitesDeLaFechaDeExamen().min } })
    expect(boton.disabled).toBe(false)
    expect(screen.queryByText(AUTODIDACTA.faltaParaCrear(false, true))).toBeNull()
  })

  it('BX4 · sin programa leído dice «subí tu programa»', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    await screen.findByRole('button', { name: 'Elegir programa de prueba' })
    expect(screen.getByRole('button', { name: AUTODIDACTA.crear }).getAttribute('aria-describedby')).toBeTruthy()
    expect(screen.getByText(AUTODIDACTA.faltaParaCrear(true, true))).toBeTruthy()
  })

  it('CG7b · con otro nombre de archivo el prellenado sigue como hoy', async () => {
    await abrirElFormulario()
    expect((screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement).value).toBe('Antropología')
  })

  it('una fecha fuera del rango no viaja: el error va junto al campo, con foco y aria-describedby', async () => {
    const campo = await abrirElFormulario()
    fireEvent.change(campo, { target: { value: '2099-12-31' } })
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.crear }))
    const aviso = document.getElementById(campo.getAttribute('aria-describedby') ?? '')
    expect(aviso?.getAttribute('role')).toBe('alert')
    expect(aviso?.textContent).toBe(AUTODIDACTA.fechaInvalida)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(campo)
    expect(posts).toEqual([])
    fireEvent.change(campo, { target: { value: enDias(30) } })
    expect(screen.queryByText(AUTODIDACTA.fechaInvalida)).toBeNull()
    expect(campo.getAttribute('aria-invalid')).toBeNull()
  })

  it('si el servidor responde con la fecha inválida, se dice junto al campo y el foco vuelve a él (no falla en silencio)', async () => {
    respuestaDeCrear = { ok: false, status: 400, cuerpo: { error: AUTODIDACTA.fechaInvalida } }
    const campo = await abrirElFormulario()
    fireEvent.change(campo, { target: { value: enDias(30) } })
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.crear }))
    await waitFor(() => expect(screen.getByText(AUTODIDACTA.fechaInvalida)).toBeTruthy())
    expect(posts).toHaveLength(1)
    await waitFor(() => expect(document.activeElement).toBe(campo))
    expect(document.getElementById(campo.getAttribute('aria-describedby') ?? '')?.textContent).toBe(AUTODIDACTA.fechaInvalida)
    expect(screen.getAllByText(AUTODIDACTA.fechaInvalida)).toHaveLength(1)
  })

  it('LS412 · crear con el nombre vacío: el error queda unido al campo, con foco, y no se pide nada', async () => {
    const campo = await abrirElFormulario()
    fireEvent.change(campo, { target: { value: enDias(30) } })
    const nombre = screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement
    fireEvent.change(nombre, { target: { value: '   ' } })
    expect(nombre.getAttribute('aria-required')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.crear }))
    expect(nombre.getAttribute('aria-invalid')).toBe('true')
    const aviso = document.getElementById(nombre.getAttribute('aria-describedby') ?? '')
    expect(aviso?.textContent).toBe(AUTODIDACTA.faltaNombre)
    expect(document.activeElement).toBe(nombre)
    expect(posts).toEqual([])
    fireEvent.change(nombre, { target: { value: 'Antropología' } })
    expect(nombre.getAttribute('aria-invalid')).toBeNull()
  })

  it('LS377 · con «atrás» desde la materia creada, el formulario que vuelve del caché se recarga; antes de crear no', async () => {
    const original = window.location
    const assign = vi.fn()
    const reload = vi.fn()
    Object.defineProperty(window, 'location', { value: { ...original, assign, reload }, writable: true, configurable: true })
    try {
      const campo = await abrirElFormulario()
      const volver = () => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
      volver()
      expect(reload).not.toHaveBeenCalled()
      fireEvent.change(campo, { target: { value: enDias(30) } })
      fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.crear }))
      await waitFor(() => expect(assign).toHaveBeenCalledWith('/autodidacta/77'))
      volver()
      expect(reload).toHaveBeenCalledTimes(1)
    } finally {
      Object.defineProperty(window, 'location', { value: original, writable: true, configurable: true })
    }
  })
})

describe('/autodidacta · LS454 · «Volver a la lista» de una materia aprobada', () => {
  it('dos clics seguidos mandan un solo PATCH', async () => {
    estadoDeLaLista = { ...estadoDeLaLista, materias: [], archivadas: [{ id: 9, nombre: 'Álgebra' }] }
    const f = vi.fn(async (url: string, init?: { method?: string }) => {
      if (init?.method === 'PATCH') return new Promise<Response>(() => {})
      return new Response(JSON.stringify(estadoDeLaLista), { status: 200 })
    })
    vi.stubGlobal('fetch', f)
    render(<Pagina />)
    const boton = await screen.findByRole('button', { name: AUTODIDACTA.archivadas.volverALaLista })
    await act(async () => {
      boton.click()
      boton.click()
    })
    expect(f.mock.calls.filter(([, i]) => (i as { method?: string } | undefined)?.method === 'PATCH')).toHaveLength(1)
  })
})

describe('/autodidacta · BX5 · una línea de estado por materia', () => {
  it('con resultados dice «Practicaste x de y temas · n en Bien»; sin resultados no dice nada', async () => {
    estadoDeLaLista = { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 16 }, { id: 2, nombre: 'Física', fechaExamen: null, temas: 4 }], archivadas: [] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () =>
          url.startsWith('/api/student/materias-progreso')
            ? { materias: [{ id: 1, bien: 3, practicados: 8, temasTotal: 16, hayResultados: true }, { id: 2, bien: 0, temasTotal: 4, hayResultados: false }], hayMas: false }
            : estadoDeLaLista,
      })),
    )
    sesion.rol = 'ALUMNO'
    const { container } = render(<Pagina />)
    expect(await screen.findByText('Practicaste 8 de 16 temas · 3 en Bien')).toBeTruthy()
    expect(container.querySelectorAll('[data-estado-materia]')).toHaveLength(1)
  })
})

describe('/autodidacta · BY3 · «Repasar hoy» arriba de la lista', () => {
  const pregunta = { id: 'q1', topic: 't', topicName: 'Tema', type: 'multiple_choice', question: '?', options: ['a', 'b'], correctAnswer: 0, explanation: '' }

  it('una cuenta con preguntas para repasar ve la tarjeta, antes de la lista', async () => {
    sesion.rol = 'ALUMNO'
    preguntasDeRepaso = [pregunta]
    const { container } = render(<Pagina />)
    const tarjeta = await waitFor(() => {
      const t = container.querySelector('[data-repasar-hoy]')
      expect(t).toBeTruthy()
      return t as HTMLElement
    })
    const lista = await screen.findByText('Historia')
    expect(tarjeta.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin preguntas para repasar no se ve', async () => {
    sesion.rol = 'ALUMNO'
    const { container } = render(<Pagina />)
    await screen.findByText('Historia')
    await act(async () => {})
    expect(container.querySelector('[data-repasar-hoy]')).toBeNull()
  })

  it('un docente en vista previa no la ve, ni pide el repaso', async () => {
    sesion.rol = 'DOCENTE'
    preguntasDeRepaso = [pregunta]
    const { container } = render(<Pagina />)
    await screen.findByText('Historia')
    await act(async () => {})
    expect(container.querySelector('[data-repasar-hoy]')).toBeNull()
    expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.some(([u]) => String(u).includes('/api/student/repaso'))).toBe(false)
  })

  it('un invitado (sin sesión de cuenta) no la ve', async () => {
    sesion.rol = null
    preguntasDeRepaso = [pregunta]
    const { container } = render(<Pagina />)
    await screen.findByText('Historia')
    await act(async () => {})
    expect(container.querySelector('[data-repasar-hoy]')).toBeNull()
  })
})

describe('/autodidacta · CD3 · la tarjeta de cada materia dice qué hacer hoy', () => {
  const haceTres = new Date(Date.now() - 3 * 86_400_000).toISOString()
  const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
  function conResumen(materia: Record<string, unknown>) {
    estadoDeLaLista = { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: enDias(25), temas: 103 }], archivadas: [] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () =>
          url.startsWith('/api/student/materias-progreso')
            ? { materias: [{ id: 1, bien: 0, temasTotal: 103, hayResultados: true, practicados: 12, ultimaPractica: haceTres, hoy: { temas: ['Límites', 'Derivadas'], simulacro: false }, ...materia }], hayMas: false }
            : url.includes('/api/student/repaso')
              ? { preguntas: [] }
              : estadoDeLaLista,
      })),
    )
    sesion.rol = 'ALUMNO'
  }

  it('muestra la línea de hoy, «Practicar hoy» hacia «Para hoy» de la materia, la última práctica y lo practicado; no «0 de N en Bien»', async () => {
    conResumen({})
    const { container } = render(<Pagina />)
    expect(await screen.findByText('Hoy: Límites · Derivadas')).toBeTruthy()
    const boton = screen.getByRole('link', { name: /Practicar hoy/ })
    expect(boton.getAttribute('href')).toBe('/autodidacta/1#para-hoy')
    expect(screen.getByText('Última práctica: hace 3 días')).toBeTruthy()
    expect(screen.getByText('Practicaste 12 de 103 temas')).toBeTruthy()
    expect(container.textContent).not.toMatch(/0 de 103 temas en Bien/)
  })

  it('a 390 y a 1280: el botón ocupa el ancho en el celular y se ajusta desde sm; mide al menos 44 px', async () => {
    conResumen({})
    render(<Pagina />)
    const clases = (await screen.findByRole('link', { name: /Practicar hoy/ })).className
    expect(clases).toContain('w-full')
    expect(clases).toContain('sm:w-auto')
    expect(clases).toContain('min-h-11')
  })

  it('un día de simulacro lo dice y no ofrece «Practicar hoy»', async () => {
    conResumen({ hoy: { temas: ['A'], simulacro: true, corto: true } })
    render(<Pagina />)
    expect(await screen.findByText('Hoy: simulacro')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Practicar hoy/ })).toBeNull()
  })

  it('sin resultados: «Todavía no practicaste», sin línea de hoy ni botón', async () => {
    conResumen({ hayResultados: false, practicados: 0, ultimaPractica: null })
    render(<Pagina />)
    expect(await screen.findByText('Todavía no practicaste')).toBeTruthy()
    expect(screen.queryByText(/^Hoy:/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Practicar hoy/ })).toBeNull()
    expect(screen.getByRole('link', { name: /Empezar con el diagnóstico/ }).getAttribute('href')).toBe('/autodidacta/1')
  })

  it('con resultados no se ofrece «Empezar con el diagnóstico»', async () => {
    conResumen({})
    render(<Pagina />)
    await screen.findByText('Hoy: Límites · Derivadas')
    expect(screen.queryByRole('link', { name: /Empezar con el diagnóstico/ })).toBeNull()
  })

  it('con una materia el formulario está plegado y «Agregar otra materia» lo abre', async () => {
    conResumen({})
    render(<Pagina />)
    const agregar = await screen.findByRole('button', { name: 'Agregar otra materia' })
    expect(document.querySelectorAll('form')).toHaveLength(0)
    fireEvent.click(agregar)
    expect(document.querySelectorAll('form')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Agregar otra materia' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByLabelText(AUTODIDACTA.nombre))
  })

  it('sin ninguna materia el formulario sigue a la vista, sin botón de plegado', async () => {
    estadoDeLaLista = { disponible: true, materias: [], archivadas: [] }
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    await screen.findByRole('heading', { name: AUTODIDACTA.ninguna })
    expect(screen.queryByRole('button', { name: 'Agregar otra materia' })).toBeNull()
  })
})

describe('/autodidacta · CG2 · revisar lo leído antes de crear', () => {
  const enDias = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10)
  const posts: { cuerpo: { unidades: { name: string; topics: { name: string }[] }[] } }[] = []
  let metodo: 'ai' | 'heuristic'

  beforeEach(() => {
    posts.length = 0
    metodo = 'heuristic'
    estadoDeLaLista = { disponible: true, materias: [], archivadas: [] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
        if (url === '/api/curriculum/parse-program') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              extractionMethod: metodo,
              units: [
                { name: 'Unidad 1', topics: [{ name: 'Cultura' }, { name: 'Instituto Ficticio de Prueba' }] },
                { name: 'Unidad 2', topics: [{ name: 'Ritos' }] },
              ],
            }),
          }
        }
        if (init?.method === 'POST') {
          posts.push({ cuerpo: JSON.parse(init.body ?? '{}') })
          return { ok: true, status: 200, json: async () => ({ id: 5 }) }
        }
        return { ok: true, status: 200, json: async () => (String(url).includes('/api/student/repaso') ? { preguntas: [] } : estadoDeLaLista) }
      }),
    )
  })

  async function leer() {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    fireEvent.click(await screen.findByRole('button', { name: 'Elegir programa de prueba' }))
    await screen.findByText(AUTODIDACTA.loLeido.vasACrear(2, 3))
  }

  it('lectura simple: aviso, lista abierta y todo marcado', async () => {
    await leer()
    expect(screen.getByText(AUTODIDACTA.loLeido.avisoSimple)).toBeTruthy()
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(true)
    expect(screen.getAllByRole('checkbox').every((c) => (c as HTMLInputElement).checked)).toBe(true)
  })

  it('lectura con IA: sin aviso y la lista plegada', async () => {
    metodo = 'ai'
    await leer()
    expect(screen.queryByText(AUTODIDACTA.loLeido.avisoSimple)).toBeNull()
    expect(document.querySelector('details')?.hasAttribute('open')).toBe(false)
  })

  it('CG7b · un archivo que se llama «Programa…» no prellena el nombre: queda vacío con un ejemplo', async () => {
    archivo.nombre = 'Programa 2026.pdf'
    await leer()
    const campo = screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement
    expect(campo.value).toBe('')
    expect(campo.placeholder).toBe(AUTODIDACTA.nombreEjemplo)
    archivo.nombre = 'Antropologia_social.pdf'
  })

  it('CG7b · sin título leído y con otro nombre de archivo, el prellenado sigue como hoy', async () => {
    await leer()
    expect((screen.getByLabelText(AUTODIDACTA.nombre) as HTMLInputElement).value).toBe('Antropologia social')
  })

  it('CG7b · sin temas y sin fecha, una sola explicación: la de los temas', async () => {
    await leer()
    for (const n of ['Cultura', 'Instituto Ficticio de Prueba', 'Ritos']) fireEvent.click(screen.getByRole('checkbox', { name: n }))
    expect(screen.getByText(AUTODIDACTA.loLeido.sinTemas)).toBeTruthy()
    expect(screen.queryByText(AUTODIDACTA.faltaParaCrear(false, true))).toBeNull()
  })

  it('desmarcar un renglón actualiza el contador y el POST lleva solo lo marcado', async () => {
    await leer()
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.nombre), { target: { value: 'Antropología' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Instituto Ficticio de Prueba' }))
    expect(screen.getByText(AUTODIDACTA.loLeido.vasACrear(2, 2))).toBeTruthy()
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.fechaExamen), { target: { value: enDias(30) } })
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.crear }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0].cuerpo.unidades).toEqual([
      { name: 'Unidad 1', topics: [{ name: 'Cultura' }] },
      { name: 'Unidad 2', topics: [{ name: 'Ritos' }] },
    ])
  })

  it('sin ningún tema marcado, «Crear» queda apagado con el motivo al lado', async () => {
    await leer()
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.fechaExamen), { target: { value: enDias(30) } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Unidad 1' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Unidad 2' }))
    const boton = screen.getByRole('button', { name: AUTODIDACTA.crear }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(document.getElementById(boton.getAttribute('aria-describedby') ?? '')?.textContent).toBe(AUTODIDACTA.loLeido.sinTemas)
  })
})

describe('/autodidacta · CH7b · primera lectura en el servidor', () => {
  it('con `inicial` el título y las tarjetas están en el primer render y no se pide nada', () => {
    sesion.rol = 'ALUMNO'
    const pedir = vi.fn()
    vi.stubGlobal('fetch', pedir)
    render(<Pagina inicial={{ estado: { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] } as never, resumen: [] }} />)
    expect(screen.getByRole('heading', { level: 1, name: AUTODIDACTA.titulo })).toBeTruthy()
    expect(screen.getByText('Historia')).toBeTruthy()
    expect(screen.queryByText(AUTODIDACTA.armandoTuEspacio)).toBeNull()
    const aMaterias = pedir.mock.calls.filter(([u]) => String(u).includes('/api/autodidacta') || String(u).includes('materias-progreso'))
    expect(aMaterias).toHaveLength(0)
  })
  it('sin `inicial` (la lectura del servidor falló) las pide como siempre', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    expect(await screen.findByText('Historia')).toBeTruthy()
  })
  it('con `inicial` sin resumen pide solo el resumen', async () => {
    sesion.rol = 'ALUMNO'
    const pedir = vi.fn(async (..._a: unknown[]) => ({ ok: true, status: 200, json: async () => ({ materias: [], hayMas: false }) }))
    vi.stubGlobal('fetch', pedir)
    render(<Pagina inicial={{ estado: { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] } as never }} />)
    await waitFor(() => expect(pedir.mock.calls.some(([u]) => String(u).includes('materias-progreso'))).toBe(true))
    expect((pedir.mock.calls as unknown[][]).some(([u]) => String(u).endsWith('/api/autodidacta'))).toBe(false)
  })
  it('tras una acción (volver una materia a la lista) vuelve a pedir el estado', async () => {
    sesion.rol = 'ALUMNO'
    const pedir = vi.fn(async (..._a: unknown[]) => ({ ok: true, status: 200, json: async () => ({ disponible: true, materias: [], archivadas: [], hayMas: false }) }))
    vi.stubGlobal('fetch', pedir)
    render(<Pagina inicial={{ estado: { disponible: true, materias: [], archivadas: [{ id: 9, nombre: 'Álgebra' }] } as never, resumen: [] }} />)
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.archivadas.volverALaLista }))
    await waitFor(() => expect((pedir.mock.calls as unknown[][]).some(([u]) => String(u).endsWith('/api/autodidacta'))).toBe(true))
  })
  it('CI5 · con el repaso leído en el servidor la tarjeta nace dibujada y no pide /api/student/repaso', () => {
    sesion.rol = 'ALUMNO'
    const pedir = vi.fn()
    vi.stubGlobal('fetch', pedir)
    const pregunta = { id: 'q1', topic: 't', topicName: 'Tema', type: 'multiple_choice', question: '?', options: ['a', 'b'], correctAnswer: 0, explanation: '' } as never
    const { container } = render(<Pagina inicial={{ estado: { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }], archivadas: [] } as never, resumen: [], repaso: [pregunta] }} />)
    expect(container.querySelector('[data-repasar-hoy="1"]')).toBeTruthy()
    expect(pedir.mock.calls.some(([u]) => String(u).includes('/api/student/repaso'))).toBe(false)
  })
})

describe('/autodidacta · CP1 · «Seguir donde estaba» en la tarjeta', () => {
  const pregunta = (id: string) => ({ id, type: 'multiple_choice', question: id, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'Tema' }) as Question
  const respuesta = (questionId: string) =>
    ({ type: 'multiple_choice', questionId, questionText: '', isCorrect: true, topic: 't', topicName: 'Tema', explanation: '', options: ['a', 'b', 'c', 'd'], selectedAnswer: 0, correctAnswer: 0 }) as Answer
  const cinco = Array.from({ length: 5 }, (_, i) => pregunta(`q${i + 1}`))
  const resumenDe = (id: number) => ({ id, nombre: `M${id}`, temasTotal: 2, bien: 0, hayResultados: true, practicados: 1, hoy: { temas: ['A'], simulacro: false }, ultimaPractica: new Date(Date.now() - 2 * 86_400_000).toISOString() })

  beforeEach(() => {
    window.localStorage.clear()
    estadoDeLaLista = { disponible: true, materias: [{ id: 1, nombre: 'Historia', fechaExamen: null, temas: 3 }, { id: 2, nombre: 'Biología', fechaExamen: null, temas: 3 }], archivadas: [] }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        json: async () =>
          String(url).includes('/api/student/repaso') ? { preguntas: [] } : String(url).includes('materias-progreso') ? { materias: [resumenDe(1), resumenDe(2)] } : estadoDeLaLista,
      })),
    )
  })
  afterEach(() => {
    viewer.id = null
    window.localStorage.clear()
  })

  function sembrar(viewerId: string, materiaId: number) {
    const config = { subject: `autodidacta-${materiaId}`, subjectName: 'Materia', topics: [], mode: 'practico', questionCount: 5, autodidacta: { programId: materiaId, tipo: 'practica' } } as unknown as QuizConfig
    const b = armarBorrador({ config, questions: cinco, answers: cinco.slice(0, 2).map((q) => respuesta(q.id)), currentIndex: 2, startedAt: null }, { ahora: new Date() })!
    window.localStorage.setItem(claveDeBorrador(viewerId, `materia-${materiaId}`), serializarBorrador(b))
  }

  it('antes de saber quién mira, «Practicar hoy» en las dos; con el viewerId y un borrador de la 1, «Seguir donde estaba» solo en la 1', async () => {
    sesion.rol = 'ALUMNO'
    sembrar('u-1', 1)
    const { rerender } = render(<Pagina />)
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Practicar hoy/ })).toHaveLength(2))
    expect(screen.queryByRole('link', { name: /^Seguir donde estaba/ })).toBeNull()

    viewer.id = 'u-1'
    rerender(<Pagina />)
    const seguir = await screen.findByRole('link', { name: 'Seguir donde estaba: Historia (2 de 5 respondidas)' })
    expect(seguir.getAttribute('href')).toBe('/autodidacta/1')
    expect(screen.getAllByRole('link', { name: /^Practicar hoy/ })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Practicar hoy: Biología' })).toBeTruthy()
  })

  it('sin sesión o con sesión de docente, y con un borrador, la tarjeta dice «Practicar hoy», no «Seguir»', async () => {
    viewer.id = 'u-1'
    sembrar('u-1', 1)
    for (const rol of [null, 'DOCENTE']) {
      sesion.rol = rol
      render(<Pagina />)
      await waitFor(() => expect(screen.getAllByRole('link', { name: /^Practicar hoy/ })).toHaveLength(2))
      expect(screen.queryByRole('link', { name: /^Seguir donde estaba/ })).toBeNull()
      cleanup()
    }
  })

  it('el primer render, antes de montar, no muestra «Seguir» aunque ya se sepa quién mira', () => {
    sesion.rol = 'ALUMNO'
    viewer.id = 'u-1'
    sembrar('u-1', 1)
    const resumen = [resumenDe(1), resumenDe(2)] as never
    const html = renderToString(<Pagina inicial={{ estado: estadoDeLaLista as never, resumen }} />)
    expect(html).toContain('Historia')
    expect(html).not.toContain('Seguir donde estaba')
  })

  it('el borrador de otra persona no cuenta, ni para un docente en vista previa', async () => {
    sesion.rol = 'ALUMNO'
    sembrar('otra-persona', 1)
    viewer.id = 'u-1'
    render(<Pagina />)
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Practicar hoy/ })).toHaveLength(2))
    cleanup()
    sembrar('u-1', 1)
    sesion.rol = 'DOCENTE'
    render(<Pagina />)
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Practicar hoy/ })).toHaveLength(2))
    expect(screen.queryByRole('link', { name: /^Seguir donde estaba/ })).toBeNull()
  })
})

describe('/autodidacta · CQ2 · el tope de 5 materias', () => {
  it('con 5 que cuentan, la lista dice el texto en una nota y no ofrece «Agregar otra materia»', async () => {
    render(<Pagina inicial={{ estado: estadoDeLaLista as never, puedeAgregar: false }} />)
    const nota = await screen.findByRole('note')
    expect(nota.textContent).toBe(AUTODIDACTA.topeDeMaterias)
    expect(nota.className).toContain('min-h-11')
    expect(screen.queryByRole('button', { name: 'Agregar otra materia' })).toBeNull()
  })
  it('con menos de 5 (o sin saberlo), el botón de siempre y ninguna nota', async () => {
    render(<Pagina inicial={{ estado: estadoDeLaLista as never, puedeAgregar: true }} />)
    expect(await screen.findByRole('button', { name: 'Agregar otra materia' })).toBeTruthy()
    expect(screen.queryByText(AUTODIDACTA.topeDeMaterias)).toBeNull()
  })
  it('C478: con el tope alcanzado el subtítulo no pide subir otro programa', async () => {
    render(<Pagina inicial={{ estado: estadoDeLaLista as never, puedeAgregar: false }} />)
    await screen.findByRole('note')
    expect(screen.queryByText(AUTODIDACTA.entradaDetalle)).toBeNull()
    cleanup()
    render(<Pagina inicial={{ estado: estadoDeLaLista as never, puedeAgregar: true }} />)
    // L58 (C695): con materias, la frase de subir aparece recién al agregar otra.
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar otra materia' }))
    expect(screen.getByText(AUTODIDACTA.entradaDetalle)).toBeTruthy()
  })
  it('CQ7c: el texto del tope dice que no se pueden borrar y que las archivadas cuentan', () => {
    expect(AUTODIDACTA.topeDeMaterias).toBe('Llegaste a 5 materias, el máximo por cuenta, y las archivadas también cuentan. Por ahora no se pueden borrar: seguí con las que tenés.')
  })
  it('COM9c: con más materias que el tope dice «7 materias», sin «de 5»', () => {
    expect(AUTODIDACTA.contadorDeMaterias(7)).toBe('7 materias')
    expect(AUTODIDACTA.contadorDeMaterias(5)).toBe('5 de 5 materias')
  })
  it('CQ7c: «N de 5 materias» aparece desde la 4.ª y cuenta las archivadas; con 3 no aparece', async () => {
    const m = (id: number) => ({ id, nombre: `M${id}`, fechaExamen: null, temas: 3 })
    estadoDeLaLista = { disponible: true, materias: [m(1), m(2), m(3)], archivadas: [m(4)] }
    render(<Pagina inicial={{ estado: estadoDeLaLista as never }} />)
    expect((await screen.findByText(AUTODIDACTA.contadorDeMaterias(4))).textContent).toBe('4 de 5 materias')
    cleanup()
    estadoDeLaLista = { disponible: true, materias: [m(1), m(2), m(3)], archivadas: [] }
    render(<Pagina inicial={{ estado: estadoDeLaLista as never }} />)
    await screen.findByText('M1')
    expect(screen.queryByText(/ de 5 materias/)).toBeNull()
  })
  it('el 409 del servidor se lee en el anuncio de errores del formulario', async () => {
    render(<Pagina inicial={{ estado: estadoDeLaLista as never }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar otra materia' }))
    fireEvent.click(await screen.findByRole('button', { name: AUTODIDACTA.escribirTemas.boton }))
    fireEvent.change(await screen.findByLabelText(AUTODIDACTA.escribirTemas.etiqueta), { target: { value: 'Tema uno\nTema dos' } })
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.escribirTemas.usar }))
    await screen.findByText(AUTODIDACTA.escribirTemas.anotamos(1, 2))
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.nombre), { target: { value: 'Física' } })
    fireEvent.change(screen.getByLabelText(AUTODIDACTA.fechaExamen), { target: { value: limitesDeLaFechaDeExamen().min } })
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 409, json: async () => ({ error: AUTODIDACTA.topeDeMaterias, tope: true }) })))
    const crear = screen.getByRole('button', { name: AUTODIDACTA.crear }) as HTMLButtonElement
    await waitFor(() => expect(crear.disabled).toBe(false))
    fireEvent.click(crear)
    const alerta = await waitFor(() => screen.getByRole('alert'))
    expect(alerta.textContent).toContain(AUTODIDACTA.topeDeMaterias)
  })
})

describe('/autodidacta · L13.1-a · «Poné la fecha» en la materia sin fecha', () => {
  const enlace = () => screen.queryByRole('link', { name: 'Poné la fecha y te armamos el plan: Historia' })
  it('la alumna lo ve y va a la tarjeta de la materia', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    await screen.findByText('Historia')
    expect(enlace()?.getAttribute('href')).toBe('/autodidacta/1#fecha-del-examen')
  })
  it('el docente en vista previa no', async () => {
    sesion.rol = 'DOCENTE'
    render(<Pagina />)
    await screen.findByText('Historia')
    expect(enlace()).toBeNull()
  })
})

describe('L30-a · C463 · la lista vacía: el código va después del formulario', () => {
  const enlace = () => screen.getByRole('link', { name: AUTODIDACTA.tengoCodigo })
  const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  it('sin materias, el formulario va primero y el enlace después', async () => {
    sesion.rol = 'ALUMNO'
    estadoDeLaLista = { disponible: true, materias: [], archivadas: [] }
    render(<Pagina />)
    const nombre = await screen.findByLabelText(AUTODIDACTA.nombre)
    expect(antes(nombre, enlace())).toBe(true)
    expect(screen.getAllByRole('link', { name: AUTODIDACTA.tengoCodigo })).toHaveLength(1)
  })
  it('con materias, sigue al pie de la lista, antes de «Agregar otra materia»', async () => {
    sesion.rol = 'ALUMNO'
    render(<Pagina />)
    await screen.findByText('Historia')
    expect(antes(enlace(), screen.getByRole('button', { name: AUTODIDACTA.lista.agregarOtra }))).toBe(true)
  })
})
