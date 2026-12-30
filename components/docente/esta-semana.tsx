'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { SubirPrograma, useSubirPrograma } from '@/components/docente/subir-programa-diferido'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { aQuienSaludar, armarMensaje, linkDeWhatsApp, linkParaRecordar } from '@/lib/compartir-tarea'
import { MandarElLinkDelCurso, useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { rutaDePestana } from '@/lib/grupo-del-docente'
import { mensajeRecordatorioAlGrupo } from '@/lib/mensajes-whatsapp'
import { rutaParaArmarTarea, temaCorto } from '@/lib/alumnos-docente'
import { claseInicial, partesDelAlumno, repartirPorClase, textoParaCopiar, type CursoDeLaSemana, type FilaDeLaSemana } from '@/lib/esta-semana'
import { EVENTO_VER_DETALLE_SEMANA, useEstaSemana, type LecturaDeLaSemana } from '@/components/docente/use-esta-semana'
import { ESTA_SEMANA as T, ETIQUETAS_ACCESIBLES, MIS_ALUMNOS, vocabularioDe, ESTA_SEMANA_SIN_FALTANTES, TEMA_CON_MATERIA, CURSO_DEL_INSTITUTO } from '@/lib/textos'
import { MARGEN_LATERAL_DEL_REPORTE } from '@/lib/reserva-del-reporte'
import { cn } from '@/lib/utils'
import { useOrigen } from '@/hooks/use-origen'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

/**
 * AB5 · «Esta semana» en el panel: una frase («3 de tus 4 alumnos practicaron
 * esta semana. A Juan le falta logaritmos.»), una fila por alumno y «Copiar
 * resumen» para el WhatsApp del profe. Si nadie practicó, el link de la
 * última tarea para reenviarlo. Sin alumnos no se dibuja (el arranque guía).
 */
export function EstaSemana({
  refrescarCon,
  lectura,
  sinExamenes = false,
  sinAgregar = false,
  modalidad = null,
}: {
  refrescarCon?: unknown
  /** AG3 · La lectura ya hecha por el inicio del docente: no se vuelve a pedir. */
  lectura?: LecturaDeLaSemana
  /** AG3 · Los exámenes que se acercan ya están arriba, en «Para hoy». */
  sinExamenes?: boolean
  /** AQ2 · En «Hoy» el acceso grande «Agregar alumno» ya está arriba: sin segundo botón igual. */
  sinAgregar?: boolean
  /** AT6b · La modalidad de la docente: desempata qué pestaña abre primero y elige «grupos», «cursos» o «alumnos». */
  modalidad?: 'particular' | 'curso' | null
}) {
  const propia = useEstaSemana(refrescarCon, !lectura)
  const { datos, fallo, leer } = lectura ?? propia
  const [copiado, setCopiado] = useState<'nada' | 'resumen' | 'link' | 'fallo'>('nada')
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const subirPrograma = useSubirPrograma()
  // AG · En el celular la lista por alumno va plegada: la frase ya resume la semana.
  const [detalleAbierto, setDetalleAbierto] = useState(false)
  // AT2 · Con alumnos particulares y de curso, la pestaña que se mira.
  // AT6b · Abre en la que tiene más alumnos; la que elige la docente manda desde entonces.
  const [claseElegida, setClase] = useState<'particulares' | 'cursos' | null>(null)
  useEffect(() => {
    const abrir = () => setDetalleAbierto(true)
    window.addEventListener(EVENTO_VER_DETALLE_SEMANA, abrir)
    return () => window.removeEventListener(EVENTO_VER_DETALLE_SEMANA, abrir)
  }, [])

  const origen = useOrigen()
  // L59 (K9): en un grupo de un curso del instituto el mensaje lleva el link de la tarea; sin él, no hay mensaje.
  const delCurso = useEsGrupoDelCurso(datos?.ultimaTarea?.codigo)
  const sinLinkDelCurso = Boolean(delCurso) && !datos?.ultimaTarea?.asignacionId
  const mensaje = useMemo(() => {
    const tarea = datos?.ultimaTarea
    if (!tarea) return null
    const link = linkParaRecordar(origen, { codigo: tarea.codigo, asignacionId: tarea.asignacionId, delCurso: Boolean(delCurso) })
    if (link === null) return null
    return armarMensaje({
      ...(delCurso ? { pie: CURSO_DEL_INSTITUTO.porLaTarea.pie } : {}),
      nombre: aQuienSaludar(tarea.alumnos),
      temas: tarea.temas,
      materia: tarea.materia,
      link,
      hasta: tarea.hasta ? new Date(tarea.hasta) : null,
      desde: tarea.desde ? new Date(tarea.desde) : null,
    })
  }, [datos, origen, delCurso])

  // AG4 · Nunca en blanco: si falla la lectura o todavía no hay alumnos, lo dice y ofrece el paso.
  if (!datos && fallo) {
    return (
      <EstadoVacio
        data-esta-semana-vacia="error"
        titulo={T.titulo}
        detalle={T.fallo.detalle}
        accion={
          <Boton variante="secundario" onClick={() => void leer()}>
            {T.fallo.reintentar}
          </Boton>
        }
      />
    )
  }
  if (!datos) return null
  if (datos.resumen.total === 0) {
    return (
      <EstadoVacio
        data-esta-semana-vacia="sin-alumnos"
        titulo={T.titulo}
        detalle={datos.linkSinEntradas ? T.vacio.conTarea[modalidad === 'curso' ? 'curso' : 'particular'] : T.vacio.detalle}
        accion={
          sinAgregar ? undefined : (
            <Boton asChild>
              <Link href="/teacher?seccion=alumnos&vista=alumnos&agregar=1">{T.vacio.agregar}</Link>
            </Boton>
          )
        }
      />
    )
  }
  const { resumen } = datos
  // LS153 · Los que todavía no entraron con su link: para ellos la acción es el link, no un recordatorio.
  const sinEntrar = resumen.filas.filter((f) => f.todaviaNoEntro)
  // AT2 · Los cursos tienen su fila por curso; los particulares, uno por uno. Con una sola clase, sin pestañas.
  const cursos = datos.cursos ?? []
  const clases = repartirPorClase(resumen.filas)
  const conCursos = cursos.length > 0 && clases.cursos.length > 0
  const conPestanas = conCursos && clases.particulares.length > 0
  const clase = claseElegida ?? claseInicial(clases, modalidad)
  // Con cursos y sin particulares, lo único que se lista son los cursos; si no, los alumnos que no son de curso.
  const filasDeAlumnos = conCursos ? clases.particulares : resumen.filas

  async function copiar(texto: string, que: 'resumen' | 'link') {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(que)
    } catch {
      setCopiado('fallo')
    }
  }

  return (
    <Aparecer>
      <section aria-labelledby="esta-semana-titulo" className={cn('space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-5', MARGEN_LATERAL_DEL_REPORTE)} data-esta-semana>
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="esta-semana-titulo" className="cuerpo font-bold text-texto">
            {T.titulo}
          </h2>
          <p className="nota text-texto-suave">{modalidad === 'particular' || resumen.filas.every((f) => f.soloParticular) ? T.detalleSinGrupos : vocabularioDe(modalidad)(T.detalle)}</p>
        </div>
        <p className="cuerpo text-texto" data-frase>
          {resumen.frase}
        </p>

        {!sinExamenes && (datos.examenes?.length ?? 0) > 0 && (
          <ul role="list" aria-label={T.examenes} className="space-y-1" data-examenes>
            {(datos.examenes ?? []).map((examen) => (
              <li key={examen.clave} className="cuerpo-s font-semibold text-texto">
                {examen.frase}
              </li>
            ))}
          </ul>
        )}

        {conPestanas ? (
          <Tabs value={clase} onValueChange={(valor) => setClase(valor === 'cursos' ? 'cursos' : 'particulares')}>
            <TabsList aria-label={T.pestanas.etiqueta} className="h-auto w-full justify-start gap-1 rounded-md border border-borde bg-superficie-suave p-1 sm:w-fit">
              <TabsTrigger value="particulares" className={ESTILO_PESTANA}>
                {T.pestanas.particulares(clases.particulares.length)}
              </TabsTrigger>
              <TabsTrigger value="cursos" className={ESTILO_PESTANA}>
                {T.pestanas.cursos(cursos.length)}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="particulares" className="space-y-3">
              <DetalleDeAlumnos filas={filasDeAlumnos} abierto={detalleAbierto} alAlternar={() => setDetalleAbierto((v) => !v)} />
            </TabsContent>
            <TabsContent value="cursos">
              <ListaDeCursos cursos={cursos} />
            </TabsContent>
          </Tabs>
        ) : conCursos ? (
          <ListaDeCursos cursos={cursos} />
        ) : (
          <DetalleDeAlumnos filas={filasDeAlumnos} abierto={detalleAbierto} alAlternar={() => setDetalleAbierto((v) => !v)} />
        )}

        {/* EQD3.4 · Con la letra al 200 % los textos largos de estos botones parten en renglones. */}
        <div className="flex flex-col gap-2 sm:flex-row [&_[data-slot=button]]:max-w-full [&_[data-slot=button]]:shrink [&_[data-slot=button]]:whitespace-normal [&_[data-slot=button]]:text-center">
          {resumen.nadie && sinEntrar.length > 0 ? (
            // AR0 · Nadie entró (o, LS153, algunos no entraron): lo que sirve es el link de la invitación, no ir a Tareas.
            <Boton asChild variante="secundario">
              <Link href={sinEntrar.length === 1 && sinEntrar[0].invitacionId ? `/teacher/alumnos/invitacion/${sinEntrar[0].invitacionId}` : '/teacher?seccion=alumnos&vista=alumnos'}>
                {sinEntrar.length === 1 ? T.verSuLink : T.verSusLinks}
              </Link>
            </Boton>
          ) : resumen.nadie && sinLinkDelCurso ? (
            <MandarElLinkDelCurso />
          ) : resumen.nadie && mensaje ? (
            <div className={cn('contents', (!origen || delCurso === undefined) && 'invisible')}>
              <Boton onClick={() => void copiar(mensaje, 'link')}>
                {/* LS153 · Ya entraron y no practicaron: se lo recuerdan, no se les reenvía una invitación que ya usaron. */}
                <span aria-live="polite">{copiado === 'link' ? T.copiado : T.recordar}</span>
              </Boton>
              <Boton asChild variante="secundario" className="gap-1.5">
                <EnlaceExterno href={linkDeWhatsApp(mensaje)}>
                  {T.abrirWhatsApp}
                </EnlaceExterno>
              </Boton>
            </div>
          ) : resumen.nadie && datos.programaPendiente ? (
            <>
              <p className="nota flex items-center font-semibold text-flojo">
                {MIS_ALUMNOS.programaPendiente.aviso(datos.programaPendiente.nombre)}
              </p>
              <Boton
                variante="secundario"
                aria-label={MIS_ALUMNOS.programaPendiente.subirDe(datos.programaPendiente.nombre)}
                onClick={() => subirPrograma.abrir(datos.programaPendiente?.materiaId ?? null)}
                {...subirPrograma.botonProps()}
              >
                {MIS_ALUMNOS.programaPendiente.subir}
              </Boton>
            </>
          ) : resumen.nadie ? (
            <Boton asChild variante="secundario">
              <Link href="/teacher?seccion=tareas">{T.irATareas}</Link>
            </Boton>
          ) : null}
          <Boton variante={resumen.nadie ? 'secundario' : 'principal'} onClick={() => void copiar(textoParaCopiar(resumen, new Date(), cursos), 'resumen')}>
            <span aria-live="polite">{copiado === 'resumen' ? T.copiado : T.copiar}</span>
          </Boton>
        </div>
        {copiado === 'fallo' && <p className="nota text-flojo">{T.noSeCopio}</p>}
        <SubirPrograma
          {...subirPrograma.dialogoProps}
          alSubir={() => void leer()}
        />
      </section>
    </Aparecer>
  )
}

