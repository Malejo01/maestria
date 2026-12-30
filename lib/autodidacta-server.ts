import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { sql } from '@/lib/db'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { normalizeUnits } from '@/lib/teacher-programs'
import { leerQuitados, repartirTemas, sumarTemas, type GrupoParaSumar, type TemaEnOtraUnidad, type TemaQuitado } from '@/lib/temas-de-la-materia'
import {
  accesoALaMateria,
  nivelDeLaMateria,
  estadoPorTema,
  depurarResultados,
  paseAlCambiarLaFecha,
  ordenarMateriasPersonales,
  paseHastaPara,
  paseVigente,
  diaArgentino,
  pilotoVigente,
  fechaDelPilotoIlegible,
  topeDelBasicoPrendido,
  cupoDelBasico,
  accesoDelBasico,
  inicioDelMesAR,
  renuevaEl,
  type CorrimientoDelPase,
  planHastaElExamen,
  practicoHoy,
  mananaDelPlan,
  type MananaDelPlan,
  type Acceso,
  type ResultadoDeTema,
  type TipoDeResultado,
  ultimaPractica,
  type UltimaPractica,
} from '@/lib/autodidacta'
import { descuentoDelInstituto, precioDeLista, sePuedePagar } from '@/lib/pagos'
import type { ProgramUnit } from '@/lib/types'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { temaDelPrograma } from '@/lib/a-reforzar'
import { captureRouteFailure } from '@/lib/observability'
import { marcaDeCuentaBorrada } from '@/lib/marca-de-cuenta-borrada'
import { portalDeLaMateria, institutoDeLaMateria } from '@/lib/portal-institucion-server'
import { tieneLa076 } from '@/lib/cursos-institucion-server'
import { leerCalendarioDeLaMateria, tieneLa081 } from '@/lib/instituciones-calendario-server'
import { fechaDeCalendarioValida, turnoVigenteOProximo, type TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { esAlcanceDeTodas, ofertasDelInstituto, type AlcanceDelPase, type OfertaDelPase } from '@/lib/pases-del-instituto'
import { tieneLa074, tieneLa079 } from '@/lib/valvulas-institucion'
import { CLAVE_DEL_CANDADO } from '@/lib/tope-de-materias-server'
import { leerComoTeFuePendiente } from '@/lib/como-te-fue-portal-server'

/**
 * Ronda T · E1 — La base del modo autodidacta (migración 040).
 *
 * La materia personal es un `teacher_programs` con `personal = true` cuyo
 * dueño es el alumno: así reusa el temario, el área (A2) y la generación (A4)
 * tal cual, y no aparece en ningún panel docente (el docente sólo ve lo suyo y,
 * además, las consultas del docente filtran `personal`).
 *
 * LA VÁLVULA: sin la 040 (42703 / 42P01), `disponible: false` y la entrada
 * "Me preparo solo para un examen" no se muestra.
 */
const faltaLaMigracion = (e: unknown) => esFaltaDeMigracion(e)

export interface MateriaPersonal {
  id: number
  nombre: string
  fechaExamen: string | null
  temas: number
  area: string | null
}

export interface EstadoAutodidacta {
  disponible: boolean
  materias: MateriaPersonal[]
  /** BK3 · Las que archivó («Aprobé»): salen de la lista principal y se ven en «Archivadas». */
  archivadas: { id: number; nombre: string }[]
}

/**
 * CZ2 · «Archivadas», sin las que quedaron vacías porque sus resultados se juntaron en otra materia (079, `movido_de`): sin
 * resultados propios y con al menos una fila que viene de ellas. La fila no se borra. Sin la 079 (`tieneLa079`, cacheada) es la
 * consulta de siempre: no se prueba una columna que no está.
 */
async function leerArchivadas(userId: string): Promise<Record<string, unknown>[]> {
  if (await tieneLa079()) {
    return (await sql`
      SELECT t.id, t.subject_name FROM teacher_programs t
      WHERE t.user_id = ${userId} AND t.personal = TRUE AND t.status = 'archived'
        AND NOT (
          NOT EXISTS (SELECT 1 FROM autodidacta_resultados p WHERE p.program_id = t.id)
          AND EXISTS (SELECT 1 FROM autodidacta_resultados j WHERE j.movido_de = t.id)
        )
      ORDER BY t.updated_at DESC, t.id DESC LIMIT 50
    `) as Record<string, unknown>[]
  }
  return (await sql`
    SELECT id, subject_name FROM teacher_programs
    WHERE user_id = ${userId} AND personal = TRUE AND status = 'archived'
    ORDER BY updated_at DESC, id DESC LIMIT 50
  `) as Record<string, unknown>[]
}

export async function leerAutodidacta(userId: string, ahora: Date = new Date()): Promise<EstadoAutodidacta> {
  try {
    const filas = (await sql`
      SELECT id, subject_name, fecha_examen, units, pedagogy_profile
      FROM teacher_programs
      WHERE user_id = ${userId} AND personal = TRUE AND status = 'active'
      ORDER BY fecha_examen ASC NULLS LAST, id DESC
    `) as Record<string, unknown>[]
    // BK3: archivar es `status = 'archived'` (el mismo valor que ya usa el resto del producto): sin columna nueva.
    const archivadas = await leerArchivadas(userId)
    return {
      disponible: true,
      archivadas: archivadas.map((f) => ({ id: Number(f.id), nombre: String(f.subject_name) })),
      // CK1: el SQL trae una base estable; el orden que se ve lo decide la función pura, con el día de Argentina.
      materias: ordenarMateriasPersonales(filas.map((f) => ({
        id: Number(f.id),
        nombre: String(f.subject_name),
        fechaExamen: fechaDeColumna(f.fecha_examen),
        temas: normalizeUnits(f.units).reduce((s, u) => s + u.topics.length, 0),
        area: ((f.pedagogy_profile ?? {}) as { area?: string }).area ?? null,
      })), ahora),
    }
  } catch (error) {
    if (faltaLaMigracion(error)) return { disponible: false, materias: [], archivadas: [] }
    throw error
  }
}

/** LS25 · ¿Tiene alguna materia personal activa? Un EXISTS barato, para el vacío de /aulas. Sin la migración, false. */
export async function tieneMateriasPersonales(userId: string): Promise<boolean> {
  try {
    const [fila] = (await sql`
      SELECT EXISTS (
        SELECT 1 FROM teacher_programs WHERE user_id = ${userId} AND personal = TRUE AND status = 'active'
      ) AS tiene
    `) as { tiene: boolean }[]
    return Boolean(fila?.tiene)
  } catch (error) {
    if (faltaLaMigracion(error)) return false
    throw error
  }
}

type DatosDeLaMateria = { nombre: string; fechaExamen: string; unidades: unknown; area?: unknown; areaConfianza?: unknown }

/**
 * Crea la materia personal con el temario leído del programa y la fecha del examen.
 *
 * CQ2 · Con `conTope` (las rutas de «Me preparo solo»), el `INSERT` va en una transacción con un candado por cuenta y solo entra si
 * las materias que cuentan (mismo conteo que `materiasQueCuentan`) son menos que el tope; si no, devuelve `'tope'` y no escribe.
 * Sin la opción, como siempre: el portal y el alta en un curso no la pasan.
 */
export async function crearMateriaPersonal(userId: string, datos: DatosDeLaMateria): Promise<number>
export async function crearMateriaPersonal(userId: string, datos: DatosDeLaMateria, opciones: { conTope: number }): Promise<number | 'tope'>
export async function crearMateriaPersonal(userId: string, datos: DatosDeLaMateria, opciones?: { conTope?: number }): Promise<number | 'tope'> {
  const unidades = normalizeUnits(datos.unidades).map((u, i) => ({
    ...u,
    id: u.id || `ad-u-${i + 1}`,
    topics: u.topics.map((t, j) => ({ ...t, id: t.id || `ad-u-${i + 1}-t-${j + 1}` })),
  }))
  const conArea = completarAreaDelPrograma({
    materia: datos.nombre,
    perfil: {
      level: 'Superior',
      degree: '',
      academicYear: '',
      complexity: 'intermedia',
      assessmentStyle: 'mixto',
      methodology: 'Me preparo solo para un examen.',
      ...(typeof datos.area === 'string' ? { area: datos.area, areaConfianza: Number(datos.areaConfianza ?? 0.5), areaOrigen: 'ia' } : {}),
    },
    unidades,
  })
  const tope = opciones?.conTope
  if (typeof tope === 'number') {
    const perfil = JSON.stringify(conArea.perfil)
    const unidadesJson = JSON.stringify(conArea.unidades)
    const candado = sql`SELECT pg_advisory_xact_lock(hashtextextended(${CLAVE_DEL_CANDADO(userId)}::text, 0))`
    // El conteo es el de `materiasQueCuentan` (CQ2): sin la 076 no se nombra `curso_id`; sin la 074 (o sin poder comprobarla) se cuenta sin la condición del portal.
    const con076 = await tieneLa076()
    const con074 = con076 || (await tieneLa074())
    const insertar = con076
      ? sql`
          INSERT INTO teacher_programs /* solo-cuenta-curso */ (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
          SELECT ${userId}, ${datos.nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, 'Superior', 'upload', 'active', TRUE, ${datos.fechaExamen}, NOW(), NOW()
          WHERE (
            SELECT COUNT(*)::int FROM teacher_programs p
            WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
              AND p.curso_id IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM programas_compartidos pc
                WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
              )
          ) < ${tope}::int
          RETURNING id
        `
      : con074
        ? sql`
          INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
          SELECT ${userId}, ${datos.nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, 'Superior', 'upload', 'active', TRUE, ${datos.fechaExamen}, NOW(), NOW()
          WHERE (
            SELECT COUNT(*)::int FROM teacher_programs p
            WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
              AND NOT EXISTS (
                SELECT 1 FROM programas_compartidos pc
                WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL
              )
          ) < ${tope}::int
          RETURNING id
        `
        : sql`
          INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
          SELECT ${userId}, ${datos.nombre}, 'book-open', 'teal', ${perfil}, ${unidadesJson}, 'Superior', 'upload', 'active', TRUE, ${datos.fechaExamen}, NOW(), NOW()
          WHERE (
            SELECT COUNT(*)::int FROM teacher_programs p
            WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived')
          ) < ${tope}::int
          RETURNING id
        `
    const resultados = (await sql.transaction([candado, insertar])) as { id: number }[][]
    const creada = resultados[1]?.[0]
    return creada ? Number(creada.id) : 'tope'
  }
  const [fila] = (await sql`
    INSERT INTO teacher_programs (user_id, subject_name, icon_name, color_name, pedagogy_profile, units, nivel, created_from, status, personal, fecha_examen, created_at, updated_at)
    VALUES (${userId}, ${datos.nombre}, 'book-open', 'teal', ${JSON.stringify(conArea.perfil)}, ${JSON.stringify(conArea.unidades)},
            'Superior', 'upload', 'active', TRUE, ${datos.fechaExamen}, NOW(), NOW())
    RETURNING id
  `) as { id: number }[]
  return Number(fila.id)
}

export interface MateriaConPlan {
  id: number
  nombre: string
  fechaExamen: string | null
  unidades: ProgramUnit[]
  area: string | null
  /** BI4: el nivel de la materia (hoy siempre «Superior»); para generar y repasar. */
  nivel: 'Primario' | 'Secundario' | 'Superior'
  hizoDiagnostico: boolean
  practicas: number
  /** BI2: cuántos resultados tiene la materia (para saber si hubo uno nuevo). */
  resultados: number
  /** C655: solo si hizo alguna práctica o simulacro. */
  ultimaPractica?: UltimaPractica
  estados: ReturnType<typeof estadoPorTema>
  plan: ReturnType<typeof planHastaElExamen>
  /** CI2 · Hizo una práctica o un simulacro hoy (día argentino); el diagnóstico no cuenta. Sin esto, «Para hoy» como siempre. */
  practicoHoy?: boolean
  /** CI2 · Qué toca mañana (`plan[1]`); null sin plan. */
  manana?: MananaDelPlan | null
  /** E2: lo gratis que queda, o el pase vigente. */
  acceso: Acceso
  /** E2: el precio del pase (MAESTRIA_PRECIO_PASE_ALUMNO); null sin la variable o sin forma de pagarlo: no se ofrece. */
  precioPase: number | null
  /** ux81 · Hay precio pero ninguna forma de pagar: se dice el precio sin ofrecerlo. */
  precioPaseSinCobro?: number
  /**
   * BV5 · El instituto de la materia, SOLO cuando quien mira es un invitado del portal (sin pase, sin límite de prácticas);
   * null para cualquier cuenta: una cuenta ve la misma materia de siempre, con el pase.
   */
  portal: { slug: string; nombre: string } | null
  /** COM9b · Solo una CUENTA con una materia de un instituto con portal activo: a dónde vuelve («Volver a {instituto}»). Ausente si no. */
  volverAlInstituto?: { slug: string; nombre: string }
  /** CH1 · Se pueden editar los temas: materia propia, sin programa compartido ni curso, y no es un invitado del portal. */
  temasEditables?: boolean
  /** CH1 · Lo que se quitó antes (con su unidad y posición), para volver a ponerlo. Solo viaja si se pueden editar. */
  temasQuitados?: TemaQuitado[]
  /** COM4a · Una cuenta con una materia del instituto durante el piloto: todo gratis, sin pase que ofrecer. Ausente si no. */
  pilotoGratis?: boolean
  /** COM4d · Los pases del instituto que se ofrecen en esta materia (ausente: no se dibuja la caja del instituto). */
  ofertas?: OfertaDelPase[]
  /** COM4d · El pase de todas las materias del instituto que esta persona ya tiene vigente, con su alcance y su día límite. */
  paseDelInstituto?: { alcance: Exclude<AlcanceDelPase, 'mesa_materia'>; hasta: string } | null
  /** COM6b · Solo en el portal: la mesa terminada que falta contestar («¿Cómo te fue?»), o null. Ausente para una cuenta. */
  comoTeFuePendiente?: { turno: string } | null
  /** L13.1-a · Solo una cuenta con una materia del instituto y sin fecha: la mesa vigente o próxima, como pista. Ausente si no. */
  proximaMesa?: TurnoDelCalendario
}

/** La materia personal del alumno, con lo que ya sabe, lo que tiene que reforzar y el plan. null si no es suya. */
export async function leerMateriaPersonal(
  userId: string,
  id: number,
  ahora = new Date(),
  /** BV5 · `invitado: true` solo lo pasa quien ya verificó con `viewerParaMateria` que es un invitado del portal. */
  opciones: { invitado?: boolean } = {},
): Promise<MateriaConPlan | null> {
  const [f] = (await sql`
    SELECT id, subject_name, fecha_examen, units, pedagogy_profile, nivel, to_jsonb(teacher_programs) ->> 'pase_hasta' AS pase_hasta,
           to_jsonb(teacher_programs) ->> 'programa_compartido_id' AS programa_compartido_id,
           to_jsonb(teacher_programs) ->> 'curso_id' AS curso_id
    FROM teacher_programs
    WHERE id = ${id} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
  `) as Record<string, unknown>[]
  if (!f) return null
  // Un invitado solo lee una materia del portal; con cualquier llave apagada es como si no existiera.
  const portal = opciones.invitado && f.programa_compartido_id ? await portalDeLaMateria(id) : null
  if (opciones.invitado && !portal) return null
  // COM4a: una cuenta con una materia del instituto, durante el piloto, no tiene límite ni pase que comprar.
  const pilotoGratis = !portal && !opciones.invitado && Boolean(f.programa_compartido_id) && (await esDelPilotoGratis(id, ahora))
  const deInstituto = Boolean(f.programa_compartido_id)
  // COM4d: los pases del instituto. Una materia propia no consulta nada del instituto; con el piloto tampoco hay nada que ofrecer.
  // El pase del instituto se lee una sola vez y se le pasa al acceso (sin una segunda consulta por carga).
  // COM9b: la cuenta con una materia del instituto vuelve al portal (el invitado ya lo trae en `portal`). Sin llave o sin la 074, nada.
  const volverAlInstituto = deInstituto && !portal && !opciones.invitado ? ((await portalDeLaMateria(id)) ?? null) : null
  const paseDelInstituto = deInstituto && !portal && !pilotoGratis ? await paseDelInstitutoVigente(userId, id, ahora) : null
  const accesoBase = portal || pilotoGratis ? SIN_LIMITE : await accesoConUsos(userId, id, f.pase_hasta as string | null, ahora, deInstituto, paseDelInstituto)
  // COM5: con el tope prendido y el piloto terminado, la materia del instituto sin pase tiene el básico mensual (también el invitado del portal).
  const acceso = deInstituto && !pilotoGratis ? await conElBasico(userId, id, accesoBase, ahora) : accesoBase
  // ux77: sin ninguna forma de pagar no se ofrece ningún pase.
  const paseALaVenta = sePuedePagar({ plan: 'pase_alumno', forma: 'pase', cantidad: 1 })
  const ofertas = deInstituto && !pilotoGratis && paseALaVenta ? await ofertasDeLaMateria(id, ahora, Boolean(acceso.pase), fechaDeColumna(f.fecha_examen)) : []
  const resultados = (await sql`
    SELECT tipo, por_tema, creado_el FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${id} ORDER BY creado_el
  `) as { tipo: TipoDeResultado; por_tema: ResultadoDeTema[]; creado_el?: Date | string | null }[]
  const unidades = normalizeUnits(f.units)
  const temas = unidades.flatMap((u) => u.topics.map((t) => t.name))
  const estados = estadoPorTema(temas, resultados)
  const fechaExamen = fechaDeColumna(f.fecha_examen)
  const temasEditables = !portal && !f.programa_compartido_id && !f.curso_id
  const ultima = ultimaPractica(resultados)
  const plan = fechaExamen ? planHastaElExamen({ temas: estados, hoy: ahora, fechaExamen }) : []
  // L13.1-a: la pista de «¿Cuándo rendís?». Una materia propia, con fecha o del portal no consulta el calendario.
  const proximaMesa = deInstituto && !portal && !opciones.invitado && !fechaExamen ? await proximaMesaDeLaMateria(id, ahora) : null
  return {
    id: Number(f.id),
    nombre: String(f.subject_name),
    fechaExamen,
    unidades,
    area: ((f.pedagogy_profile ?? {}) as { area?: string }).area ?? null,
    nivel: nivelDeLaMateria(f.nivel),
    hizoDiagnostico: resultados.some((r) => r.tipo === 'diagnostico'),
    resultados: resultados.length,
    ...(ultima ? { ultimaPractica: ultima } : {}),
    practicas: resultados.filter((r) => r.tipo === 'practica').length,
    estados,
    plan,
    // CI2: el portal no tiene plan ni «Listo por hoy».
    practicoHoy: !portal && practicoHoy(resultados, ahora),
    manana: portal ? null : mananaDelPlan(plan),
    acceso,
    precioPase: paseALaVenta ? precioDeLista({ plan: 'pase_alumno', forma: 'pase', cantidad: 1 }) : null,
    ...(paseALaVenta ? {} : { precioPaseSinCobro: precioDeLista({ plan: 'pase_alumno', forma: 'pase', cantidad: 1 }) ?? undefined }),
    portal,
    ...(volverAlInstituto ? { volverAlInstituto } : {}),
    ...(pilotoGratis ? { pilotoGratis: true } : {}),
    ...(ofertas.length > 0 ? { ofertas } : {}),
    ...(paseDelInstituto ? { paseDelInstituto } : {}),
    ...(proximaMesa ? { proximaMesa } : {}),
    ...(portal ? { comoTeFuePendiente: await leerComoTeFuePendiente(userId, id, ahora) } : {}),
    temasEditables,
    ...(temasEditables ? { temasQuitados: leerQuitados(((f.pedagogy_profile ?? {}) as { temasQuitados?: unknown }).temasQuitados) } : {}),
  }
}

/** L13.1-a · La mesa vigente o próxima del instituto de la materia, o null. Es solo una pista: si la lectura falla, la materia sale igual. */
async function proximaMesaDeLaMateria(programId: number, ahora: Date): Promise<TurnoDelCalendario | null> {
  try {
    const instituto = await leerCalendarioDeLaMateria(programId)
    return instituto ? turnoVigenteOProximo(instituto.calendario, 'mesa', diaArgentino(ahora)) : null
  } catch (error) {
    if (!faltaLaMigracion(error)) captureRouteFailure(error, { endpoint: 'autodidacta-sin-fecha', operation: 'proxima-mesa' })
    return null
  }
}

/** Sin límite: sin la 041 la materia personal se usa como en E1. */
const SIN_LIMITE: Acceso = { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } }

