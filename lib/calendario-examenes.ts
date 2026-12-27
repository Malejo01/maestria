import { diasHasta, hoyArgentino } from '@/lib/preparacion'
import { CALENDARIO_DE_EXAMENES as T } from '@/lib/textos'
import { sinTildesYEspacios } from '@/lib/texto-comparable'

/**
 * AP4 · Calendario de exámenes: la parte pura. Toma las fechas que ya existen
 * (la preparación de cada alumno, AE) y arma los eventos por alumno y por curso,
 * y la grilla de un mes. No hay fecha de examen propia de un grupo: la del curso
 * es la de sus alumnos, agrupada por materia (un grupo por materia) y por día.
 * Los días que faltan se cuentan en hora de Argentina.
 */

export interface AlumnoParaCalendario {
  clave: string
  nombre: string
  examenes: { fecha: string | null; materiaId: number; materia: string }[]
  /** Temas que flojea (estado «flojo»), por materia. */
  flojosPorMateria: Record<number, string[]>
}

export interface EventoDeExamen {
  clave: string
  /** AAAA-MM-DD. */
  fecha: string
  /** Días desde hoy (Argentina): 0 es hoy. */
  dias: number
  /** El alumno, o la materia (curso). */
  titulo: string
  materia: string
  /** 0 = sin materia conocida: el link de armar tarea va sin materia. */
  materiaId: number
  /** Los alumnos de la fecha (curso) o el alumno (alumno). */
  alumnos: string[]
  flojos: string[]
}

export function fraseDeDias(dias: number): string {
  return dias <= 0 ? T.hoy : dias === 1 ? T.manana : T.faltan(dias)
}

const MAXIMO_DE_TEMAS = 3

function masRepetidos(listas: string[][]): string[] {
  const cuenta = new Map<string, number>()
  for (const lista of listas) for (const tema of new Set(lista)) cuenta.set(tema, (cuenta.get(tema) ?? 0) + 1)
  return [...cuenta]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, MAXIMO_DE_TEMAS)
    .map(([tema]) => tema)
}

const porFechaYTitulo = (a: EventoDeExamen, b: EventoDeExamen) =>
  a.fecha.localeCompare(b.fecha) || a.titulo.localeCompare(b.titulo, 'es')

export function armarEventos(
  alumnos: AlumnoParaCalendario[],
  ahora: Date = new Date(),
): { porAlumno: EventoDeExamen[]; porCurso: EventoDeExamen[] } {
  const porAlumno: EventoDeExamen[] = []
  const cursos = new Map<string, { evento: EventoDeExamen; flojos: string[][] }>()

  for (const alumno of alumnos) {
    for (const examen of alumno.examenes) {
      if (!examen.fecha) continue
      const dias = diasHasta(examen.fecha, ahora)
      if (dias < 0) continue
      // EQC8.5: sólo lo de la materia de este examen; sin materia conocida, nada.
      const flojos = alumno.flojosPorMateria[examen.materiaId] ?? []
      porAlumno.push({
        clave: `${alumno.clave}|${examen.materiaId}|${examen.fecha}`,
        fecha: examen.fecha,
        dias,
        titulo: alumno.nombre,
        materia: examen.materia,
        materiaId: examen.materiaId,
        alumnos: [alumno.nombre],
        flojos: flojos.slice(0, MAXIMO_DE_TEMAS),
      })
      const claveCurso = `${examen.materiaId}|${examen.fecha}`
      const actual = cursos.get(claveCurso)
      if (actual) {
        actual.evento.alumnos.push(alumno.nombre)
        actual.flojos.push(flojos)
      } else {
        cursos.set(claveCurso, {
          evento: {
            clave: `curso|${claveCurso}`,
            fecha: examen.fecha,
            dias,
            titulo: examen.materia || T.sinMateria,
            materia: examen.materia,
            materiaId: examen.materiaId,
            alumnos: [alumno.nombre],
            flojos: [],
          },
          flojos: [flojos],
        })
      }
    }
  }

  const porCurso = [...cursos.values()].map(({ evento, flojos }) => ({ ...evento, flojos: masRepetidos(flojos) }))
  return { porAlumno: porAlumno.sort(porFechaYTitulo), porCurso: porCurso.sort(porFechaYTitulo) }
}

