import { NextResponse } from 'next/server'
import { ID_MAXIMO_DE_LA_BASE } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerMateriasDelDocente, leerMisAlumnos } from '@/lib/alumnos-docente-server'
import { leerModalidad } from '@/lib/modalidad-server'
import { conParticularSegunModalidad } from '@/lib/modalidad'
import { inicioDelDocente } from '@/lib/navegacion-del-docente-server'
import { revisarCurso, validarAlta } from '@/lib/agregar-alumno'
import { crearMateriaPendiente } from '@/lib/materia-pendiente-server'
import { insertarInvitacion, mismoNombreEnElCurso, tieneLa051 } from '@/lib/preparacion-server'
import type { Preparacion } from '@/lib/preparacion'
import type { Nivel } from '@/lib/types'
import { AGREGAR_ALUMNO as T, ERRORES_API } from '@/lib/textos'
import { asegurarGrupoDe, cursosAbiertosDelDocente, gruposAbiertosDe, type GrupoDeLaMateria } from '@/lib/onboarding-docente-server'
import { bloqueoParaSumarAlumno } from '@/lib/planes-server'
import { marcarHitoDespues } from '@/lib/hitos-server'

const NIVELES = ['Primario', 'Secundario', 'Superior'] as const

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/alumnos
 *
 * El listado de Mis alumnos: una fila por persona, cruzando los grupos del
 * docente, con la sugerencia y el resumen. Todo se filtra por sus grupos.
 */
export async function GET() {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  try {
    const [datos, modalidad, cursos, inicio] = await Promise.all([leerMisAlumnos(teacher.id), leerModalidad(teacher.id), cursosAbiertosDelDocente(teacher.id), inicioDelDocente()])
    // LS4: «particular» se lee con la misma regla que «Esta semana» (modalidad y, EQD5.1, perfil de inicio).
    return NextResponse.json({
      ...datos,
      // EQB28.1: la particular no elige curso.
      cursos: modalidad === 'particular' ? [] : cursos,
      alumnos: datos.alumnos.map((a) => (a.pertenencias ? { ...a, pertenencias: conParticularSegunModalidad(a.pertenencias, modalidad, inicio) } : a)),
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLeerTusAlumnosProba },
      { status: 500 },
    )
  }
}

const altaSchema = z.object({
  nombre: z.string(),
  nivel: z.string().nullish(),
  grado: z.string().nullish(),
  /** { tipo: 'existente', id } o { tipo: 'nueva', nombre }. */
  materia: z
    .union([
      z.object({ tipo: z.literal('existente'), id: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE) }),
      z.object({ tipo: z.literal('nueva'), nombre: z.string() }),
    ])
    .nullish(),
  /** Pedidos de antes de AE2: sólo la materia existente. */
  teacherProgramId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional(),
  /** EQB28.1 · El curso elegido (obligatorio si la materia tiene dos o más abiertos). */
  grupoId: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional(),
  /** EQD5.1 · «Es otro alumno con el mismo nombre»: se suma igual. */
  igual: z.boolean().optional(),
  preparacion: z
    .object({ tipo: z.string().nullish(), otro: z.string().nullish(), fecha: z.string().nullish() })
    .nullish(),
})