const ESTILO_PESTANA =
  'cuerpo-s min-h-11 flex-none rounded-sm px-4 font-semibold data-[state=active]:bg-superficie-tarjeta data-[state=active]:text-texto data-[state=active]:shadow-none'

/** AG · La lista por alumno; en el celular va plegada: la frase ya resume la semana. */
function DetalleDeAlumnos({ filas, abierto, alAlternar }: { filas: FilaDeLaSemana[]; abierto: boolean; alAlternar: () => void }) {
  if (filas.length === 0) return null
  return (
    <>
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls="esta-semana-detalle"
        onClick={alAlternar}
        className="cuerpo-s inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-accion hover:text-accion-hover sm:hidden"
      >
        {abierto ? T.ocultarDetalle : T.verDetalle(filas.length)}
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', abierto && 'rotate-180')} strokeWidth={TRAZO_ICONO} />
      </button>
      <ul role="list" id="esta-semana-detalle" className={cn('divide-y divide-borde rounded-md border border-borde sm:block', !abierto && 'hidden')}>
        {filas.map((fila, i) => (
          <FilaAlumno key={`${fila.nombre}-${i}`} fila={fila} />
        ))}
      </ul>
    </>
  )
}

/** AT2 · Una fila por curso: «3.º B · 12 entregaron · 18 no», con «Ver quién» y «Recordarles». */
function ListaDeCursos({ cursos }: { cursos: CursoDeLaSemana[] }) {
  return (
    <ul role="list" aria-label={T.cursos.lista} className="divide-y divide-borde rounded-md border border-borde" data-cursos-semana>
      {cursos.map((curso) => (
        <FilaDeCurso key={curso.grupoId} curso={curso} />
      ))}
    </ul>
  )
}

