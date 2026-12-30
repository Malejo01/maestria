import { redirect } from 'next/navigation'
import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { Correcciones } from '@/components/docente/correcciones'
import { CortasParaRevisar } from '@/components/docente/cortas-para-revisar'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { ensayosParaCorregir } from '@/lib/correcciones-server'
import { cortasParaRevisar, type CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { FiltroDeAlumno, FiltroDeRevision } from '@/components/docente/filtro-de-revision'
import { AnclasDeCorrecciones } from '@/components/docente/anclas-de-correcciones'
import { idPositivoDeConsulta } from '@/lib/id-valido'
import { esperaRevision } from '@/lib/cortas-revisadas'
import { esDeUnaTarea, filtroDeRevision, filtrarPorIntentos, urlDeLaFicha } from '@/lib/revision-del-alumno'
import { intentosDelAlumnoEnLaTarea, nombreDelAlumno, preguntasErradasDelAlumno, repasoDeLaTarea } from '@/lib/revision-del-alumno-server'
import { PreguntasErradas } from '@/components/docente/preguntas-erradas'
import { CuentasDeCorrecciones, PendientesDelAlumno } from '@/components/docente/pendientes-del-alumno'
import { agruparErradas, type PreguntaErrada } from '@/lib/preguntas-erradas'
import { ANCLAS_DE_CORRECCIONES, ENSAYO, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.correcciones }

export const dynamic = 'force-dynamic'

/** Ronda W · W5 — Las respuestas largas que esperan la corrección del docente. */
export default async function CorreccionesPage({ searchParams }: { searchParams?: Promise<{ alumno?: string | string[]; tarea?: string | string[] }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) redirect('/teacher')
  // CE5 · Con ?alumno=&tarea= (desde la ficha o la planilla de la tarea): solo lo de ese alumno en esa tarea, y solo si la tarea es de esta docente.
  // L15-a · Con ?alumno= solo: todo lo pendiente de ese alumno, en todas sus tareas.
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
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'app/(app)/teacher/correcciones', operation: 'cortas' })
    cortasDisponibles = false
  }
  const claveDelFiltro = filtro ? `${filtro.alumnoId}|${filtro.asignacionId}` : 'todas'
  let delAlumno: Awaited<ReturnType<typeof intentosDelAlumnoEnLaTarea>> | null = null
  let erradas: PreguntaErrada[] = []
  // EQJ4 · «No hay respuestas para mirar» solo si se pudo leer.
  let falloDeLectura = false
  let repaso: Awaited<ReturnType<typeof repasoDeLaTarea>> = null
  // L15-a · Sin el nombre (de otra docente, o no se pudo leer) no se muestra nada. Cada caso dice lo suyo.
  let soloAlumno: { nombre: string | null; fallo: boolean } | null = null
  if (filtro && !esDeUnaTarea(filtro)) {
    try {
      soloAlumno = { nombre: await nombreDelAlumno(teacher.id, filtro.alumnoId), fallo: false }
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'app/(app)/teacher/correcciones', operation: 'nombre-del-alumno' })
      soloAlumno = { nombre: null, fallo: true }
    }
    if (soloAlumno.nombre === null) {
      cortas = []
      ensayos = []
    }
  }
  if (filtro && esDeUnaTarea(filtro)) {
    try {
      delAlumno = await intentosDelAlumnoEnLaTarea(teacher.id, filtro)
      cortas = filtrarPorIntentos(cortas, delAlumno.intentos)
      ensayos = filtrarPorIntentos(ensayos, delAlumno.intentos)
      // CE7a · Solo lectura; si esta lectura falla, lo demás sigue andando.
      // CO3 · Con el cuestionario de la docente (si es suyo y tiene materia) cada errada puede llevar su clave; si falla, sin repaso.
      repaso = await repasoDeLaTarea(teacher.id, filtro.asignacionId).catch(() => null)
      erradas = await preguntasErradasDelAlumno(teacher.id, filtro, repaso).catch((error) => {
        captureRouteFailure(error, { endpoint: 'app/(app)/teacher/correcciones', operation: 'erradas' })
        falloDeLectura = true
        return []
      })
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'app/(app)/teacher/correcciones', operation: 'intentos-del-alumno' })
      falloDeLectura = true
      delAlumno = { intentos: new Set(), alumno: null, tarea: null }
      cortas = []
      ensayos = []
    }
  }
  // Con el filtro y sin nada para mirar, el aviso de arriba lo dice: no se repiten los vacíos de abajo.
  const sinNada = filtro !== null && cortas.length + ensayos.length === 0
  const hayAlgo = !cortasDisponibles || !disponible || cortas.length + ensayos.length + erradas.length > 0
  // L15-c · Sin largas no van ni su párrafo ni su bloque (salvo que no haya nada: ahí queda su línea). Las anclas, solo con los dos tipos.
  const sinLargas = disponible && ensayos.length === 0
  const ocultarLargas = sinLargas && (filtro !== null || cortas.length > 0 || !cortasDisponibles)
  const cortasEnEspera = cortas.filter(esperaRevision).length
  // EQD6.1 · Con `?tarea=` sola, las anclas cuentan lo que se ve al llegar: lo de esa tarea o, si no hay, todo (igual que las listas).
  const largasALaVista = ensayos.filter((e) => String(e.tareaId) === tareaInicial).length || ensayos.length
  const cortasDeLaTarea = cortas.filter((c) => String(c.assignmentId) === tareaInicial)
  const cortasALaVista = cortasDeLaTarea.length > 0 ? cortasDeLaTarea.filter(esperaRevision).length : cortasEnEspera
  const conAnclas = largasALaVista > 0 && cortasALaVista > 0
  // L15-a · Con una lectura caída no se sabe: no se dice que está todo corregido.
  const hayPendiente = !disponible || !cortasDisponibles || ensayos.length + cortasEnEspera > 0
  // L27 · De un alumno en una tarea y sin nada en espera, el título no dice «para corregir».
  const soloRespuestasDe = filtro && esDeUnaTarea(filtro) && !hayPendiente ? delAlumno?.alumno : null
  // L17-a · La ficha a la que volver: solo si hay filtro y el alumno es conocido.
  const nombreFiltrado = soloAlumno?.nombre ?? delAlumno?.alumno ?? null
  const ficha = filtro && nombreFiltrado !== null ? { href: urlDeLaFicha(filtro.alumnoId), nombre: nombreFiltrado } : undefined
  // CE5 · Las listas guardan su estado: con otra clave por filtro, «Ver las de todos» (navegación sin recarga) las vuelve a armar con lo nuevo.
  const contenido = (
    <>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{soloRespuestasDe ? ENSAYO.correcciones.tituloDe(soloRespuestasDe) : ENSAYO.correcciones.titulo}</h1>
        {!sinLargas && <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.detalle}</p>}
      </header>
      {filtro && delAlumno && <FiltroDeRevision alumno={delAlumno.alumno} tarea={delAlumno.tarea} hayAlgo={hayAlgo} falloDeLectura={falloDeLectura} erradas={agruparErradas(erradas).length} fichaHref={ficha?.href} />}
      {soloAlumno && <FiltroDeAlumno alumno={soloAlumno.nombre} hayPendiente={hayPendiente} falloDeLectura={soloAlumno.fallo} sinSaber={!disponible || !cortasDisponibles} fichaHref={ficha?.href} />}
      {conAnclas && <AnclasDeCorrecciones largas={largasALaVista} cortas={cortasALaVista} />}
      {/* EQB38.1: con filtro y sin largas no se arma la sección: lo primero son las cortas. EQB38.1b: si las largas no están disponibles, el aviso sigue. */}
      {!disponible ? (
        <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.noDisponible}</p>
      ) : ocultarLargas ? null : (
        <section id="largas" className="scroll-mt-20 space-y-4">
          {conAnclas && (
            <h2 id="largas-titulo" tabIndex={-1} className="titulo-l text-texto">
              {ANCLAS_DE_CORRECCIONES.tituloDeLargas}
            </h2>
          )}
          <Correcciones key={`ensayos-${claveDelFiltro}-${tareaInicial ?? ''}`} inicial={ensayos} tareaInicial={tareaInicial} nivelDeConsigna={conAnclas ? 3 : 2} ficha={ficha} />
        </section>
      )}
      {/* EQB38.2: si la lectura de las cortas falló, su aviso no es un vacío: se muestra igual. */}
      {(!sinNada || !cortasDisponibles) && <CortasParaRevisar key={`cortas-${claveDelFiltro}-${tareaInicial ?? ''}`} tareaInicial={tareaInicial} inicial={cortas} disponible={cortasDisponibles} />}
      {filtro && esDeUnaTarea(filtro) && <PreguntasErradas preguntas={erradas} repaso={filtro && repaso ? { materiaId: repaso.materiaId, alumnoId: filtro.alumnoId, alumno: delAlumno?.alumno ?? null } : undefined} />}
    </>
  )
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6">
      <PestanasDeTareas activa="corregir" />
      <CuentasDeCorrecciones key={`cuentas-${claveDelFiltro}`}>
      {/* L17-a · Con el filtro, el encabezado y las listas comparten cuántas quedan. */}
      {filtro ? (
        <PendientesDelAlumno key={claveDelFiltro} largas={ensayos.length} cortas={cortasEnEspera} ficha={ficha}>
          {contenido}
        </PendientesDelAlumno>
      ) : (
        contenido
      )}
      </CuentasDeCorrecciones>
    </div>
  )
}
