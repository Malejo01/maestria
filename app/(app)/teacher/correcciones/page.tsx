import { redirect } from 'next/navigation'
import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { Correcciones } from '@/components/docente/correcciones'
import { CortasParaRevisar } from '@/components/docente/cortas-para-revisar'
import { getTeacherViewer } from '@/lib/auth-session'
import { ensayosParaCorregir } from '@/lib/correcciones-server'
import { cortasParaRevisar, type CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { FiltroDeRevision } from '@/components/docente/filtro-de-revision'
import { filtroDeRevision, filtrarPorIntentos } from '@/lib/revision-del-alumno'
import { idPositivoDeConsulta } from '@/lib/id-valido'
import { intentosDelAlumnoEnLaTarea, preguntasErradasDelAlumno, repasoDeLaTarea } from '@/lib/revision-del-alumno-server'
import { PreguntasErradas } from '@/components/docente/preguntas-erradas'
import type { PreguntaErrada } from '@/lib/preguntas-erradas'
import { ENSAYO, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.correcciones }

export const dynamic = 'force-dynamic'

/** Ronda W · W5 — Las respuestas largas que esperan la corrección del docente. */
export default async function CorreccionesPage({ searchParams }: { searchParams?: Promise<{ alumno?: string | string[]; tarea?: string | string[] }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) redirect('/teacher')
  // CE5 · Con ?alumno=&tarea= (desde la ficha o la planilla de la tarea): solo lo de ese alumno en esa tarea, y solo si la tarea es de esta docente.
  // EQB37.2 · El filtro va también a las consultas: con más de 200 pendientes, lo buscado no queda afuera del tope.
  const consulta = (await searchParams) ?? {}
  const filtro = filtroDeRevision(consulta)
  // EQD6.1 · `?tarea=` sola no recorta lo que se lee: la lista arranca en esa tarea y se puede volver a «Todas».
  const tareaInicial = filtro ? undefined : idPositivoDeConsulta(consulta.tarea)?.toString()
  const lectura = await ensayosParaCorregir(teacher.id, filtro)
  const disponible = lectura.disponible
  let ensayos = lectura.ensayos
  // BO3: las cortas que corrigió la IA. Si la lectura falla, esa sección lo dice y las largas siguen andando.
  let cortas: CortaParaRevisar[] = []
  let cortasDisponibles = true
  try {
    cortas = await cortasParaRevisar(teacher.id, filtro)
  } catch {
    cortasDisponibles = false
  }
  const claveDelFiltro = filtro ? `${filtro.alumnoId}|${filtro.asignacionId}` : 'todas'
  let delAlumno: Awaited<ReturnType<typeof intentosDelAlumnoEnLaTarea>> | null = null
  let erradas: PreguntaErrada[] = []
  let repaso: Awaited<ReturnType<typeof repasoDeLaTarea>> = null
  if (filtro) {
    try {
      delAlumno = await intentosDelAlumnoEnLaTarea(teacher.id, filtro)
      cortas = filtrarPorIntentos(cortas, delAlumno.intentos)
      ensayos = filtrarPorIntentos(ensayos, delAlumno.intentos)
      // CE7a · Solo lectura; si esta lectura falla, lo demás sigue andando.
      // CO3 · Con el cuestionario de la docente (si es suyo y tiene materia) cada errada puede llevar su clave; si falla, sin repaso.
      repaso = await repasoDeLaTarea(teacher.id, filtro.asignacionId).catch(() => null)
      erradas = await preguntasErradasDelAlumno(teacher.id, filtro, repaso).catch(() => [])
    } catch {
      delAlumno = { intentos: new Set(), alumno: null, tarea: null }
      cortas = []
      ensayos = []
    }
  }
  // Con el filtro y sin nada para mirar, el aviso de arriba lo dice: no se repiten los vacíos de abajo.
  const sinNada = filtro !== null && cortas.length + ensayos.length === 0
  // CE5 · Las listas guardan su estado: con otra clave por filtro, «Ver las de todos» (navegación sin recarga) las vuelve a armar con lo nuevo.
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <PestanasDeTareas activa="corregir" />
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{ENSAYO.correcciones.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.detalle}</p>
      </header>
      {filtro && delAlumno && <FiltroDeRevision alumno={delAlumno.alumno} tarea={delAlumno.tarea} hayAlgo={!cortasDisponibles || !disponible || cortas.length + ensayos.length + erradas.length > 0} erradas={erradas.length} />}
      {/* EQB38.1: con filtro y sin largas no se arma la sección: lo primero son las cortas. EQB38.1b: si las largas no están disponibles, el aviso sigue. */}
      {disponible && (sinNada || (filtro && ensayos.length === 0)) ? null : disponible ? <Correcciones key={`ensayos-${claveDelFiltro}-${tareaInicial ?? ''}`} inicial={ensayos} tareaInicial={tareaInicial} /> : <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.noDisponible}</p>}
      {/* EQB38.2: si la lectura de las cortas falló, su aviso no es un vacío: se muestra igual. */}
      {(!sinNada || !cortasDisponibles) && <CortasParaRevisar key={`cortas-${claveDelFiltro}-${tareaInicial ?? ''}`} tareaInicial={tareaInicial} inicial={cortas} disponible={cortasDisponibles} />}
      {filtro && <PreguntasErradas preguntas={erradas} repaso={filtro && repaso ? { materiaId: repaso.materiaId, alumnoId: filtro.alumnoId, alumno: delAlumno?.alumno ?? null } : undefined} />}
    </div>
  )
}
