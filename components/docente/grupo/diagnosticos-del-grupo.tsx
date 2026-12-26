'use client'

import { fechaCortaAR } from '@/lib/fecha-ar'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { useCallback, useState } from 'react'
import { ChevronRight, Lock } from 'lucide-react'
import { AccionesDeCuestionario } from '@/components/docente/acciones-de-cuestionario'
import { AprobarDiagnostico } from '@/components/docente/grupo/aprobar-diagnostico'
import { MandarPractica } from '@/components/docente/reparto/mandar-practica'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { ChipTema } from '@/components/sistema/chip-tema'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { aciertoDeAlumno, tipoDeDiagnostico, type ResultadoDeAlumno } from '@/lib/diagnostico-alumnos'
import type { EstadoDeTema } from '@/lib/diagnostico-resultados'
import type { EstadoTema } from '@/lib/alumnos-docente'
import { pedirJson } from '@/lib/pedir-json'
import { etiquetasDeTareas } from '@/lib/etiqueta-de-tarea'
import { MIS_GRUPOS, PAGINA_DEL_GRUPO, vocabularioDe, type Vocabulario } from '@/lib/textos'
import type { DiagnosticoDelGrupo } from '@/lib/diagnostico-grupo-server'
import type { ProgramUnit } from '@/lib/types'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

const T = MIS_GRUPOS.seguimiento
const A = T.alumnos

/** El color del chip: acertó en verde, falló en naranja, sin respuesta en gris. El estado va escrito igual. */
const CHIP: Record<EstadoDeTema, EstadoTema> = { acerto: 'dominado', fallo: 'flojo', no_respondio: 'sin_datos' }

export interface DatosDeDiagnosticos {
  disponible: boolean
  grupo?: { classroomId: number; materiaId: number; materia: string; unidades: ProgramUnit[] }
  diagnosticos?: DiagnosticoDelGrupo[]
}

/** L4: los diagnósticos y prácticas del grupo, y lo que hace falta para armar otro. */
export function useDiagnosticosDelGrupo(grupoId: number) {
  const [datos, setDatos] = useState<DatosDeDiagnosticos | null>(null)
  const leer = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<DatosDeDiagnosticos>(`/api/teacher/grupos/${grupoId}/diagnosticos`)
    if (!sigueVigente(v)) return
    setDatos('error' in respuesta ? { disponible: false } : respuesta.data)
  }, [grupoId])
  useCargaInicial(leer)
  return { datos, leer }
}

const fechaCorta = (iso: string) => fechaCortaAR(iso)

/** M3: la pestaña Diagnósticos (lo de L4, que antes vivía plegado en la tarjeta). */
export function DiagnosticosDelGrupo({
  grupoId,
  diagnosticos,
  alCambiar,
  cargando = false,
  alArmar,
  cerrado = false,
  particular = false,
  vocabulario: v = vocabularioDe(null),
}: {
  /** EQB19.1 · Docente particular: «la materia» o «tus alumnos» en lugar de «grupo». */
  particular?: boolean
  /** EQB19.1 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
  grupoId: number
  diagnosticos: DiagnosticoDelGrupo[]
  /** AG4 · El primer paso del vacío: abre «Armar diagnóstico» de la página del grupo. */
  alArmar?: () => void
  /** AD1: todavía se está leyendo: se muestra la espera, nunca el vacío. */
  cargando?: boolean
  /** AD1: se aprobó un cuestionario o se cerró un diagnóstico: que la pestaña se vuelva a leer. */
  alCambiar: () => void
  /** AG4 · Con el grupo cerrado el vacío dice por qué no hay botón. */
  cerrado?: boolean
}) {
  // AG7: dos cuestionarios con el mismo título (de dos diagnósticos) se distinguen por la fecha y las preguntas.
  const todos = diagnosticos.flatMap((d) => d.cuestionarios.map((c) => ({ id: c.id, titulo: c.titulo, creada: d.creadoEl, preguntas: c.preguntas })))
  const nombres = etiquetasDeTareas(todos)
  const etiquetas = new Map(todos.map((t, i) => [t.id, nombres[i]]))
  return (
    <section className="flex flex-col gap-6 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <ComoFunciona guia="diagnostico" className="self-end" />
      {cargando ? (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando /> {T.cargando}
        </p>
      ) : diagnosticos.length === 0 ? (
        <EstadoVacio
          nivel="h2"
          className="border-0 p-0"
          titulo={PAGINA_DEL_GRUPO.diagnosticos.vacio.titulo}
          detalle={cerrado ? (particular ? PAGINA_DEL_GRUPO.diagnosticos.vacio.cerradoParticular : v(PAGINA_DEL_GRUPO.diagnosticos.vacio.cerrado)) : PAGINA_DEL_GRUPO.diagnosticos.vacio.detalle}
          accion={alArmar && <Boton onClick={alArmar}>{PAGINA_DEL_GRUPO.diagnosticos.vacio.armar}</Boton>}
        />
      ) : (
        diagnosticos.map((d) => <SeguimientoDeDiagnostico key={d.id} diagnostico={d} grupoId={grupoId} alCambiar={alCambiar} etiquetas={etiquetas} sinAlumnos={particular ? A.sinAlumnosParticular : v(A.sinAlumnos)} />)
      )}
    </section>
  )
}

