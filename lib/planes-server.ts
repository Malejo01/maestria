import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { contarAlumnosDelDocente } from '@/lib/alumnos-docente-server'
import { normalizarNombre } from '@/lib/alumnos-docente'
import { captureRouteFailure } from '@/lib/observability'
import { lugaresDelDocente, lugaresPorGrupoDelDocente } from '@/lib/alumnos-docente-server'
import { normalizarModalidad, usaCursos } from '@/lib/modalidad'
import { avisarMuroAlDocente } from '@/lib/avisos-guardados-server'
import { pagoVencido } from '@/lib/pagos'
import { fechaCompletaAR } from '@/lib/fecha-ar'
import type { CursoDelPedido } from '@/lib/plan-del-curso'
import { cursosSinPlan, esDeUnCursoSinPlan } from '@/lib/plan-del-curso-server'
import {
  alumnosMaximosPorCurso,
  cuestionariosDelMes,
  decidirIngresoPorCodigo,
  practicasExtraPorAlumnoMes,
  puedeCrearCurso,
  cupoDeCursosAula,
  permiteImprimirYMoodle,
  permiteIndividual,
  tipoDePlan,
  type LugaresPorTipo,
  type TipoDePlan,
  DIAS_VENTANA_GRATIS,
  sumarDias,
  diasDePrueba,
  cuerpoDeBloqueo,
  cuestionariosGratisPorMes,
  cupoGratis,
  cupoVigente,
  diasRestantes,
  esDocenteNuevo,
  estadoDelPlan,
  normalizarNivel,
  puedeGenerar,
  puedeSumarAlumno,
  terminoElPeriodo,
  venceElEfectivo,
  type CuerpoDeBloqueo,
  type DatosDelPlan,
  type EstadoPlan,
  type NivelPlan,
  type ResumenDelPlan,
} from '@/lib/planes'

/**
 * La lectura y la escritura del plan del docente. Las decisiones viven en
 * lib/planes.ts; acá sólo se buscan los datos y se arman las respuestas.
 *
 * Cada lectura respeta la válvula: si la consulta falla —la 026 no corrió, la
 * base no responde— el docente es `exento`. Se avisa a Sentry, pero el docente
 * no se entera: el producto no se cierra por un dato que falta.
 */

type Fila = Record<string, unknown>

interface PlanLeido {
  datos: DatosDelPlan
  /** false si las columnas de la 026 no existen (o la consulta falló). */
  columnasPresentes: boolean
  /** `users.created_at`, para el texto del aviso de bienvenida (H3). */
  creadoEl: unknown
  /** B2: `users.fundadora_desde` (null sin la 037). */
  fundadoraDesde: unknown
}

/**
 * B1 · Las columnas de la 037, con su válvula: si no existen (42703), todo
 * sigue como antes de la ronda T (particular, sin cursos Aula, sin marca).
 */
async function leerFilaDelPlan(userId: string): Promise<Fila | undefined> {
  try {
    const filas = (await sql`
      SELECT plan_nivel, plan_vence_el, prueba_iniciada_el, created_at, plan_tipo, aula_cursos, fundadora_desde,
             -- AC1: la 050. Con to_jsonb, sin la columna viene NULL (la válvula).
             to_jsonb(users) ->> 'modalidad' AS modalidad
      FROM users WHERE id = ${userId} LIMIT 1
    `) as Fila[]
    return filas[0]
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') throw error
    const filas = (await sql`
      SELECT plan_nivel, plan_vence_el, prueba_iniciada_el, created_at FROM users WHERE id = ${userId} LIMIT 1
    `) as Fila[]
    return filas[0]
  }
}

/** L40-c: de qué curso habla el pedido. La función es para cuando leerlo cuesta (el cuerpo del pedido). */
export type Curso = CursoDelPedido | (() => Promise<CursoDelPedido | null>)

/** L40-c (H4): ¿lo que el plan iba a frenar es de un curso del instituto? Solo se llama cuando iba a frenar (son unas 3 consultas). */
async function esDelCurso(teacherId: string, curso: Curso | undefined, ahora: Date = new Date()): Promise<boolean> {
  if (!curso) return false
  try {
    const pedido = typeof curso === 'function' ? await curso() : curso
    return pedido ? await esDeUnCursoSinPlan(teacherId, pedido, ahora) : false
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'esDelCurso' })
    return false
  }
}

/**
 * Lee el plan. Los alumnos se cuentan sólo cuando deciden algo —la prueba o el
 * plan ya terminaron, y entonces es gratis o solo lectura— o cuando quien
 * llama los necesita igual (`contarSiempre`): así generar con un plan vigente
 * sigue siendo una sola consulta.
 */