let avisadoElPilotoIlegible = false

/**
 * COM4a (C276) · ¿Esta materia es del instituto y el piloto sigue? Entonces la cuenta no tiene límite. La pregunta barata (el
 * piloto) va primero; fuera del piloto no se consulta nada. Cualquier falla de la lectura del instituto es «no»: queda lo de hoy.
 */
export async function esDelPilotoGratis(programId: number, ahora: Date): Promise<boolean> {
  if (fechaDelPilotoIlegible(process.env) && !avisadoElPilotoIlegible) {
    avisadoElPilotoIlegible = true
    captureRouteFailure(new Error('MAESTRIA_PILOTO_GRATIS_HASTA no es una fecha AAAA-MM-DD real: el piloto sigue'), { endpoint: 'autodidacta-piloto', operation: 'fecha-ilegible', status: 400 })
  }
  if (!pilotoVigente(process.env, ahora)) return false
  try {
    return (await institutoDeLaMateria(programId)) !== null
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'autodidacta-piloto', operation: 'instituto-de-la-materia' })
    return false
  }
}

/**
 * COM4c · Hasta cuándo vale el pase del instituto de esta persona para el instituto de la materia (`pases_del_instituto`, 081), o null.
 * Un solo SELECT, con el día argentino de hoy: un pase vencido no vuelve. Sin la 081 (o sin la tabla) no hay pase: como antes.
 */