/**
 * POST /api/teacher/alumnos
 *   { nombre, nivel?, grado?, materia: { tipo: 'existente', id } | { tipo: 'nueva', nombre },
 *     preparacion?: { tipo, otro, fecha }, grupoId? }
 *
 * Agrega a un alumno por su nombre. El grupo de esa materia se crea detrás si
 * todavía no existe: el docente nunca ve un botón "crear aula". Con una materia
 * nueva («Otra materia», AE2), primero se crea la materia sin temario. Devuelve
 * el código del grupo, que es lo que el docente le pasa al alumno, y la materia.
 *
 * Si falla la detección de la 051 sube como 500: no se asume ni «sí» ni «no».
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  try {
    const cuerpo = altaSchema.safeParse(await req.json().catch(() => null))
    if (!cuerpo.success) {
      return NextResponse.json({ error: T.fallo }, { status: 400 })
    }

    // LS489: dos lecturas independientes (la validación del cuerpo ya pasó; las escrituras vienen después).
    const [hayLa051, materias] = await Promise.all([tieneLa051(), leerMateriasDelDocente(teacher.id)])
    const c = cuerpo.data
    const nivel = (NIVELES as readonly string[]).includes(c.nivel ?? '') ? (c.nivel as Nivel) : null
    const validado = validarAlta(
      {
        nombre: c.nombre,
        nivel,
        grado: c.grado ?? null,
        materia: c.materia ?? (c.teacherProgramId ? { tipo: 'existente', id: c.teacherProgramId } : null),
        preparacion: {
          tipo: (c.preparacion?.tipo ?? null) as Preparacion['tipo'],
          otro: c.preparacion?.otro ?? '',
          fecha: c.preparacion?.fecha ?? null,
        },
      },
      { materias, hayLa051 },
    )
    if (!validado.ok) {
      const primero = Object.values(validado.errores)[0] ?? T.fallo
      return NextResponse.json({ error: primero, errores: validado.errores }, { status: 400 })
    }
    const { datos } = validado

    // EQB28.1: con dos o más cursos abiertos lo elige la docente; el id del cliente sólo vale si es un curso suyo, abierto y de esa materia.
    let elegido: GrupoDeLaMateria | null = null
    let unico: GrupoDeLaMateria | null = null
    const pedido = c.grupoId ?? null
    if (datos.materia.tipo === 'existente' || pedido !== null) {
      const abiertos = datos.materia.tipo === 'existente' ? await gruposAbiertosDe(teacher.id, datos.materia.id) : []
      const curso = revisarCurso(abiertos, pedido)
      // La particular no elige: sigue yendo a su grupo de siempre.
      if (!curso.ok && (pedido !== null || (await leerModalidad(teacher.id)) !== 'particular')) {
        return NextResponse.json({ error: curso.error, errores: { curso: curso.error } }, { status: 400 })
      }
      elegido = curso.ok ? (abiertos.find((g) => g.id === curso.id) ?? null) : null
      unico = abiertos.length === 1 ? abiertos[0] : null
    }

    // EQD5.1: con ese nombre ya en el curso se pregunta (puede ser un reintento sin respuesta, o un homónimo).
    const repetido = (curso: GrupoDeLaMateria, materiaId: number, mismos: { invitaciones: number[] }) =>
      NextResponse.json(
        { error: T.repetido.pregunta(datos.nombre), codigo: 'yaEsta', grupo: curso, materiaId, materiaNueva: datos.materia.tipo === 'nueva', invitacionId: mismos.invitaciones[0] ?? null },
        { status: 409 },
      )
    // Antes del cupo: el primer envío pudo ocupar el último lugar, y reintentarlo no es sumar uno más.
    const conocido = elegido ?? unico
    if (!c.igual && conocido && datos.materia.tipo === 'existente') {
      const mismos = await mismoNombreEnElCurso(teacher.id, conocido.id, datos.nombre)
      if (mismos.invitaciones.length > 0 || mismos.esMiembro) return repetido(conocido, datos.materia.id, mismos)
    }

    // El alumno que supera el cupo no entra: se frena acá y la UI muestra la
    // pantalla de límite (lib/planes.ts). Antes de crear nada.
    const bloqueo = await bloqueoParaSumarAlumno(teacher.id, teacher.email)
    if (bloqueo) return bloqueo

    let materiaId: number
    if (datos.materia.tipo === 'nueva') {
      const creada = await crearMateriaPendiente(teacher.id, datos.materia)
      if (!creada.ok) return NextResponse.json({ error: T.errores.materia }, { status: 400 })
      materiaId = creada.id
      marcarHitoDespues(teacher.id, 'primera_materia') // AW1
    } else {
      materiaId = datos.materia.id
    }

    const grupo = elegido ?? (await asegurarGrupoDe(teacher.id, materiaId))
    if (!grupo) {
      return NextResponse.json({ error: ERRORES_API.esaMateriaNoEsTuyaO }, { status: 404 })
    }

    const mismos = await mismoNombreEnElCurso(teacher.id, grupo.id, datos.nombre)
    if (!c.igual && (mismos.invitaciones.length > 0 || mismos.esMiembro)) return repetido(grupo, materiaId, mismos)
    const invitacionId = await insertarInvitacion(grupo.id, datos.nombre, '', datos.preparacion, mismos.invitaciones)
    // Otro pedido la creó mientras tanto.
    if (invitacionId === null) return repetido(grupo, materiaId, await mismoNombreEnElCurso(teacher.id, grupo.id, datos.nombre))
    marcarHitoDespues(teacher.id, 'primer_alumno', { deGrupo: grupo.id }) // AW1
    return NextResponse.json({ invitacionId, grupo, materiaId, materiaNueva: datos.materia.tipo === 'nueva' })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosAgregarAlAlumnoProba },
      { status: 500 },
    )
  }
}