export interface Mes {
  anio: number
  /** 1 a 12. */
  mes: number
}

export function mesDe(fecha: string): Mes {
  const [anio, mes] = fecha.split('-').map(Number)
  return { anio, mes }
}

export function mesesAdelante(mes: Mes, cuantos: number): Mes {
  const indice = mes.anio * 12 + (mes.mes - 1) + cuantos
  return { anio: Math.floor(indice / 12), mes: (indice % 12) + 1 }
}

export interface CeldaDelMes {
  fecha: string
  dia: number
  delMes: boolean
  esHoy: boolean
  eventos: EventoDeExamen[]
}

const aIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Las semanas del mes (lunes a domingo), completas con los días de los meses vecinos. */
export function armarMes(mes: Mes, eventos: EventoDeExamen[], hoy: string = hoyArgentino()): CeldaDelMes[][] {
  const primero = Date.UTC(mes.anio, mes.mes - 1, 1)
  const ultimo = Date.UTC(mes.anio, mes.mes, 0)
  const DIA = 86_400_000
  const lunesDelPrimero = primero - ((new Date(primero).getUTCDay() + 6) % 7) * DIA
  const semanas: CeldaDelMes[][] = []
  for (let inicio = lunesDelPrimero; inicio <= ultimo; inicio += 7 * DIA) {
    semanas.push(
      Array.from({ length: 7 }, (_, i) => {
        const ms = inicio + i * DIA
        const fecha = aIso(ms)
        return {
          fecha,
          dia: new Date(ms).getUTCDate(),
          delMes: ms >= primero && ms <= ultimo,
          esHoy: fecha === hoy,
          eventos: eventos.filter((e) => e.fecha === fecha),
        }
      }),
    )
  }
  return semanas
}

/** De lo que devuelve «Mis alumnos» (GET /api/teacher/alumnos) a lo que el calendario necesita. */
export function alumnosParaCalendario(
  alumnos: {
    clave: string
    nombre: string
    flojosPorMateria?: Record<number, string[]>
    examenes?: { preparacion: { fecha: string | null }; materiaId: number; materia: string }[]
  }[],
): AlumnoParaCalendario[] {
  return alumnos.map((a) => ({
    clave: a.clave,
    nombre: a.nombre,
    examenes: (a.examenes ?? []).map((e) => ({ fecha: e.preparacion?.fecha ?? null, materiaId: e.materiaId, materia: e.materia })),
    flojosPorMateria: a.flojosPorMateria ?? {},
  }))
}

const MAXIMO_VISIBLES = 2

/** Los temas flojos que se leen en la tarjeta: 2 y «y N más». */
export function resumirTemas(temas: string[]): { visibles: string[]; resto: number } {
  return { visibles: temas.slice(0, MAXIMO_VISIBLES), resto: Math.max(0, temas.length - MAXIMO_VISIBLES) }
}

/** «jueves 10 de diciembre». */
export function fechaLarga(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const diaDeSemana = (new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay() + 6) % 7
  return `${T.mes.dias[diaDeSemana]} ${dia} de ${T.mes.nombres[mes - 1]}`
}

/** El camino a armar la tarea de la materia, con los temas flojos para que lleguen tildados. */
export function linkDeTarea(materiaId: number, temasFlojos: string[] = []): string {
  const q = new URLSearchParams({ seccion: 'tareas', armar: '1' })
  if (materiaId > 0) q.set('materia', String(materiaId))
  for (const tema of temasFlojos) q.append('temas', tema)
  return `/teacher?${q.toString()}`
}

const sinTildes = sinTildesYEspacios

/** De los temas pedidos en la URL (ids o nombres) a los temas de la materia que hay que tildar. */
export function temasParaTildar(
  pedidos: string[],
  unidades: { topics: { id: string; name: string }[] }[],
): { id: string; name: string }[] {
  if (pedidos.length === 0) return []
  const claves = new Set(pedidos.map(sinTildes))
  const encontrados: { id: string; name: string }[] = []
  for (const unidad of unidades) {
    for (const t of unidad.topics) {
      if ((claves.has(sinTildes(t.name)) || claves.has(sinTildes(t.id))) && !encontrados.some((e) => e.id === t.id)) {
        encontrados.push({ id: t.id, name: t.name })
      }
    }
  }
  return encontrados
}