async function paseDelInstitutoVigente(userId: string, programId: number, ahora: Date): Promise<{ alcance: Exclude<AlcanceDelPase, 'mesa_materia'>; hasta: string } | null> {
  if (!(await tieneLa081())) return null
  try {
    const [f] = (await sql`
      SELECT to_char(pi.hasta, 'YYYY-MM-DD') AS hasta, pi.alcance
      FROM pases_del_instituto pi
      JOIN programas_compartidos pc ON pc.institucion_id = pi.institucion_id
      JOIN instituciones i ON i.id = pc.institucion_id AND i.portal_activo = TRUE
      JOIN teacher_programs t ON t.programa_compartido_id = pc.id AND t.personal = TRUE
      WHERE pi.user_id = ${userId} AND t.id = ${programId} AND pi.hasta >= ${diaArgentino(ahora)}::date
      ORDER BY pi.hasta DESC
      LIMIT 1
    `) as { hasta: string | null; alcance?: string }[]
    if (!f?.hasta) return null
    return { hasta: f.hasta, alcance: f.alcance === 'cuatrimestral' ? 'cuatrimestral' : 'mesa_todas' }
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    // Una lectura (la pantalla, generar) no se cae por esto: sin pase y a Sentry. El webhook escribe con `acreditarPaseDelInstituto`, que sí lanza.
    captureRouteFailure(error, { endpoint: 'autodidacta-pase-del-instituto', operation: 'leer-pase-vigente' })
    return null
  }
}