function FilaDeCurso({ curso }: { curso: CursoDeLaSemana }) {
  const tarea = curso.tarea
  const origen = useOrigen()
  const delCurso = useEsGrupoDelCurso(tarea?.codigo)
  const link = tarea ? linkParaRecordar(origen, { codigo: tarea.codigo, asignacionId: tarea.id, delCurso: Boolean(delCurso) }) : null
  // EQB40.3 · Si no falta nadie, no se ofrece ver quién falta.
  const ver = curso.noEntregaron > 0 ? T.cursos.verQuien : ESTA_SEMANA_SIN_FALTANTES.verQuien
  return (
    <li className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3" data-fila-curso>
      <div className="min-w-0">
        <p className="cuerpo-s break-words font-semibold text-texto">
          {tarea ? T.cursos.fila(curso.nombre, curso.entregaron, curso.noEntregaron) : T.cursos.sinTarea(curso.nombre)}
        </p>
        {tarea && <p className="nota break-words text-texto-suave">{T.cursos.tarea(tarea.titulo)}</p>}
      </div>
      {tarea && (
        <div className="flex flex-wrap items-center gap-2">
          <Boton asChild variante="secundario">
            <Link href={rutaDePestana(curso.grupoId, 'tareas', new URLSearchParams({ faltan: String(tarea.id) }))} aria-label={ETIQUETAS_ACCESIBLES.conContexto(ver, curso.nombre)}>
              {ver}
            </Link>
          </Boton>
          {curso.noEntregaron > 0 && link === null && <MandarElLinkDelCurso />}
          {curso.noEntregaron > 0 && link !== null && (
            <span className={origen && delCurso !== undefined ? 'contents' : 'invisible'}>
              <BotonWhatsApp
                etiqueta={T.cursos.recordarles}
                para={curso.nombre}
                mensaje={mensajeRecordatorioAlGrupo({ nombres: curso.faltan, tarea: tarea.titulo, hasta: tarea.hasta ? new Date(tarea.hasta) : null, link })}
              />
            </span>
          )}
        </div>
      )}
    </li>
  )
}