/** L4: por cuestionario, cuántos lo hicieron; por tema, cuántos lo acertaron. */
function SeguimientoDeDiagnostico({
  diagnostico: d,
  grupoId,
  alCambiar,
  etiquetas,
  sinAlumnos,
}: {
  sinAlumnos: string
  diagnostico: DiagnosticoDelGrupo
  grupoId: number
  alCambiar: () => void
  etiquetas: Map<number, string>
}) {
  return (
    <article className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="nota font-semibold text-texto-suave">
          {T.tipo[tipoDeDiagnostico(d.cuestionarios.map((c) => c.titulo), d.cuestionarios.map((c) => c.variante))]} · {T.armado(fechaCorta(d.creadoEl), d.modo)}
        </p>
        <span className="nota rounded-full border border-borde px-2 py-0.5 text-texto-suave">{T.estado[d.estado]}</span>
        {d.estado === 'abierto' && <CerrarDiagnostico diagnosticoId={d.id} alCerrar={alCambiar} />}
      </div>
      {d.estado === 'cerrado' && (
        <p className="nota flex items-center gap-2 text-texto-suave">
          <Lock aria-hidden="true" className="size-4 shrink-0" strokeWidth={TRAZO_ICONO} />
          {T.cerrado}
        </p>
      )}
      <ul role="list" className="flex flex-col">
        {d.cuestionarios.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-borde py-2 last:border-b-0">
            <span className="min-w-0 flex-1 basis-48">
              <span className="cuerpo-s block text-texto">{etiquetas.get(c.id) ?? c.titulo}</span>
              <span className="nota block text-texto-suave">
                {c.estado === 'por_aprobar' ? T.cuestionarioSinAprobar(c.preguntas) : T.hicieron(c.preguntas, c.hicieron, c.total)}
              </span>
            </span>
            {c.estado === 'por_aprobar' && (
              <AprobarDiagnostico quizId={c.id} diagnosticoId={d.id} titulo={etiquetas.get(c.id) ?? c.titulo} alAprobar={alCambiar} />
            )}
            <AccionesDeCuestionario
              quizId={c.id}
              titulo={etiquetas.get(c.id) ?? c.titulo}
              consulta={`grupo=${grupoId}`}
              acciones={c.estado === 'por_aprobar' ? ['verComoAlumno'] : ['revisar', 'verComoAlumno', 'hacerlo', 'imprimir']}
            />
          </li>
        ))}
      </ul>
      {d.temas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.sinRespuestas}</p>
      ) : (
        <div>
          <h3 className="cuerpo-s font-bold text-texto">{T.porTema}</h3>
          <ul role="list" className="mt-2 flex flex-col gap-3">
            {d.temas.map((t) => {
              const porcentaje = t.rindieron > 0 ? Math.round((t.acertaron / t.rindieron) * 100) : 0
              return (
                <li key={t.temaId}>
                  <p className="cuerpo-s text-texto">{T.tema(t.nombre, t.acertaron, t.rindieron)}</p>
                  <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-superficie-base">
                    <div className="h-full rounded-full bg-accion" style={{ width: `${porcentaje}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <PorAlumno alumnos={d.alumnos} rindieron={d.rindieron} noRindieron={d.noRindieron} sinAsignar={d.estado === 'por_aprobar'} sinAlumnos={sinAlumnos} />
      {/* AD3: la práctica que le corresponde a cada uno; sólo si alguien ya lo rindió. */}
      {d.rindieron > 0 && <MandarPractica grupoId={grupoId} diagnosticoId={d.id} alCambiar={alCambiar} />}
    </article>
  )
}

/** AD1: «Cerrar diagnóstico», con la pregunta antes: no se vuelve a abrir desde acá. */
function CerrarDiagnostico({ diagnosticoId, alCerrar }: { diagnosticoId: number; alCerrar: () => void }) {
  const [abierto, setAbierto] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirmar() {
    setCerrando(true)
    setError(null)
    const respuesta = await pedirJson<{ ok: boolean }>(`/api/teacher/diagnosticos/${diagnosticoId}/cerrar`, { method: 'POST' })
    setCerrando(false)
    if ('error' in respuesta) {
      setError(T.cerrar.fallo)
      return
    }
    setAbierto(false)
    alCerrar()
  }

  return (
    <>
      <Boton variante="secundario" onClick={() => setAbierto(true)}>
        {T.cerrar.boton}
      </Boton>
      <Dialog open={abierto} onOpenChange={(siguiente) => !cerrando && setAbierto(siguiente)}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
          <DialogTitle className="text-texto">{T.cerrar.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.cerrar.detalle}</DialogDescription>
          {error && (
            <p className="nota text-flojo" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" onClick={() => setAbierto(false)} disabled={cerrando}>
              {T.cerrar.cancelar}
            </Boton>
            <Boton onClick={confirmar} disabled={cerrando}>
              {cerrando && <Cargando />}
              {cerrando ? T.cerrar.cerrando : T.cerrar.confirmar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

/**
 * AD1: alumno por alumno. Cada uno que lo rindió se abre para ver su acierto
 * tema por tema; los que no, quedan juntos al final. Los invitados cuentan igual.
 */
function PorAlumno({
  alumnos,
  rindieron,
  noRindieron,
  sinAsignar,
  sinAlumnos,
}: {
  sinAlumnos: string
  alumnos: ResultadoDeAlumno[]
  rindieron: number
  noRindieron: number
  /** Todo está por aprobar: todavía nadie pudo rendir nada, no hay nada que decir. */
  sinAsignar: boolean
}) {
  if (sinAsignar) return null
  if (alumnos.length === 0) return <p className="cuerpo-s text-texto-suave">{sinAlumnos}</p>
  const quienes = alumnos.filter((a) => a.estado !== 'no_rindio')
  const faltan = alumnos.filter((a) => a.estado === 'no_rindio')

  return (
    <div>
      <h3 className="cuerpo-s font-bold text-texto">{A.titulo}</h3>
      <p className="nota mt-1 text-texto-suave">{A.resumen(rindieron, rindieron + noRindieron)}</p>
      {quienes.length > 0 && <p className="nota text-texto-suave">{A.desplegar}</p>}
      {quienes.length > 0 && (
        <ul role="list" className="mt-2 flex flex-col">
          {quienes.map((a) => (
            <li key={a.userId} className="border-b border-borde last:border-b-0">
              <details className="group">
                <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-texto-suave transition-transform group-open:rotate-90" strokeWidth={TRAZO_ICONO} />
                  <span className="cuerpo-s min-w-0 flex-1 basis-40 text-texto">{a.nombre}</span>
                  {a.invitado && (
                    <span className="nota text-texto-suave" title={A.invitadoAyuda}>
                      {A.invitado}
                    </span>
                  )}
                  {a.estado === 'a_medias' && <span className="nota text-texto-suave">{A.aMedias}</span>}
                  <span className="nota tabular-nums text-texto-suave">{aciertoDeAlumno(a)}</span>
                </summary>
                <ul role="list" className="mb-3 flex flex-wrap gap-2">
                  {a.temas.map((t) => (
                    <li key={t.temaId}>
                      <ChipTema
                        tema={`${t.nombre} · ${t.resultado ? A.estadoTema[t.resultado.estado] : A.temaPendiente}`}
                        estado={t.resultado ? CHIP[t.resultado.estado] : 'sin_datos'}
                        anuncio={null}
                      />
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
      {faltan.length > 0 && (
        <div className="mt-3">
          <h4 className="nota font-semibold text-texto-suave">{A.noRindieron(faltan.length)}</h4>
          <p className="cuerpo-s mt-1 text-texto">
            {faltan.map((a) => (a.invitado ? `${a.nombre} (${A.invitado.toLowerCase()})` : a.nombre)).join(', ')}
          </p>
        </div>
      )}
    </div>
  )
}