async function leerPlan(
  userId: string,
  email: string | null,
  ahora: Date,
  { contarSiempre = false }: { contarSiempre?: boolean } = {},
): Promise<PlanLeido> {
  const esExento = isAdminEmail(email)
  const vacio: PlanLeido = {
    datos: { nivel: undefined, venceEl: null, pruebaIniciadaEl: null, esExento, ahora, alumnosActuales: 0 },
    columnasPresentes: false,
    creadoEl: null,
    fundadoraDesde: null,
  }
  if (esExento) return vacio
  try {
    const fila = await leerFilaDelPlan(userId)
    if (!fila) return vacio
    const datos: DatosDelPlan = {
      nivel: fila.plan_nivel,
      venceEl: fila.plan_vence_el as string | null,
      pruebaIniciadaEl: fila.prueba_iniciada_el as string | null,
      esExento,
      ahora,
      alumnosActuales: 0,
      tipo: fila.plan_tipo,
      aulaCursos: fila.aula_cursos,
      modalidad: normalizarModalidad(fila.modalidad),
    }
    if (normalizarNivel(datos.nivel) !== null && (contarSiempre || terminoElPeriodo(datos))) {
      const lugares = await lugaresSinRomper(userId)
      datos.alumnosActuales = lugares.total
      // B1: el gratis se decide por tipo de lugar (2 particulares + 1 curso).
      if (lugares.porTipo) datos.lugares = lugares.porTipo
    }
    return { datos, columnasPresentes: true, creadoEl: fila.created_at, fundadoraDesde: fila.fundadora_desde ?? null }
  } catch (error) {
    // 42703 = columna inexistente: la 026 todavía no corrió en esta base. Es
    // el estado esperado hasta que Mauro la corra, no un incidente.
    if ((error as { code?: string })?.code !== '42703') {
      captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'leerPlan' })
    }
    return vacio
  }
}

export interface TuPlan {
  estado: EstadoPlan
  /** El nivel guardado; null si es exento. */
  nivel: number | null
  tipo: TipoDePlan
  /** ISO. En el gratis y en el exento, null. */
  venceEl: string | null
  diasRestantes: number | null
  /** Hay un pago que Mercado Pago ya conoce y todavía no se acreditó: `PAGAR.enRevision`. */
  pagoEnRevision: boolean
}

/** L59 (K14) · Lo de «Tu plan» en Mi cuenta. El email se lee de la cuenta. */
export async function tuPlan(userId: string, ahora: Date = new Date()): Promise<TuPlan> {
  const resumen = await resumenDelPlan(userId, await emailDeUsuario(userId), ahora)
  const { estado, nivel, tipo, venceEl, diasRestantes } = resumen
  return { estado, nivel, tipo, venceEl, diasRestantes, pagoEnRevision: await hayPagoEnRevision(userId, ahora) }
}

/**
 * Sin `mp_payment_id` ni `revisar` es un checkout abandonado (o sin pagar): no hay nada en revisión. L62: tampoco un cupón en
 * efectivo sin pagar. Alcanza con una fila: el orden trae primero la de `revisar` (no vence) y después la más nueva.
 */
