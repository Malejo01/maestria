import { textoDeConsulta } from '@/tests/ayudas/texto-de-consulta'
import { describe, expect, it, vi } from 'vitest'

/** EQB34.3 · Los temas: sin las respuestas sin calificar y, para la particular, con las tareas sueltas. */
const m = vi.hoisted(() => ({ consultas: [] as string[] }))

type Respuesta = { user_id: string; tema: string; bien: boolean | null; suelta?: boolean; diagnostico?: boolean }
const de = (n: number, r: Respuesta) => Array.from({ length: n }, () => r)
const RESPUESTAS: Respuesta[] = [
  // La invitada: 3 bien y 1 corta sin calificar.
  ...de(3, { user_id: 'guest_1', tema: 'Rectas', bien: true }),
  { user_id: 'guest_1', tema: 'Rectas', bien: null },
  // 2 bien y 1 pendiente: no llega al mínimo de calificadas.
  ...de(2, { user_id: 'guest_1', tema: 'Pendiente', bien: true }),
  { user_id: 'guest_1', tema: 'Pendiente', bien: null },
  // Solo en una tarea suelta.
  ...de(2, { user_id: 'ana', tema: 'Gramática', bien: true, suelta: true }),
  ...de(3, { user_id: 'ana', tema: 'Gramática', bien: false, suelta: true }),
  // Diagnóstico suelto: no suma a los temas con sueltas.
  ...de(3, { user_id: 'ana', tema: 'Ortografía', bien: false, suelta: true, diagnostico: true }),
]

function agrupar(filas: (Respuesta & { clave: Record<string, unknown> })[], calificadas: boolean) {
  const grupos = new Map<string, Record<string, unknown> & { total: number; correct: number; usuarios: Set<string> }>()
  for (const f of filas) {
    if (calificadas && f.bien === null) continue
    const k = JSON.stringify([f.clave, f.tema])
    const g = grupos.get(k) ?? { ...f.clave, topic_name: f.tema, total: 0, correct: 0, usuarios: new Set<string>() }
    g.total += 1
    if (f.bien) g.correct += 1
    g.usuarios.add(f.user_id)
    grupos.set(k, g)
  }
  return [...grupos.values()].map(({ usuarios, ...g }) => ({ ...g, student_count: usuarios.size }))
}

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'monica', email: 'm@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 4, name: 'Lengua', subject_name: 'Lengua', nivel: 'Secundario', grado: '1' })),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: vi.fn(async () => []) }))
vi.mock('@/lib/practica-extra-server', () => ({ practicasExtraDelGrupo: vi.fn(async () => new Map()) }))
vi.mock('@/lib/destinatarios-server', () => ({
  tareasConLista: vi.fn(async () => []),
  conDestinatarios: vi.fn(async (filas: Record<string, unknown>[]) => filas),
}))
vi.mock('@/lib/db', () => ({
  sql: (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = textoDeConsulta(strings, valores)
    m.consultas.push(texto)
    const calificadas = texto.includes('ans.is_correct IS NOT NULL')
    if (texto.includes('GROUP BY v.con_sueltas, ans.topic_name')) {
      return Promise.resolve(
        agrupar(
          [false, true].flatMap((con_sueltas) =>
            RESPUESTAS.filter((r) => !r.suelta || (con_sueltas && !r.diagnostico)).map((r) => ({ ...r, clave: { con_sueltas } })),
          ),
          calificadas,
        ),
      )
    }
    if (texto.includes('GROUP BY att.user_id, ans.topic_name')) {
      return Promise.resolve(agrupar(RESPUESTAS.map((r) => ({ ...r, clave: { user_id: r.user_id } })), calificadas))
    }
    if (texto.includes('FROM classroom_members m')) {
      return Promise.resolve([
        { member_id: 1, user_id: 'guest_1', display_name: 'Invitada', attempt_count: 1 },
        { member_id: 2, user_id: 'ana', display_name: 'Ana', attempt_count: 0 },
      ])
    }
    return Promise.resolve([])
  },
}))

import { GET } from './route'
import { informeConSueltas } from '@/components/docente/grupo/informe-con-sueltas'

const leer = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '4' }) })).json()
type Tema = { topicName: string; accuracy: number; total: number }
const resumen = (temas: Tema[]) => temas.map((t) => [t.topicName, t.total, t.accuracy])

describe('report · temas (EQB34.3)', () => {
  it('lo que espera corrección no cuenta como mal: 3 bien y 1 pendiente es 100 %', async () => {
    const { topics, students } = await leer()
    // «Pendiente» (2 calificadas) no llega al mínimo: ni 67 % ni flojo.
    expect(resumen(topics)).toEqual([['Rectas', 3, 1]])
    expect(students[0].weakTopics).toEqual([])
  })

  it('la particular suma las sueltas sin sus diagnósticos; el curso no cambia', async () => {
    m.consultas.length = 0
    const leido = await leer()
    const particular = informeConSueltas(leido)
    expect(resumen(particular.topics)).toEqual([['Gramática', 5, 0.4], ['Rectas', 3, 1]])
    expect(particular.summary!.weakTopicCount).toBe(1)
    expect(resumen(leido.topics)).toEqual([['Rectas', 3, 1]])
    expect(leido.summary.weakTopicCount).toBe(0)
    // Una sola consulta para los temas del grupo, y sin diagnósticos entre las sueltas.
    const temas = m.consultas.filter((c) => c.includes('GROUP BY v.con_sueltas, ans.topic_name'))
    expect(temas).toHaveLength(1)
    expect(temas[0]).toMatch(/v\.con_sueltas AND NOT EXISTS[\s\S]*'diagnostico'/)
  })
})
