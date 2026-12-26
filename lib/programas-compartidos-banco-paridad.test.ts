/**
 * L9-5 · El banco del programa y la práctica directa de la invitada del portal, ¿piden lo mismo? Para el mismo programa y año se captura
 * lo que cada camino le da a `generateQuiz` (simulado: ningún test llama a un modelo), que pasa `nivel`, `grado` y `materia` sin tocarlos
 * a `buildEducationSystemPrompt` (lib/education-context.ts).
 *
 * LA CARRERA es la única diferencia aceptada (C316): el banco pasa la del programa y `acotarPedidoDelInvitado` pasa '' (del navegador no
 * llega texto libre al prompt). Igualarla cambia el prompt de cada invitada del portal, así que primero se mide: queda para otra tanda.
 *
 * EL GRADO HOY NO COINCIDE y NO es una diferencia aceptada: ver el `it.fails` de abajo.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ generateQuiz: vi.fn(), leerMateriaPersonal: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn(), portalDisponible: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ leerMateriaPersonal: h.leerMateriaPersonal }))
vi.mock('@/lib/quiz-generation', async (original) => ({ ...(await original<typeof import('@/lib/quiz-generation')>()), generateQuiz: h.generateQuiz }))

import { nivelDeLaMateria } from '@/lib/autodidacta'
import { buildEducationSystemPrompt, resolverNivelYGrado } from '@/lib/education-context'
import { grupoDeLaMateriaDelPortal } from '@/lib/portal-materia-server'
import { acotarPedidoDelInvitado, permisoDePracticaDelInvitado } from '@/lib/practica-invitado'
import { nombreDeLaMateriaDelPrograma } from '@/lib/preparar-programa'
import { generarTemaConIA, seleccionarTemas, type ContextoDelLote, type ProgramaDelLote } from '@/lib/programas-compartidos-banco-server'
import { resolveQuizRequest, type QuizRequestParams } from '@/lib/quiz-generation'
import { PROGRAMAS } from '../qa-fixtures/programas-terciario/programas.mjs'

// Programa ficticio de qa-fixtures: «Didáctica de la Matemática», segundo año.
const FICTICIO = PROGRAMAS[0]
const TEMARIO = FICTICIO.unidades.map((u: { titulo: string; temas: string[] }, i: number) => ({
  id: `u-${i + 1}`,
  name: u.titulo,
  topics: u.temas.map((name, j) => ({ id: `u-${i + 1}-t-${j + 1}`, name })),
}))
const PROGRAMA: ProgramaDelLote = { id: 7, slug: 'ficticio', nombre: FICTICIO.materia, carrera: FICTICIO.carrera, nivel: 'Superior', anio: 2, institucionId: 3, temario: TEMARIO }

async function pedidoDelBanco(): Promise<QuizRequestParams> {
  const ctx: ContextoDelLote = { señal: new AbortController().signal, cobrar: () => 0, modeloDeGeneracion: 'simulado', modeloDelVerificador: 'simulado' }
  await generarTemaConIA({ programa: PROGRAMA, tema: seleccionarTemas(TEMARIO, 1)[0], cantidad: 5, previas: [], ctx })
  return h.generateQuiz.mock.calls[0][0]
}

/** El mismo recorrido que hace `app/api/generate-quiz/route.ts` con una invitada dueña de una materia del portal. */
async function pedidoDeLaInvitada(): Promise<QuizRequestParams> {
  // Lo que guarda `crearMateriaDelPrograma` y devuelve `leerMateriaPersonal`: el nivel del programa (el año no se guarda en `grado`).
  h.leerMateriaPersonal.mockResolvedValue({ nombre: nombreDeLaMateriaDelPrograma(PROGRAMA.nombre), nivel: nivelDeLaMateria(PROGRAMA.nivel), unidades: TEMARIO })
  const grupo = await grupoDeLaMateriaDelPortal('invitada-ficticia', 42)
  const pedido = resolveQuizRequest({ subject: PROGRAMA.nombre, topics: [TEMARIO[0].topics[0]], mode: 'practico', teacherProgramId: 42 })
  if (!grupo || !pedido.ok) throw new Error('no se pudo armar el pedido de la invitada')
  const permiso = permisoDePracticaDelInvitado({ teacherProgramId: 42, topics: pedido.params.topics }, [grupo])
  if (!permiso.permitida) throw new Error(permiso.motivo)
  return acotarPedidoDelInvitado(pedido.params, permiso)
}

const prompt = (p: QuizRequestParams, grado = p.grado) => buildEducationSystemPrompt({ nivel: p.nivel, grado, materia: p.subject, difficulty: p.difficulty })

describe('paridad entre el banco del programa y la práctica directa de la invitada (L9-5)', () => {
  let banco: QuizRequestParams
  let invitada: QuizRequestParams
  beforeAll(async () => {
    h.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
    banco = await pedidoDelBanco()
    invitada = await pedidoDeLaInvitada()
  })

  it('mismo nivel, misma materia y misma dificultad', () => {
    expect(resolverNivelYGrado(invitada).nivel).toBe(resolverNivelYGrado(banco).nivel)
    expect(invitada.subject).toBe(banco.subject)
    expect(invitada.difficulty).toBe(banco.difficulty)
  })

  it('la carrera es la única diferencia aceptada (C316)', () => {
    expect(banco.carrera).toBe(FICTICIO.carrera)
    expect(invitada.carrera).toBe('')
  })

  // DIFERENCIA ENCONTRADA, pendiente de decisión de Mauro (arreglarla cambia las preguntas que se generan):
  // el banco pasa `grado: String(programa.anio)` y el prompt dice «Superior (2)»; `grupoDeLaMateriaDelPortal` devuelve `grado: null`
  // y el prompt de la invitada dice «Superior (Nivel Terciario / Universitario)». Cuando se iguale, este `it.fails` se pone en rojo:
  // pasarlo a `it` y borrar el test que sigue.
  it.fails('mismo grado resuelto y mismo prompt del sistema', () => {
    expect(resolverNivelYGrado(invitada).grado).toBe(resolverNivelYGrado(banco).grado)
    expect(prompt(invitada)).toBe(prompt(banco))
  })

  it('hoy difieren solo en el grado: con el mismo grado el prompt del sistema es idéntico', () => {
    expect(banco.grado).toBe('2')
    expect(invitada.grado).toBeUndefined()
    expect(prompt(banco)).toContain('Superior (2)')
    expect(prompt(invitada)).toContain('Superior (Nivel Terciario / Universitario)')
    expect(prompt(invitada, banco.grado)).toBe(prompt(banco))
  })
})