/**
 * COM4d · Qué pases del instituto se ofrecen en esta materia: nada durante el piloto, con un pase vigente, sin precios, sin calendario o con el examen de la materia ya pasado (I1).
 * Cualquier falla de la lectura es «ninguno»: la pantalla queda como antes (falla hacia lo que ya funciona: sin ofertas vuelve el pase de siempre).
 */
async function ofertasDeLaMateria(programId: number, ahora: Date, paseVigente: boolean, fechaExamen: string | null): Promise<OfertaDelPase[]> {
  if (paseVigente || pilotoVigente(process.env, ahora)) return []
  try {
    const instituto = await leerCalendarioDeLaMateria(programId)
    if (!instituto) return []
    return ofertasDelInstituto({ env: process.env, calendario: instituto.calendario, hoy: ahora, piloto: false, paseVigente: false, descuentoInstituto: descuentoDelInstituto(process.env), fechaExamen })
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'autodidacta-ofertas', operation: 'ofertas-del-instituto' })
    return []
  }
}

/**
 * COM4c · Los pases vigentes de esta persona para esta materia, por separado: el de la materia (`pase_hasta`) y el del instituto. Para
 * no cobrar de nuevo lo que ya cubre. Un pedido de otra persona o de una materia que no existe da todo null.
 */
export async function pasesVigentes(userId: string, programId: number, ahora: Date = new Date()): Promise<{ deLaMateria: string | null; delInstituto: string | null }> {
  const [f] = (await sql`
    SELECT to_jsonb(teacher_programs) ->> 'pase_hasta' AS pase_hasta
    FROM teacher_programs WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE
  `) as { pase_hasta: string | null }[]
  if (!f) return { deLaMateria: null, delInstituto: null }
  const deLaMateria = f.pase_hasta && paseVigente(f.pase_hasta, ahora) ? String(f.pase_hasta).slice(0, 10) : null
  return { deLaMateria, delInstituto: (await paseDelInstitutoVigente(userId, programId, ahora))?.hasta ?? null }
}

type Usos = Partial<Record<TipoDeResultado, number>>

/**
 * C457 · Los usos de varias materias en una consulta, para quien después llama a `accesoParaGenerar` por cada una. Una materia
 * sin usos sale vacía. Si la lectura falla, `undefined`: cada materia lee los suyos, como antes.
 */
export async function leerUsosPorMateria(userId: string, programIds: number[]): Promise<Map<number, Usos> | undefined> {
  try {
    const filas = (await sql`
      SELECT program_id, tipo, COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${userId} AND program_id = ANY(${programIds}) GROUP BY program_id, tipo
    `) as { program_id: number; tipo: TipoDeResultado; n: number }[]
    const porMateria = new Map<number, Usos>(programIds.map((id) => [id, {}]))
    for (const f of filas) {
      const usos = porMateria.get(Number(f.program_id))
      if (usos) usos[f.tipo] = Number(f.n)
    }
    return porMateria
  } catch {
    return undefined
  }
}

async function accesoConUsos(userId: string, programId: number, paseHasta: string | null, ahora: Date, deInstituto = false, leido?: { hasta: string } | null, usosLeidos?: Usos): Promise<Acceso> {
  // COM4c: con un pase del instituto vigente, el de la materia o el del instituto, el que dure más. `leido`: ya leído por quien llama (undefined: se lee acá).
  if (deInstituto) {
    const delInstituto = (leido === undefined ? await paseDelInstitutoVigente(userId, programId, ahora) : leido)?.hasta ?? null
    if (delInstituto && (!paseHasta || String(paseHasta).slice(0, 10) < delInstituto)) paseHasta = delInstituto
  }
  try {
    let usos = usosLeidos
    if (!usos) {
      const filas = (await sql`
        SELECT tipo, COUNT(*)::int AS n FROM autodidacta_usos WHERE user_id = ${userId} AND program_id = ${programId} GROUP BY tipo
      `) as { tipo: TipoDeResultado; n: number }[]
      usos = Object.fromEntries(filas.map((f) => [f.tipo, Number(f.n)])) as Usos
    }
    return accesoALaMateria({ paseHasta, usos, hoy: ahora })
  } catch (error) {
    if (faltaLaMigracion(error)) return SIN_LIMITE
    throw error
  }
}

/**
 * E2 · Para generar: la materia personal de ESTE alumno y lo que le queda. null
 * si no es suya (o no es personal). `ajena: true` si es la materia personal de
 * otra persona: nadie genera con ella.
 */