async function hayPagoEnRevision(userId: string, ahora: Date): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT estado, creado_el, detalle ->> 'revisar' AS revisar FROM pagos
      WHERE user_id = ${userId} AND estado = 'pendiente' AND (mp_payment_id IS NOT NULL OR detalle ->> 'revisar' IS NOT NULL)
        AND (detalle ->> 'revisar' IS NOT NULL OR detalle ->> 'statusDetail' IS DISTINCT FROM 'pending_waiting_payment')
      ORDER BY (detalle ->> 'revisar' IS NOT NULL) DESC, creado_el DESC
      LIMIT 1
    `) as Fila[]
    return filas.some((f) => !pagoVencido({ estado: 'pendiente', creadoEl: f.creado_el as string, revisar: f.revisar }, ahora))
  } catch (error) {
    // 42P01: todavía no hay tabla de pagos.
    if ((error as { code?: string })?.code !== '42P01') captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'pagoEnRevision' })
    return false
  }
}

/** Todo lo que la UI necesita del plan del docente, alumnos contados incluidos. */
export async function resumenDelPlan(
  teacherId: string,
  email: string | null,
  ahora: Date = new Date(),
  curso?: Curso,
): Promise<ResumenDelPlan> {
  const { datos, columnasPresentes, creadoEl, fundadoraDesde } = await leerPlan(teacherId, email, ahora, { contarSiempre: true })
  const estado = estadoDelPlan(datos)
  const tope = cuestionariosDelMes(tipoDePlan(datos.tipo), estado)
  // L40-c: en un curso del instituto no hay ni vencido ni tope; se responde como exento.
  if ((estado === 'vencido' || tope !== null) && (await esDelCurso(teacherId, curso, ahora))) {
    return armarResumen({ ...datos, esExento: true }, 'exento', null, columnasPresentes, creadoEl)
  }
  const cuestionarios = tope !== null ? await contarCuestionariosEnVentana(teacherId) : null
  const vuelveEl = tope !== null && cuestionarios !== null && cuestionarios >= tope ? await cuandoSeLibera(teacherId, cuestionarios - tope) : null
  return { ...armarResumen(datos, estado, cuestionarios, columnasPresentes, creadoEl, fundadoraDesde), vuelveEl }
}

/**
 * L66 · Cuándo vuelve a poder: con `sobran` contadas por encima del tope, hace falta que salgan de la ventana esas y una más. La
 * misma cuenta que `contarCuestionariosEnVentana`. null si no se puede saber: no se promete una fecha.
 */
async function cuandoSeLibera(userId: string, sobran: number): Promise<string | null> {
  try {
    const delInstituto = (await cursosSinPlan(userId)).materias
    const filas = (delInstituto.length === 0
      ? await sql`
          SELECT created_at FROM ai_usage_log
          WHERE user_id = ${userId} AND endpoint = 'quiz_generation' AND status <> 'error'
            AND created_at > NOW() - make_interval(days => ${DIAS_VENTANA_GRATIS})
          ORDER BY created_at ASC OFFSET ${sobran} LIMIT 1
        `
      : await sql`
          SELECT created_at FROM ai_usage_log
          WHERE user_id = ${userId} AND endpoint = 'quiz_generation' AND status <> 'error'
            AND created_at > NOW() - make_interval(days => ${DIAS_VENTANA_GRATIS})
            AND (teacher_program_id IS NULL OR teacher_program_id <> ALL(${delInstituto}::int[]))
          ORDER BY created_at ASC OFFSET ${sobran} LIMIT 1
        `) as { created_at: string | Date }[]
    const desde = new Date(filas[0]?.created_at ?? NaN)
    return Number.isFinite(desde.getTime()) ? sumarDias(desde, DIAS_VENTANA_GRATIS).toISOString() : null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'cuandoSeLibera' })
    return null
  }
}

function armarResumen(
  datos: DatosDelPlan,
  estado: EstadoPlan,
  cuestionarios: number | null,
  columnasPresentes: boolean,
  creadoEl: unknown,
  fundadoraDesde: unknown = null,
): ResumenDelPlan {
  // Exento no cuenta nada: ni consume ni se muestra.
  const exento = estado === 'exento'
  const nivel = exento ? null : normalizarNivel(datos.nivel)
  // El gratis no vence: no se muestra la fecha en que terminó lo anterior.
  const vence = exento || estado === 'gratis' ? null : venceElEfectivo(datos)
  return {
    estado,
    nivel,
    cupo: cupoVigente(estado, nivel, process.env, { tipo: datos.tipo, cursos: datos.aulaCursos }),
    alumnos: exento ? 0 : datos.alumnosActuales,
    venceEl: vence ? vence.toISOString() : null,
    diasRestantes: diasRestantes(datos),
    avisoDePruebaPendiente:
      columnasPresentes && diasDePrueba() > 0 && estado === 'prueba' && nivel === 0 && !datos.pruebaIniciadaEl && !datos.venceEl,
    diasDePrueba: diasDePrueba(),
    cupoGratis: cupoGratis(),
    topeCuestionarios: cuestionariosDelMes(tipoDePlan(datos.tipo), estado) ?? cuestionariosGratisPorMes(),
    cuestionarios,
    docenteNuevo: esDocenteNuevo(creadoEl as string | Date | null | undefined),
    tipo: tipoDePlan(datos.tipo),
    aulaCursos: cupoDeCursosAula(datos.aulaCursos),
    alumnosPorCurso: alumnosMaximosPorCurso(),
    permiteIndividual: permiteIndividual(tipoDePlan(datos.tipo), estado),
    permiteImprimirYMoodle: permiteImprimirYMoodle(estado),
    fundadoraDesde: fechaIso(fundadoraDesde),
    modalidad: datos.modalidad ?? null,
    lugares: lugaresParaElContador(datos),
  }
}

/** AC3: particulares y el curso, como los cuenta la modalidad. */
function lugaresParaElContador(datos: DatosDelPlan): { particulares: number; curso: number } | null {
  if (datos.modalidad === 'particular') return { particulares: datos.alumnosActuales, curso: 0 }
  if (!datos.lugares) return null
  return { particulares: datos.lugares.particulares, curso: Math.max(0, ...datos.lugares.cursos) }
}

function fechaIso(valor: unknown): string | null {
  if (!valor) return null
  const fecha = valor instanceof Date ? valor : new Date(String(valor))
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString()
}

/**
 * Cuestionarios generados en los últimos 30 días corridos: las filas de
 * `ai_usage_log` del bucket `quiz_generation` (generar un cuestionario y
 * regenerar una pregunta) de ese usuario. No cuentan las que terminaron en
 * 'error': una falla del modelo no le come el tope al docente. Si la consulta
 * falla, cero: la válvula, también acá.
 */
async function contarCuestionariosEnVentana(userId: string): Promise<number> {
  const todas = () => sql`
      SELECT COUNT(*)::int AS total
      FROM ai_usage_log
      WHERE user_id = ${userId}
        AND endpoint = 'quiz_generation'
        AND status <> 'error'
        AND created_at > NOW() - make_interval(days => ${DIAS_VENTANA_GRATIS})
    `
  try {
    // L48-5 (J2): lo de la materia de un curso del instituto no consume el tope mientras dure el piloto.
    const delInstituto = (await cursosSinPlan(userId)).materias
    let filas: Fila[]
    if (delInstituto.length === 0) filas = (await todas()) as Fila[]
    else {
      try {
        filas = (await sql`
          SELECT COUNT(*)::int AS total
          FROM ai_usage_log
          WHERE user_id = ${userId}
            AND endpoint = 'quiz_generation'
            AND status <> 'error'
            AND created_at > NOW() - make_interval(days => ${DIAS_VENTANA_GRATIS})
            AND (teacher_program_id IS NULL OR teacher_program_id <> ALL(${delInstituto}::int[]))
        `) as Fila[]
      } catch (error) {
        // Válvula: sin la 085 se cuenta como antes.
        if ((error as { code?: unknown } | null)?.code !== '42703') throw error
        filas = (await todas()) as Fila[]
      }
    }
    return Number(filas[0]?.total ?? 0)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'contarCuestionarios' })
    return 0
  }
}

async function contarAlumnosSinRomper(teacherId: string): Promise<number> {
  try {
    return await contarAlumnosDelDocente(teacherId, (await cursosSinPlan(teacherId)).grupos)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'contarAlumnos' })
    return 0
  }
}

/** B1 · Los lugares, en total y por tipo. Si algo falla, el total de siempre y sin tipos (regla de antes). */
async function lugaresSinRomper(teacherId: string): Promise<{ total: number; porTipo: LugaresPorTipo | null }> {
  try {
    return await lugaresDelDocente(teacherId, (await cursosSinPlan(teacherId)).grupos)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'lugaresPorTipo' })
    return { total: await contarAlumnosSinRomper(teacherId), porTipo: null }
  }
}

/**
 * Para los endpoints que generan, crean materias o crean grupos: null si puede
 * seguir, o el 402 que la UI sabe leer. `cuestionario: true` cuando lo que se
 * pide es generar un cuestionario o regenerar una pregunta: en el plan gratis
 * eso consume el tope de cuestionarios; crear una materia o un grupo, no.
 */
export async function bloqueoParaGenerar(
  teacherId: string,
  email: string | null,
  extra: Record<string, unknown> = {},
  { cuestionario = false, curso }: { cuestionario?: boolean; curso?: Curso } = {},
): Promise<NextResponse | null> {
  const { datos } = await leerPlan(teacherId, email, new Date())
  const estado = estadoDelPlan(datos)
  const tope = cuestionariosDelMes(tipoDePlan(datos.tipo), estado)
  const cuestionarios = tope !== null && cuestionario ? await contarCuestionariosEnVentana(teacherId) : undefined
  // B1: en el Aula, el tope es de 60; en el gratis, el de siempre (puedeGenerar).
  const pasaElTopeAula = !(estado === 'activo' && tope !== null && cuestionarios !== undefined && cuestionarios >= tope)
  if (puedeGenerar(estado, cuestionarios) && pasaElTopeAula) return null
  if (await esDelCurso(teacherId, curso)) return null
  const resumen = await resumenDelPlan(teacherId, email)
  const motivo = estado === 'vencido' ? 'vencido' : 'tope_cuestionarios'
  return NextResponse.json({ ...extra, ...cuerpoDeBloqueo(resumen, motivo) }, { status: 402 })
}

/**
 * L59 (K11) · Para mandar una tarea ya guardada: con el plan vencido, el 402 (ver y exportar siguen). null si puede, o si es de un
 * curso del instituto.
 */
export async function bloqueoParaMandar(teacherId: string, email: string | null, curso?: Curso): Promise<NextResponse | null> {
  const { datos } = await leerPlan(teacherId, email, new Date())
  if (estadoDelPlan(datos) !== 'vencido') return null
  if (await esDelCurso(teacherId, curso)) return null
  // `codigo` estable: quien lee con `pedirJson` no ve el `plan` y así reconoce que es el vencimiento.
  return NextResponse.json({ ...cuerpoDeBloqueo(await resumenDelPlan(teacherId, email), 'vencido'), codigo: 'planVencido' }, { status: 402 })
}

/**
 * Para sumar UN alumno particular (con invitación): null si hay lugar, o el
 * 402 (vencido, sin cupo, o B1: "con el plan Particular" en el Aula). En el
 * gratis cuentan sólo los particulares (los del curso no ocupan esos 2).
 */
export async function bloqueoParaSumarAlumno(teacherId: string, email: string | null, curso?: Curso): Promise<NextResponse | null> {
  const { datos } = await leerPlan(teacherId, email, new Date(), { contarSiempre: true })
  const estado = estadoDelPlan(datos)
  if (estado === 'exento') return null
  const resumen = await resumenDelPlan(teacherId, email)
  if (!resumen.permiteIndividual) {
    return (await esDelCurso(teacherId, curso)) ? null : NextResponse.json(cuerpoDeBloqueo(resumen, 'solo_particular'), { status: 402 })
  }
  // AC1: con modalidad particular, en el gratis cuentan TODOS (también los del link).
  const ocupados = estado === 'gratis' && datos.lugares && usaCursos(datos.modalidad ?? null) ? datos.lugares.particulares : resumen.alumnos
  if (puedeSumarAlumno(resumen.estado, ocupados, resumen.nivel)) return null
  if (await esDelCurso(teacherId, curso)) return null
  return NextResponse.json(cuerpoDeBloqueo(resumen, resumen.estado === 'vencido' ? 'vencido' : 'sin_cupo'), {
    status: 402,
  })
}

/**
 * B1 · Las funciones individuales (ficha, diagnóstico de un alumno): null si
 * puede, o el 402 "con el plan Particular" del plan Aula. Lo demás (vencido,
 * tope) lo decide quien llama, como siempre.
 */
export async function bloqueoIndividual(teacherId: string, email: string | null, curso?: Curso): Promise<NextResponse | null> {
  const { datos } = await leerPlan(teacherId, email, new Date())
  const estado = estadoDelPlan(datos)
  if (permiteIndividual(tipoDePlan(datos.tipo), estado)) return null
  if (await esDelCurso(teacherId, curso)) return null
  return NextResponse.json(cuerpoDeBloqueo(await resumenDelPlan(teacherId, email), 'solo_particular'), { status: 402 })
}

/** B1 · Abrir un grupo en el plan Aula: hasta los cursos pagos. null si puede. */
export async function bloqueoParaCrearGrupo(teacherId: string, email: string | null, curso?: Curso): Promise<NextResponse | null> {
  const { datos } = await leerPlan(teacherId, email, new Date())
  const estado = estadoDelPlan(datos)
  const tipo = tipoDePlan(datos.tipo)
  if (tipo !== 'aula' || estado !== 'activo') return null
  try {
    const delInstituto = (await cursosSinPlan(teacherId)).grupos // L40-c: no ocupan un curso pago.
    const filas = (await sql`
      SELECT COUNT(*)::int AS total FROM classrooms c WHERE teacher_id = ${teacherId} AND status = 'open' AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND c.id <> ALL(${delInstituto}::int[])
    `) as Fila[]
    if (puedeCrearCurso(tipo, estado, Number(filas[0]?.total ?? 0), datos.aulaCursos)) return null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'bloqueoParaCrearGrupo' })
    return null
  }
  if (await esDelCurso(teacherId, curso)) return null
  return NextResponse.json(cuerpoDeBloqueo(await resumenDelPlan(teacherId, email), 'sin_cursos'), { status: 402 })
}

/**
 * B1 · Las prácticas extra (P4) de un alumno en el mes, en el plan Aula: 10.
 * null si no hay tope mensual (o no se puede decidir: la válvula).
 */
export async function topeMensualDePracticasExtra(teacherId: string, curso?: Curso): Promise<number | null> {
  try {
    const email = await emailDeUsuario(teacherId)
    const { datos } = await leerPlan(teacherId, email, new Date())
    const tope = practicasExtraPorAlumnoMes(tipoDePlan(datos.tipo), estadoDelPlan(datos))
    return tope !== null && (await esDelCurso(teacherId, curso)) ? null : tope
  } catch {
    return null
  }
}

/** El email del dueño de un grupo, para saber si es exento. */
export async function emailDeUsuario(userId: string): Promise<string | null> {
  const filas = (await sql`SELECT email FROM users WHERE id = ${userId} LIMIT 1`) as Fila[]
  const email = filas[0]?.email
  return typeof email === 'string' ? email : null
}

/**
 * G2: el docente aceptó el aviso. Arranca la prueba (`diasDePrueba`), una sola vez:
 * si ya arrancó (o tiene un plan pago) no toca nada. Devuelve si la arrancó.
 */
export async function iniciarPrueba(teacherId: string, email: string | null): Promise<boolean> {
  if (isAdminEmail(email)) return false
  // AA1: con `MAESTRIA_PRUEBA_DIAS` en 0 (el valor por defecto) no hay prueba que arrancar.
  const dias = diasDePrueba()
  if (dias <= 0) return false
  try {
    const filas = (await sql`
      UPDATE users
      SET prueba_iniciada_el = NOW(),
          plan_vence_el = NOW() + make_interval(days => ${dias}),
          updated_at = NOW()
      WHERE id = ${teacherId}
        AND prueba_iniciada_el IS NULL
        AND plan_vence_el IS NULL
        AND plan_nivel = 0
      RETURNING id
    `) as Fila[]
    return filas.length > 0
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') {
      captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'iniciarPrueba' })
    }
    return false
  }
}

// ─── Admin (G4) ───────────────────────────────────────────────────────────────

export interface DocenteEnPlanes {
  id: string
  nombre: string
  email: string | null
  alumnos: number
  resumen: ResumenDelPlan
  notas: string | null
}

/** La tabla de /admin/planes. Lanza si la 026 no corrió: la pantalla lo dice. */
export async function listarDocentesConPlan(ahora: Date = new Date()): Promise<DocenteEnPlanes[]> {
  // B1: con la 037, también tipo, cursos y fundadora (sin ella, la lista de siempre).
  let filas: Fila[]
  try {
    filas = (await sql`
      SELECT id, name, email, plan_nivel, plan_vence_el, prueba_iniciada_el, plan_notas, created_at,
             plan_tipo, aula_cursos, fundadora_desde
      FROM users
      WHERE role = 'DOCENTE' AND COALESCE(is_guest, false) = false
      ORDER BY created_at ASC
    `) as Fila[]
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') throw error
    filas = (await sql`
      SELECT id, name, email, plan_nivel, plan_vence_el, prueba_iniciada_el, plan_notas, created_at
      FROM users
      WHERE role = 'DOCENTE' AND COALESCE(is_guest, false) = false
      ORDER BY created_at ASC
    `) as Fila[]
  }

  return Promise.all(
    filas.map(async (fila) => {
      const id = String(fila.id)
      const email = typeof fila.email === 'string' ? fila.email : null
      const alumnos = await contarAlumnosSinRomper(id)
      const datos: DatosDelPlan = {
        nivel: fila.plan_nivel,
        venceEl: fila.plan_vence_el as string | null,
        pruebaIniciadaEl: fila.prueba_iniciada_el as string | null,
        esExento: isAdminEmail(email),
        ahora,
        alumnosActuales: alumnos,
        tipo: fila.plan_tipo,
        aulaCursos: fila.aula_cursos,
      }
      return {
        id,
        nombre: String(fila.name ?? ''),
        email,
        alumnos,
        notas: typeof fila.plan_notas === 'string' ? fila.plan_notas : null,
        resumen: armarResumen(datos, estadoDelPlan(datos), null, true, fila.created_at, fila.fundadora_desde ?? null),
      }
    }),
  )
}

/**
 * Acredita un plan a mano. Escribe nivel y vencimiento, y AGREGA una línea a
 * `plan_notas` con quién, cuándo y la nota: el historial no se pisa nunca.
 */
export async function acreditarPlan(params: {
  docenteId: string
  nivel: NivelPlan
  venceEl: Date
  nota: string
  acreditadoPor: string
  ahora?: Date
  /** B1: 'aula' con sus cursos; si no, Particular (el de siempre). */
  tipo?: TipoDePlan
  cursos?: number
}): Promise<boolean> {
  const ahora = params.ahora ?? new Date()
  const linea = lineaDeAcreditacion({ ...params, ahora })
  const tipo = params.tipo ?? 'particular'
  const cursos = tipo === 'aula' ? Math.max(1, params.cursos ?? 1) : 0
  // B1: con la 037, también el tipo y los cursos. Sin ella (42703), Aula no se
  // puede acreditar (lo dice el error) y Particular sigue como siempre.
  try {
    const filas = (await sql`
      UPDATE users
      SET plan_nivel = ${params.nivel},
          plan_vence_el = ${params.venceEl.toISOString()},
          plan_tipo = ${tipo},
          aula_cursos = ${cursos},
          plan_notas = CASE WHEN COALESCE(plan_notas, '') = '' THEN ${linea} ELSE plan_notas || E'\n' || ${linea} END,
          updated_at = NOW()
      WHERE id = ${params.docenteId} AND role = 'DOCENTE'
      RETURNING id
    `) as Fila[]
    return filas.length > 0
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703' || tipo === 'aula') throw error
  }
  const filas = (await sql`
    UPDATE users
    SET plan_nivel = ${params.nivel},
        plan_vence_el = ${params.venceEl.toISOString()},
        plan_notas = CASE WHEN COALESCE(plan_notas, '') = '' THEN ${linea} ELSE plan_notas || E'\n' || ${linea} END,
        updated_at = NOW()
    WHERE id = ${params.docenteId} AND role = 'DOCENTE'
    RETURNING id
  `) as Fila[]
  return filas.length > 0
}

/**
 * B2 · Marca (o saca) la docente fundadora. Sólo desde /admin/planes. Deja
 * una línea en `plan_notas`. 'sin_migracion' si falta la 037.
 */
export async function marcarFundadora(params: {
  docenteId: string
  fundadora: boolean
  marcadoPor: string
  ahora?: Date
}): Promise<boolean | 'sin_migracion'> {
  const ahora = params.ahora ?? new Date()
  const fecha = fechaCompletaAR(ahora)
  const linea = `${fecha} · ${params.marcadoPor} ${params.fundadora ? 'la marcó como docente fundadora' : 'le sacó la marca de fundadora'}`
  try {
    const filas = (await sql`
      UPDATE users
      SET fundadora_desde = ${params.fundadora ? ahora.toISOString() : null},
          plan_notas = CASE WHEN COALESCE(plan_notas, '') = '' THEN ${linea} ELSE plan_notas || E'\n' || ${linea} END,
          updated_at = NOW()
      WHERE id = ${params.docenteId} AND role = 'DOCENTE'
        AND ((${params.fundadora} AND fundadora_desde IS NULL) OR (NOT ${params.fundadora} AND fundadora_desde IS NOT NULL))
      RETURNING id
    `) as Fila[]
    if (filas.length > 0) return true
    // Ya estaba así: si el docente existe, no hay nada que cambiar.
    const existe = (await sql`SELECT 1 FROM users WHERE id = ${params.docenteId} AND role = 'DOCENTE'`) as Fila[]
    return existe.length > 0
  } catch (error) {
    if ((error as { code?: string })?.code === '42703') return 'sin_migracion'
    throw error
  }
}

export function lineaDeAcreditacion(params: {
  nivel: NivelPlan
  venceEl: Date
  nota: string
  acreditadoPor: string
  ahora: Date
  tipo?: TipoDePlan
  cursos?: number
}): string {
  const fecha = (d: Date) => fechaCompletaAR(d)
  const nota = params.nota.replace(/\s+/g, ' ').trim()
  const que =
    params.tipo === 'aula'
      ? `Aula ${params.cursos ?? 1} ${(params.cursos ?? 1) === 1 ? 'curso' : 'cursos'}`
      : `nivel ${params.nivel}`
  return `${fecha(params.ahora)} · ${params.acreditadoPor} acreditó ${que} hasta el ${fecha(params.venceEl)}${nota ? ` · ${nota}` : ''}`
}

/**
 * Para el ingreso por código (POST /api/classrooms/join): ¿este alumno entra?
 *
 * Sólo se frena a quien ocuparía un lugar NUEVO. Pasan siempre: el docente
 * exento, quien ya es miembro activo de algún grupo abierto de ese docente
 * (no suma: un alumno en dos grupos es un lugar, y con el plan vencido sus
 * alumnos actuales siguen respondiendo), y quien viene a ocupar una invitación
 * de ese grupo con su nombre (el docente ya lo sumó).
 *
 * Devuelve null si entra; 'curso_completo' (B1: el curso del Aula o del
 * gratis llegó a 35, o el gratis ya tiene su curso) o 'sin_lugar' (el cupo de
 * siempre).
 */
export async function motivoSinLugarEnElGrupo(params: {
  teacherId: string
  classroomId: number
  userId: string | null
  nombre: string
}): Promise<null | 'sin_lugar' | 'curso_completo'> {
  const entra = await grupoTieneLugarParaInterno(params)
  return entra === true ? null : entra
}

async function grupoTieneLugarParaInterno(params: {
  teacherId: string
  classroomId: number
  userId: string | null
  nombre: string
}): Promise<true | 'sin_lugar' | 'curso_completo'> {
  try {
    const email = await emailDeUsuario(params.teacherId)
    const { datos } = await leerPlan(params.teacherId, email, new Date())
    if (estadoDelPlan(datos) === 'exento') return true
    if (params.userId === params.teacherId) return true

    // L40-c: los grupos del instituto no ocupan lugar, así que estar en uno no cuenta como «ya está».
    const delInstituto = (await cursosSinPlan(params.teacherId)).grupos

    if (params.userId) {
      const yaEsta = (await sql`
        SELECT 1 FROM classroom_members m
        JOIN classrooms c ON c.id = m.classroom_id
        WHERE c.teacher_id = ${params.teacherId} AND c.status = 'open'
          AND m.status = 'active' AND m.user_id = ${params.userId} AND c.id <> ALL(${delInstituto}::int[])
        LIMIT 1
      `) as Fila[]
      if (yaEsta.length > 0) return true
    }

    const nombre = normalizarNombre(params.nombre)
    if (nombre) {
      const invitaciones = (await sql`
        SELECT nombre FROM classroom_invitations WHERE classroom_id = ${params.classroomId}
      `) as Fila[]
      if (invitaciones.some((fila) => normalizarNombre(String(fila.nombre)) === nombre)) return true
    }

    // B1: en el Aula y en el gratis, quien entra por código ocupa un lugar en
    // un curso (hasta 35; en el gratis, un solo curso).
    const plan = await leerPlan(params.teacherId, email, new Date(), { contarSiempre: true })
    const estado = estadoDelPlan(plan.datos)
    const tipo = tipoDePlan(plan.datos.tipo)
    // AC1: la modalidad decide si quien entra por el link ocupa un lugar de
    // curso (B1) o uno particular (cupo gratis de 2). Ver decidirIngresoPorCodigo.
    const modalidad = plan.datos.modalidad ?? null
    const { porGrupo, total } = await lugaresDelDocente(params.teacherId, delInstituto)
    const decision = decidirIngresoPorCodigo({
      estado,
      tipo,
      modalidad,
      nivel: plan.datos.nivel,
      alumnos: total,
      enEsteCurso: porGrupo.get(params.classroomId) ?? 0,
      otrosCursosConAlumnos: [...porGrupo.entries()].filter(([id, n]) => id !== params.classroomId && n > 0).length,
    })
    if (decision !== true && (await esDelCurso(params.teacherId, { grupoId: params.classroomId }))) return true
    // AC1: al particular del gratis que se quedó sin lugar, el aviso del muro en la campanita (uno por día).
    if (decision === 'sin_lugar' && estado === 'gratis' && modalidad === 'particular') await avisarMuroAlDocente(params.teacherId)
    return decision
  } catch (error) {
    // La válvula, también acá: si no se puede decidir, el alumno entra.
    captureRouteFailure(error, { endpoint: 'lib/planes-server', operation: 'grupoTieneLugarPara' })
    return true
  }
}

/**
 * AP1 · Cuántos alumnos más puede sumar con invitación el docente, para
 * importar una lista de una vez. `libres: null` = sin tope. Es la misma regla
 * que `bloqueoParaSumarAlumno` (un alumno), contada para varios. `limite` es el
 * cuerpo que la UI sabe mostrar (el muro con evidencia en el gratis) cuando la
 * lista pasa el cupo; null si no hay tope. No cambia ningún cupo ni precio.
 */
export async function lugaresParaImportar(
  teacherId: string,
  email: string | null,
  /** LS1: el curso al que se importa, para contar sus lugares con la regla del cupo. */
  grupoId?: number,
): Promise<{ libres: number | null; limite: CuerpoDeBloqueo | null; holgura?: number | null; porCurso?: number | null; ocupadosEnElCurso?: number }> {
  const { datos } = await leerPlan(teacherId, email, new Date(), { contarSiempre: true })
  const estado = estadoDelPlan(datos)
  if (estado === 'exento') return { libres: null, limite: null }
  if (grupoId && (await esDelCurso(teacherId, { grupoId }))) return { libres: null, limite: null }
  const resumen = await resumenDelPlan(teacherId, email)
  if (!resumen.permiteIndividual) return { libres: 0, limite: cuerpoDeBloqueo(resumen, 'solo_particular') }
  if (estado === 'vencido') return { libres: 0, limite: cuerpoDeBloqueo(resumen, 'vencido') }
  const ocupados = estado === 'gratis' && datos.lugares && usaCursos(datos.modalidad ?? null) ? datos.lugares.particulares : resumen.alumnos
  const cupo = resumen.cupo
  if (cupo === null) return { libres: null, limite: null }
  // `holgura` es la cuenta sin piso: negativa si ya se pasó del cupo (carrera entre dos altas).
  // LS1: en el Aula activo el cupo es «cursos × 35»: además cada curso tiene su propio tope (el mismo número de siempre).
  const porCurso = tipoDePlan(datos.tipo) === 'aula' && estado === 'activo' ? alumnosMaximosPorCurso() : null
  // Los lugares del curso, con la misma regla del cupo: los que entraron + las invitaciones sin usar, sin los quitados ni los de otros cursos.
  const ocupadosEnElCurso = porCurso !== null && grupoId ? ((await lugaresPorGrupoDelDocente(teacherId)).get(grupoId)?.total ?? 0) : undefined
  return { libres: Math.max(0, cupo - ocupados), limite: cuerpoDeBloqueo(resumen, 'sin_cupo'), holgura: cupo - ocupados, porCurso, ocupadosEnElCurso }
}