function FilaAlumno({ fila }: { fila: FilaDeLaSemana }) {
  return (
    <li className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3" data-fila-semana>
      <div className="min-w-0">
        <p className="cuerpo-s font-semibold text-texto">{fila.nombre}</p>
        {partesDelAlumno(fila).length > 0 ? (
          partesDelAlumno(fila).map((linea) => (
            <p key={linea} className="nota text-texto-suave">
              {linea}
            </p>
          ))
        ) : fila.todaviaNoEntro ? (
          // AM7c: quien todavía no entró no «dejó de practicar»: falta que entre.
          <p className="nota text-texto-suave">{T.todaviaNoEntro(fila.nombre.trim().split(/\s+/)[0] || fila.nombre)}</p>
        ) : (
          <p className={cn('nota', fila.activo ? 'text-texto-suave' : 'text-flojo')}>{fila.activo ? T.practico : T.noPractico}</p>
        )}
      </div>
      {fila.temaMasFlojo && (
        <div className="flex shrink-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
          <p className="nota text-texto-suave">
            {T.leFalta}: <span className="font-semibold text-flojo">{TEMA_CON_MATERIA(temaCorto(fila.temaMasFlojo), fila.temaMasFlojoMateria)}</span>
          </p>
          <Boton asChild variante="secundario">
            <Link href={rutaParaArmarTarea(fila.materiaParaArmar)} aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.armarRepaso, fila.nombre)}>
              {T.armarRepaso}
            </Link>
          </Boton>
        </div>
      )}
    </li>
  )
}