export async function accesoParaGenerar(
  userId: string,
  programId: number,
  ahora = new Date(),
  /** Los usos ya leídos en lote (`leerUsosPorMateria`), de este alumno y esta materia; sin ellos se leen acá. */
  usosLeidos?: Usos,
): Promise<{ personal: false } | { personal: true; ajena: true } | { personal: true; ajena: false; acceso: Acceso }> {
  let filas: Record<string, unknown>[]
  try {
    filas = (await sql`
      SELECT user_id, to_jsonb(teacher_programs) ->> 'pase_hasta' AS pase_hasta,
             to_jsonb(teacher_programs) ->> 'programa_compartido_id' AS programa_compartido_id
      FROM teacher_programs
      WHERE id = ${programId} AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = true
    `) as Record<string, unknown>[]
  } catch (error) {
    if (faltaLaMigracion(error)) return { personal: false }
    throw error
  }
  const f = filas[0]
  if (!f) return { personal: false }
  if (String(f.user_id) !== userId) return { personal: true, ajena: true }
  // COM4a: la cuenta con una materia del instituto, durante el piloto, no tiene límite.
  if (f.programa_compartido_id && (await esDelPilotoGratis(programId, ahora))) return { personal: true, ajena: false, acceso: SIN_LIMITE }
  const acceso = await accesoConUsos(userId, programId, f.pase_hasta as string | null, ahora, Boolean(f.programa_compartido_id), undefined, usosLeidos)
  // COM5: el tope va acá, antes de que la ruta prepare el banco o llame al guard.
  return { personal: true, ajena: false, acceso: f.programa_compartido_id ? await conElBasico(userId, programId, acceso, ahora) : acceso }
}

/**
 * COM5 (C285, C286) · El básico gratis de la materia del instituto, con tope por mes. Solo si el tope está prendido
 * (`MAESTRIA_BASICO_TOPE=1`), el piloto terminó, no hay pase vigente (`acceso.pase`: el de la materia o el del instituto) y la materia es del
 * instituto. Reemplaza a `GRATIS`: lo que queda es el cupo menos lo usado desde el día 1.º del mes argentino (`autodidacta_usos.creado_el`).
 * El diagnóstico queda en la tabla al terminarlo y la práctica al generarla, así que la cuenta no pide nada más. Cualquier falla de
 * la lectura deja el acceso como estaba: un tope que se cae no puede cortarle el estudio a nadie.
 */
async function conElBasico(userId: string, programId: number, acceso: Acceso, ahora: Date): Promise<Acceso> {
  if (!topeDelBasicoPrendido(process.env) || acceso.pase !== null || pilotoVigente(process.env, ahora)) return acceso
  try {
    if (!(await institutoDeLaMateria(programId))) return acceso
    const filas = (await sql`
      SELECT tipo, COUNT(*)::int AS n FROM autodidacta_usos
      WHERE user_id = ${userId} AND program_id = ${programId} AND creado_el >= ${inicioDelMesAR(ahora)}::timestamptz
      GROUP BY tipo
    `) as { tipo: TipoDeResultado; n: number }[]
    const usosDelMes = Object.fromEntries(filas.map((r) => [r.tipo, Number(r.n)])) as Partial<Record<TipoDeResultado, number>>
    // L40-f: más lo que usó este mes en la misma materia del instituto con una cuenta que borró.
    for (const tipo of await tiposConservadosDelMes(userId, programId, ahora)) usosDelMes[tipo] = (usosDelMes[tipo] ?? 0) + 1
    const cupo = cupoDelBasico(process.env)
    const quedan = accesoDelBasico({ usosDelMes, cupo })
    // El simulacro sigue siendo del pase: se conserva lo que ya decía el acceso.
    return { pase: null, quedan: { diagnostico: quedan.diagnostico, practica: quedan.practica, simulacro: acceso.quedan.simulacro }, basico: { renuevaEl: renuevaEl(ahora), cupo } }
  } catch (error) {
    if (!faltaLaMigracion(error)) captureRouteFailure(error, { endpoint: 'autodidacta-basico', operation: 'usos-del-mes' })
    return acceso
  }
}

/** L40-f (H6) · Un uso del básico que sobrevive al borrado de la cuenta: sin la persona y sin su materia. */
export interface UsoDelBasico {
  programa_compartido_id: number
  tipo: TipoDeResultado
  /** ISO 8601. */
  creado_el: string
}

/** El mes más largo, que es lo único que mira el cupo. */
const DIAS_DE_USOS_QUE_SE_CONSERVAN = 31
const TOPE_DE_USOS_CONSERVADOS = 500
const TIPOS_DE_USO: readonly string[] = ['diagnostico', 'practica', 'simulacro']

/**
 * L40-f · Lo que se guarda en `cuentas_borradas.usos_del_basico` (087). Se llama ANTES de borrar la cuenta. No lanza: sin la 041 o
 * la 048 no hay nada que conservar, y ninguna falla puede impedir el borrado.
 */
export async function usosDelBasicoParaConservar(userId: string): Promise<UsoDelBasico[]> {
  try {
    const filas = (await sql`
      SELECT to_jsonb(p) ->> 'programa_compartido_id' AS compartido, u.tipo, u.creado_el
      FROM autodidacta_usos u
      JOIN teacher_programs p ON p.id = u.program_id AND p.user_id = u.user_id
      WHERE u.user_id = ${userId} AND to_jsonb(p) ->> 'programa_compartido_id' IS NOT NULL
        AND p.personal = TRUE
        AND u.creado_el > NOW() - make_interval(days => ${DIAS_DE_USOS_QUE_SE_CONSERVAN})
      ORDER BY u.creado_el DESC
      LIMIT ${TOPE_DE_USOS_CONSERVADOS}
    `) as { compartido: string | number; tipo: TipoDeResultado; creado_el: string | Date }[]
    return filas.map((f) => ({ programa_compartido_id: Number(f.compartido), tipo: f.tipo, creado_el: new Date(f.creado_el).toISOString() }))
  } catch (error) {
    if (!faltaLaMigracion(error)) captureRouteFailure(error, { endpoint: 'autodidacta-basico', operation: 'usos-para-conservar' })
    return []
  }
}

/** L40-f · La lista conservada de esa marca. [] sin la 087, sin fila o si la lectura falla. No lanza. */
export async function usosDelBasicoConservados(marca: string): Promise<UsoDelBasico[]> {
  try {
    const filas = (await sql`SELECT usos_del_basico FROM cuentas_borradas WHERE marca = ${marca} LIMIT 1`) as { usos_del_basico: unknown }[]
    const lista = filas[0]?.usos_del_basico
    if (!Array.isArray(lista)) return []
    return (lista as (Partial<UsoDelBasico> | null)[]).filter(
      (u): u is UsoDelBasico =>
        Number.isInteger(u?.programa_compartido_id) && TIPOS_DE_USO.includes(String(u?.tipo)) && !Number.isNaN(Date.parse(String(u?.creado_el))),
    )
  } catch (error) {
    if (!faltaLaMigracion(error)) captureRouteFailure(error, { endpoint: 'autodidacta-basico', operation: 'usos-conservados' })
    return []
  }
}

