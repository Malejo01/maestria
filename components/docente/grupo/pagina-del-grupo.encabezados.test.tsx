// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'
import { ONBOARDING_DOCENTE, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { mensajeRecordatorio, linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { olvidarLecturas } from '@/lib/pedir-json'

/** EQB25.1 · Con «Quién hizo» primero: encabezados sin saltos, sin doble padding en celular y el link con la tarea nombrada. Datos ficticios. */
let consulta = ''
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(consulta),
}))
vi.mock('@/components/docente/armar-diagnostico', () => ({ ArmarDiagnostico: () => null }))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('@/components/docente/entro-de-nuevo', () => ({ EntroDeNuevo: () => null }))
vi.mock('@/components/share-quiz-dialog', () => ({ ShareQuizDialog: () => null }))
vi.mock('./reportes-del-grupo', () => ({ ReportesDelGrupo: () => null }))
vi.mock('./aviso-de-invitados', () => ({ AvisoDeInvitados: () => null }))
vi.mock('./practica-de-invitados', () => ({ PracticaDeInvitados: () => null }))
vi.mock('./mandar-tarea-al-grupo', () => ({ MandarTareaAlGrupo: () => null }))
vi.mock('./rindiendo-ahora', () => ({ RindiendoAhora: () => null }))
vi.mock('./en-vivo', () => ({ EnVivo: () => null }))
vi.mock('./diagnosticos-del-grupo', () => ({
  DiagnosticosDelGrupo: () => null,
  useDiagnosticosDelGrupo: () => ({ datos: null, leer: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  olvidarLecturas()
  consulta = ''
})

const grupo: GrupoDeLaPagina = { id: 4, nombre: 'Física de Prueba', codigo: 'ABC123', estado: 'open', materiaId: 1, materia: 'Física', nivel: 'Secundario', grado: '4to Año' }
const tarea = { id: 9, title: 'Tarea de prueba', questionCount: 5, opensAt: null, dueAt: null, maxAttempts: null, submittedCount: 0, pendingCount: 1, attemptCount: 0, averageScore: null }
const alumno = (memberId: number, nombre: string) => ({ memberId, userId: `u${memberId}`, nombre, verificado: false, intentos: 0, mejor: null, promedio: null, ultimo: null })

function simularRed(modalidad: string, alumnos: unknown[], extra: object = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url === '/api/teacher/plan') return new Response(JSON.stringify({ plan: { modalidad }, renovar: null }))
      if (url === '/api/teacher/classrooms') return new Response(JSON.stringify({ classrooms: [] }))
      if (url.includes('/quien-falta')) return new Response(JSON.stringify({ tareas: [] }))
      if (url.includes('/assignments/9')) return new Response(JSON.stringify({ alumnos, invitados: [] }))
      return new Response(JSON.stringify({ students: [], topics: [], assignments: [{ ...tarea, ...extra }], summary: { studentCount: 1, groupAverage: null, inactiveCount: 0 } }))
    }),
  )
}

const dibujar = () => render(<PaginaDelGrupo grupo={grupo} pestana="tareas" nuevo={false} />)
const niveles = (c: HTMLElement) => [...c.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1]))
const saltos = (n: number[]) => n.filter((v, i) => i > 0 && v > n[i - 1] + 1)
const enlaceDelLink = () => screen.findByRole('link', { name: new RegExp(ONBOARDING_DOCENTE.link.whatsApp) })

describe('PaginaDelGrupo — encabezados con `?tarea=` (EQB25.1)', () => {
  it.each([
    ['particular', 1],
    ['curso', 1],
    ['particular', 2],
  ])('%s con %i destinatario(s): h1, después h2, sin saltos', async (modalidad, cuantos) => {
    consulta = 'pestaña=tareas&tarea=9'
    simularRed(modalidad, [alumno(1, 'Julia Prueba'), alumno(2, 'Bruno Prueba')].slice(0, cuantos))
    const { container } = dibujar()
    const titulo = await screen.findByRole('heading', { name: PAGINA_DEL_GRUPO.tareas.planilla.titulo(tarea.title) })
    await screen.findByText(/\/aula\/ABC123/)
    expect(titulo.tagName).toBe('H2')
    expect(niveles(container).slice(0, 2)).toEqual([1, 2])
    await waitFor(() => expect(saltos(niveles(container))).toEqual([]))
  })

  it('el panel no suma su borde en celular, y su padding se compensa con el margen (EQB26.1)', async () => {
    consulta = 'pestaña=tareas&tarea=9'
    simularRed('particular', [alumno(1, 'Julia Prueba')])
    const { container } = dibujar()
    await enlaceDelLink()
    const panel = container.querySelector('[data-hueco-de-quien-hizo] [role="region"]')!
    expect(panel.className).toContain('max-sm:-mx-2 max-sm:border-0 max-sm:p-2')
    expect(panel.className).toContain('max-sm:border-0')
  })

  it.each([
    ['del grupo', {}],
    ['para un solo alumno', { individual: true, destinatario: 'Julia Prueba' }],
  ])('tarea %s: «Mandarle el link» lleva el mismo mensaje que «Recordarle»', async (_, extra) => {
    consulta = 'pestaña=tareas&tarea=9'
    simularRed('particular', [alumno(1, 'Julia Prueba')], extra)
    dibujar()
    const esperado = mensajeRecordatorio({ nombre: 'Julia Prueba', tarea: tarea.title, hasta: null, link: `${window.location.origin}/aula/ABC123` })
    expect(esperado).toContain(tarea.title)
    expect((await enlaceDelLink()).getAttribute('href')).toBe(linkDeWhatsAppA(esperado, null))
  })
})