/** Los tipos de los usos conservados de este mes en la materia del instituto de `programId`, uno por uso. Ante cualquier falla, []. */
async function tiposConservadosDelMes(userId: string, programId: number, ahora: Date): Promise<TipoDeResultado[]> {
  try {
    const [persona] = (await sql`SELECT email FROM users WHERE id = ${userId} LIMIT 1`) as { email: string | null }[]
    if (!persona?.email) return []
    const conservados = await usosDelBasicoConservados(marcaDeCuentaBorrada(persona.email))
    if (conservados.length === 0) return []
    const [materia] = (await sql`
      SELECT to_jsonb(teacher_programs) ->> 'programa_compartido_id' AS programa_compartido_id
      FROM teacher_programs WHERE id = ${programId} AND personal = TRUE LIMIT 1
    `) as { programa_compartido_id: string | null }[]
    const desde = Date.parse(inicioDelMesAR(ahora))
    return conservados
      .filter((u) => u.programa_compartido_id === Number(materia?.programa_compartido_id) && Date.parse(u.creado_el) >= desde)
      .map((u) => u.tipo)
  } catch (error) {
    if (!faltaLaMigracion(error)) captureRouteFailure(error, { endpoint: 'autodidacta-basico', operation: 'usos-conservados' })
    return []
  }
}

/**
 * L59 (K1) · Toma uno de los simulacros del día (día argentino, en todas las materias de la cuenta) ANTES de generar: cuenta y
 * anota en una sola transacción, con candado por cuenta, así dos pedidos en paralelo no pasan el tope. Devuelve el id del uso
 * anotado, o 'tope'. Si después no se entrega nada, se devuelve con `liberarSimulacro`. Sin la 041, undefined: sin tope ni reserva.
 */
export async function reservarSimulacro(userId: string, programId: number, tope: number, ahora: Date = new Date()): Promise<number | 'tope' | undefined> {
  const desde = `${diaArgentino(ahora)}T00:00:00-03:00`
  const candado = sql`SELECT pg_advisory_xact_lock(hashtextextended(${`simulacro:${userId}`}::text, 0))`
  const alta = sql`
    INSERT INTO autodidacta_usos (user_id, program_id, tipo)
    SELECT ${userId}, ${programId}, 'simulacro'
    WHERE (SELECT COUNT(*)::int FROM autodidacta_usos WHERE user_id = ${userId} AND tipo = 'simulacro' AND creado_el >= ${desde}) < ${tope}::int
    RETURNING id
  `
  try {
    const resultados = (await sql.transaction([candado, alta])) as { id: number }[][]
    const fila = resultados[1]?.[0]
    return fila ? Number(fila.id) : 'tope'
  } catch (error) {
    if (faltaLaMigracion(error)) return undefined
    throw error
  }
}

export async function liberarSimulacro(usoId: number): Promise<void> {
  await sql`DELETE FROM autodidacta_usos WHERE id = ${usoId}`
}

/** E2 · Anota un cuestionario generado (para contar lo gratis). Sin la 041, nada. */
export async function registrarUso(userId: string, programId: number, tipo: TipoDeResultado): Promise<void> {
  try {
    await sql`INSERT INTO autodidacta_usos (user_id, program_id, tipo) VALUES (${userId}, ${programId}, ${tipo})`
  } catch (error) {
    if (!faltaLaMigracion(error)) throw error
  }
}

/** E2 · Para pagar el pase: la materia personal de este alumno, con su fecha de examen. */
export async function materiaParaElPase(userId: string, programId: number): Promise<{ id: number; nombre: string; fechaExamen: string | null } | null> {
  try {
    const [f] = (await sql`
      SELECT id, subject_name, fecha_examen FROM teacher_programs
      WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
    `) as Record<string, unknown>[]
    if (!f) return null
    return { id: Number(f.id), nombre: String(f.subject_name), fechaExamen: fechaDeColumna(f.fecha_examen) }
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    throw error
  }
}

/**
 * E2 · Acredita el pase de la materia (lo llama el webhook al aprobarse un pago
 * `pase_alumno`): hasta el examen + 7. Si ya tenía un pase más largo, lo deja.
 * false si la materia no es de esa persona.
 */
export async function acreditarPase(userId: string, programId: number, ahora = new Date()): Promise<boolean> {
  const materia = await materiaParaElPase(userId, programId)
  if (!materia) return false
  return escribirPaseHasta(userId, programId, paseHastaPara(materia.fechaExamen, ahora))
}

/**
 * COM4c · Acredita el pase de UNA materia hasta un día fijo, el del turno que se pagó («una materia por mesa»). Mismo `GREATEST`
 * que `acreditarPase`: un pase más largo no se acorta. false si la materia no es de esa persona o el día no existe.
 */
export async function acreditarPaseHasta(userId: string, programId: number, hasta: string): Promise<boolean> {
  if (!fechaDeCalendarioValida(hasta)) return false
  const materia = await materiaParaElPase(userId, programId)
  if (!materia) return false
  return escribirPaseHasta(userId, programId, hasta)
}

async function escribirPaseHasta(userId: string, programId: number, hasta: string): Promise<boolean> {
  const filas = (await sql`
    UPDATE teacher_programs SET pase_hasta = GREATEST(COALESCE(pase_hasta, ${hasta}::date), ${hasta}::date), updated_at = NOW()
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE
    RETURNING id
  `) as unknown[]
  if (filas.length === 0) return false
  // U2: un pase nuevo se puede correr otra vez (sin la 043, no hay nada que limpiar).
  try {
    await sql`UPDATE teacher_programs SET pase_corrido_el = NULL WHERE id = ${programId} AND user_id = ${userId}`
  } catch (error) {
    if (!faltaLaMigracion(error)) throw error
  }
  return true
}

/**
 * COM4c · Acredita un pase de todas las materias (`mesa_todas` o `cuatrimestral`): una fila en `pases_del_instituto` (081), una sola por
 * pago (`ON CONFLICT (pago_id)`: dos avisos del mismo pago no la duplican). Vale para las materias de esa persona en ese instituto, también
 * las que empiece después. false sin la 081 o con datos que no sirven.
 */
export async function acreditarPaseDelInstituto(p: { userId: string; institucionId: number; alcance: AlcanceDelPase; turno: string; hasta: string; pagoId: number }): Promise<boolean> {
  if (!esAlcanceDeTodas(p.alcance) || !fechaDeCalendarioValida(p.hasta) || !Number.isSafeInteger(p.institucionId) || p.institucionId <= 0) return false
  if (!(await tieneLa081())) return false
  try {
    await sql`
      INSERT INTO pases_del_instituto (user_id, institucion_id, alcance, turno, hasta, pago_id)
      VALUES (${p.userId}, ${p.institucionId}, ${p.alcance}, ${p.turno}, ${p.hasta}::date, ${p.pagoId})
      ON CONFLICT (pago_id) DO NOTHING
    `
    return true
  } catch (error) {
    if (faltaLaMigracion(error)) return false
    throw error
  }
}

/**
 * Ronda U · U2 — Cambia la fecha del examen de la materia personal. Con el pase
 * vigente, lo corre a la fecha nueva + 7 días una sola vez por pase y nunca lo
 * acorta (`paseAlCambiarLaFecha`). null si la materia no es de esa persona.
 *
 * Válvula: sin la 043 (`pase_corrido_el`), la fecha se cambia igual y el pase
 * no se corre: no se puede saber si ya se corrió.
 */
export async function cambiarFechaDeExamen(
  userId: string,
  programId: number,
  fechaNueva: string,
  ahora = new Date(),
): Promise<{ fechaExamen: string; pase: string | null; resultado: CorrimientoDelPase } | null> {
  const [f] = (await sql`
    SELECT to_jsonb(teacher_programs) ->> 'pase_hasta' AS pase_hasta,
           to_jsonb(teacher_programs) ->> 'pase_corrido_el' AS pase_corrido_el,
           (to_jsonb(teacher_programs) ? 'pase_corrido_el') AS con_043
    FROM teacher_programs
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
  `) as Record<string, unknown>[]
  if (!f) return null
  await sql`UPDATE teacher_programs SET fecha_examen = ${fechaNueva}::date, updated_at = NOW() WHERE id = ${programId} AND user_id = ${userId}`
  const paseHasta = (f.pase_hasta as string | null) ?? null
  const calculo = paseAlCambiarLaFecha({ paseHasta, corridoEl: f.pase_corrido_el as string | null, fechaNueva, hoy: ahora })
  if (calculo.resultado === 'corrido' && f.con_043 === true) {
    const corridas = (await sql`
      UPDATE teacher_programs SET pase_hasta = ${calculo.paseHasta}::date, pase_corrido_el = NOW(), updated_at = NOW()
      WHERE id = ${programId} AND user_id = ${userId} AND pase_corrido_el IS NULL
      RETURNING id
    `) as unknown[]
    if (corridas.length > 0) return { fechaExamen: fechaNueva, pase: calculo.paseHasta, resultado: 'corrido' }
  }
  // Sin la 043 no se corre (lo conservador): se informa como ya corrido.
  const resultado: CorrimientoDelPase = calculo.resultado === 'corrido' ? 'ya-corrido' : calculo.resultado
  return { fechaExamen: fechaNueva, pase: paseHasta && paseVigente(paseHasta, ahora) ? paseHasta.slice(0, 10) : null, resultado }
}

/** LS24 · El nombre que se guarda: sin espacios de más; null si queda de menos de 2 o de más de 120 caracteres. */
export function nombreDeMateriaValido(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const limpio = valor
    .replace(/\s+/g, ' ') // saltos y tabs pasan a espacio antes de sacar los demás caracteres de control
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
  return limpio.length >= 2 && limpio.length <= 120 ? limpio : null
}

/** LS24 · Cambia sólo el nombre de la materia personal (no toca la fecha ni el pase). null si no es de esa persona. */
export async function cambiarNombreDeMateria(userId: string, programId: number, nombre: string): Promise<{ nombre: string } | null> {
  const filas = (await sql`
    UPDATE teacher_programs SET subject_name = ${nombre}, updated_at = NOW()
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
    RETURNING subject_name
  `) as Record<string, unknown>[]
  return filas.length > 0 ? { nombre: String(filas[0].subject_name) } : null
}

/**
 * CH1 · Cambia los temas de la materia personal: lo desmarcado sale de `units` y va a `pedagogy_profile.temasQuitados`
 * (con su unidad y posición), lo marcado de nuevo vuelve. Los nombres salen siempre de la base: del pedido solo vienen ids.
 * Nunca toca `autodidacta_resultados`. Un solo UPDATE con `user_id` e `id` en el WHERE; excluye programas compartidos y cursos.
 *
 *   - 'no_encontrada': no es de esa persona, o está archivada.
 *   - 'compartida': viene de un programa compartido o de un curso (el llamador responde 409).
 *   - 'sin_temas': ningún id coincide con un tema (el llamador responde 400).
 *   - 'cambio': los temas cambiaron entre la lectura y la escritura (409; no se pisa lo del otro lado).
 */
export async function cambiarTemasDeMateria(
  userId: string,
  programId: number,
  conservar: readonly string[],
): Promise<{ ok: true; unidades: number; temas: number; quitados: number } | { ok: false; motivo: 'no_encontrada' | 'compartida' | 'sin_temas' | 'cambio' }> {
  const [f] = (await sql`
    SELECT units, pedagogy_profile,
           to_jsonb(teacher_programs) ->> 'programa_compartido_id' AS programa_compartido_id,
           to_jsonb(teacher_programs) ->> 'curso_id' AS curso_id
    FROM teacher_programs
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
  `) as Record<string, unknown>[]
  if (!f) return { ok: false, motivo: 'no_encontrada' }
  if (f.programa_compartido_id || f.curso_id) return { ok: false, motivo: 'compartida' }
  const unidadesAntes = normalizeUnits(f.units)
  const perfil = (f.pedagogy_profile ?? {}) as Record<string, unknown>
  const reparto = repartirTemas(unidadesAntes, leerQuitados(perfil.temasQuitados), conservar)
  const temas = reparto.unidades.reduce((n, u) => n + u.topics.length, 0)
  const hayMarcado = reparto.unidades.some((u) => u.topics.some((t) => conservar.includes(t.id)))
  if (!hayMarcado || temas === 0) return { ok: false, motivo: 'sin_temas' }
  // Una sola sentencia: dueña, materia personal activa, sin programa compartido ni curso, y los temas como se leyeron.
  const filas = (await sql`
    UPDATE teacher_programs SET units = ${JSON.stringify(reparto.unidades)}::jsonb, pedagogy_profile = COALESCE(pedagogy_profile, '{}'::jsonb) || jsonb_build_object('temasQuitados', ${JSON.stringify(reparto.quitados)}::jsonb), updated_at = NOW()
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
      AND to_jsonb(teacher_programs) ->> 'programa_compartido_id' IS NULL
      AND to_jsonb(teacher_programs) ->> 'curso_id' IS NULL
      AND units = ${JSON.stringify(f.units)}::jsonb
    RETURNING id
  `) as unknown[]
  if (filas.length === 0) return { ok: false, motivo: 'cambio' }
  return { ok: true, unidades: reparto.unidades.length, temas, quitados: reparto.quitados.length }
}

/**
 * CO1 · Suma temas escritos a la materia personal (`sumarTemas`). Mismos permisos y mismo `WHERE` que `cambiarTemasDeMateria`:
 * un solo UPDATE con `units` como se leyó. No toca `temasQuitados` ni `autodidacta_resultados`. Si no hay nada que sumar
 * (todo ya estaba) no escribe.
 *
 *   - 'no_encontrada' / 'compartida' / 'cambio': como en `cambiarTemasDeMateria`.
 *   - 'tope', 'unidad_inexistente', 'sin_temas': los de `sumarTemas` (el llamador responde 400).
 */
export async function agregarTemasAMateria(
  userId: string,
  programId: number,
  pedido: readonly GrupoParaSumar[],
): Promise<{ ok: true; sumados: number; yaEstaban: number; enOtraUnidad: TemaEnOtraUnidad[]; unidades: number } | { ok: false; motivo: 'no_encontrada' | 'compartida' | 'cambio' | 'tope' | 'unidad_inexistente' | 'sin_temas' }> {
  const [f] = (await sql`
    SELECT units, pedagogy_profile,
           to_jsonb(teacher_programs) ->> 'programa_compartido_id' AS programa_compartido_id,
           to_jsonb(teacher_programs) ->> 'curso_id' AS curso_id
    FROM teacher_programs
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
  `) as Record<string, unknown>[]
  if (!f) return { ok: false, motivo: 'no_encontrada' }
  if (f.programa_compartido_id || f.curso_id) return { ok: false, motivo: 'compartida' }
  const unidadesAntes = normalizeUnits(f.units)
  const perfil = (f.pedagogy_profile ?? {}) as Record<string, unknown>
  const suma = sumarTemas(unidadesAntes, leerQuitados(perfil.temasQuitados), pedido)
  if (!suma.ok) return suma
  if (suma.sumados === 0) return { ok: true, sumados: 0, yaEstaban: suma.yaEstaban, enOtraUnidad: suma.enOtraUnidad, unidades: suma.unidades.length }
  const filas = (await sql`
    UPDATE teacher_programs SET units = ${JSON.stringify(suma.unidades)}::jsonb, updated_at = NOW()
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status = 'active'
      AND to_jsonb(teacher_programs) ->> 'programa_compartido_id' IS NULL
      AND to_jsonb(teacher_programs) ->> 'curso_id' IS NULL
      AND units = ${JSON.stringify(f.units)}::jsonb
    RETURNING id
  `) as unknown[]
  if (filas.length === 0) return { ok: false, motivo: 'cambio' }
  return { ok: true, sumados: suma.sumados, yaEstaban: suma.yaEstaban, enOtraUnidad: suma.enOtraUnidad, unidades: suma.unidades.length }
}

/**
 * BK3 · «Aprobé»: archiva la materia personal (sale de la lista principal; se ve en «Archivadas»). Con
 * `archivar: false` la vuelve a la lista. Solo la dueña: ajena o inexistente, null. No borra nada de lo
 * que hizo. Usa `status = 'archived'`, sin columna nueva ni migración.
 *
 * BZ1 (076) · Archivar es salir del curso: si la materia estaba en uno, la MISMA transacción suelta el curso y apaga el consentimiento
 * (`curso_id = NULL, compartir_con_profe = FALSE, retirado_en = NOW()`). Desarchivar no la devuelve al curso. Una materia sin curso
 * no cambia su consentimiento de BR3.
 */
export async function archivarMateria(userId: string, programId: number, archivar: boolean): Promise<{ archivada: boolean } | null> {
  // Idempotente: archivar dos veces (o desarchivar dos veces) no da 404; el dueño lo garantizan user_id y personal.
  const hasta = archivar ? 'archived' : 'active'
  const cambiar = () => sql`
    UPDATE teacher_programs SET status = ${hasta}, updated_at = NOW()
    WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND status IN ('active', 'archived')
    RETURNING id
  `
  let filas: unknown[]
  if (archivar && (await tieneLa076())) {
    const [, archivada] = (await sql.transaction([
      sql`
        UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END, updated_at = NOW()
        WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE AND curso_id IS NOT NULL
      `,
      cambiar(),
    ])) as unknown[][]
    filas = archivada
  } else {
    filas = (await cambiar()) as unknown[]
  }
  return filas.length > 0 ? { archivada: archivar } : null
}

/**
 * Guarda el resultado de un diagnóstico, una práctica o un simulacro. false si la materia no es suya.
 *
 * CC2 · Solo guarda los temas del temario de la materia y con totales dentro del techo (`depurarResultados`).
 * Devuelve 'ilegible' solo si un total pasa el techo (no se guarda nada). Sin temas válidos guarda la fila con `por_tema: []`. Cada tema
 * descartado se anota solo con el conteo (sin nombres ni datos del alumno).
 */
export async function guardarResultado(
  userId: string,
  programId: number,
  tipo: TipoDeResultado,
  porTema: ResultadoDeTema[],
  nota: number | null,
  /**
   * CQ1-M1: guarda el diagnóstico SOLO si hay más cobros de diagnóstico que diagnósticos guardados (un cobro viejo sin
   * consumir). Candado y chequeo van en la misma transacción que el INSERT: dos pedidos a la vez consumen un solo cobro.
   */
  opciones: { soloConCobroViejoSinConsumir?: boolean } = {},
): Promise<boolean | 'ilegible'> {
  const [materia] = (await sql`
    SELECT units FROM teacher_programs WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE
  `) as Record<string, unknown>[]
  if (!materia) return false
  const temario = normalizeUnits(materia.units).flatMap((u) => u.topics.map((t) => t.name))
  // El mismo criterio que `anclarTema`: un nombre parecido se lleva al tema del temario; con un solo tema, todo es de ese tema.
  const unico = new Set(temario).size === 1 ? temario[0] : null
  const mapeado = porTema.map((t) => {
    const del = temaDelPrograma(t.tema, temario) ?? unico
    return del ? { ...t, tema: del } : t
  })
  const depurado = depurarResultados(mapeado, temario)
  if (depurado.descartados > 0) {
    captureRouteFailure(new Error('autodidacta: resultado con temas fuera del temario'), {
      endpoint: '/api/autodidacta/[id]/resultados',
      status: 400,
      operation: 'descartados',
      detalle: { descartados: depurado.descartados },
    })
  }
  // Sin temas válidos igual se guarda la fila (por_tema vacío): los contadores y «hizo el diagnóstico» tienen que avanzar. Solo el techo es 400.
  if (!depurado.ok && depurado.motivo === 'techo') return 'ilegible'
  const guardar = depurado.ok ? depurado.validos : []
  if (opciones.soloConCobroViejoSinConsumir) {
    try {
      const r = (await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${`uso-diagnostico:${userId}:${programId}`}::text, 0))`,
        sql`
          INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, nota)
          SELECT ${userId}, id, ${tipo}, ${JSON.stringify(guardar)}, ${nota}
          FROM teacher_programs
          WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE
            AND (SELECT COUNT(*) FROM autodidacta_usos WHERE user_id = ${userId} AND program_id = ${programId} AND tipo = 'diagnostico')
              > (SELECT COUNT(*) FROM autodidacta_resultados WHERE user_id = ${userId} AND program_id = ${programId} AND tipo = 'diagnostico')
          RETURNING id
        `,
      ])) as unknown[][]
      return Array.isArray(r[1]) && r[1].length > 0
    } catch (error) {
      if (faltaLaMigracion(error)) return false
      throw error
    }
  }
  const filas = (await sql`
    INSERT INTO autodidacta_resultados (user_id, program_id, tipo, por_tema, nota)
    SELECT ${userId}, id, ${tipo}, ${JSON.stringify(guardar)}, ${nota}
    FROM teacher_programs WHERE id = ${programId} AND user_id = ${userId} AND personal = TRUE
    RETURNING id
  `) as unknown[]
  return filas.length > 0
}
