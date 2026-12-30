'use client'

import { etiquetaPorId } from '@/lib/etiqueta-materia'
import { Cargando } from '@/components/sistema/cargando'


import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { SubirPrograma, useSubirPrograma } from '@/components/docente/subir-programa-diferido'
import { Lightbulb, UserMinus } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { CargaFallida } from '@/components/carga-fallida'
import { LISTA_DE_LA_DOCENTE, PaginaNoEncontrada } from '@/components/layout/pagina-no-encontrada'
import { Boton, BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { hrefDeArmarParaAlumno, materiaParaArmarle } from '@/lib/tarea-para-alumno'
import { CompartirInforme } from '@/components/docente/compartir-informe'
import { MandarAUnAlumno } from '@/components/docente/mandar-a-un-alumno'
import { TareasQueEsperan } from '@/components/docente/tareas-que-esperan'
import { ConfirmarQuitar } from '@/components/docente/quitar-alumnos'
import { FichaPedagogica } from '@/components/docente/ficha-pedagogica'
import { SeccionDiagnostico } from '@/components/docente/seccion-diagnostico'
import { EditorPreparacion } from '@/components/docente/editor-preparacion'
import { ErroresDelAlumno } from '@/components/docente/errores-del-alumno'
import type { PreparacionDeGrupo } from '@/lib/fichas-server'
import { etiquetaDePreparacion } from '@/lib/preparacion'
import { avisoDeProgramaPendiente } from '@/lib/materia-pendiente'
import type { FichaLeida } from '@/lib/fichas-server'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { ContarComoLeFue } from '@/components/docente/contar-como-le-fue'
import { mensajeComoLeFue, mensajeRecordatorio, ultimaTareaParaContar } from '@/lib/mensajes-whatsapp'
import { NO_ENCONTRADA_DOCENTE, faltaCorregirDe, FALTA_CORREGIR, MENSAJES_WHATSAPP, NOTA_PARCIAL, TEMA_CON_MATERIA } from '@/lib/textos'
import { linkParaRecordar } from '@/lib/compartir-tarea'
import { MandarElLinkDelCurso, useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { CopiarLinkPersonal } from '@/components/docente/copiar-link-personal'
import { OrigenDelTema } from '@/components/docente/origen-del-tema'
import { ChipTema } from '@/components/sistema/chip-tema'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import {
  RESPUESTAS_PARA_DOMINADO,
  RESPUESTAS_PARA_FLOJO,
  esEmpiezaFlojo,
  haceCuanto,
  resumirTemas,
  temasFlojosDe,
  temasDeLaMateria,
  type EstadoTema,
  type TemaDeAlumno,
} from '@/lib/alumnos-docente'
import type { FichaAlumno as Ficha } from '@/lib/alumnos-docente-server'
import type { FichaInicial } from '@/lib/ficha-inicial-server'
import { formatearNotaDeTareas, type DosPoblaciones } from '@/lib/dos-poblaciones'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { CHIP_TEMA, DOS_POBLACIONES, REPORTE_DOS, FICHA_ALUMNO as T, MIGAS, MIS_ALUMNOS, ERRORES, vocabularioDe } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { Migas } from '@/components/sistema/migas'
import { migasDeLaFicha } from '@/lib/migas'
import type { Modalidad } from '@/lib/modalidad'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { fechaCortaAR } from '@/lib/fecha-ar'
import { agruparIntentos } from '@/lib/agrupar-intentos'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { ID_DE_LO_QUE_ERRO } from '@/lib/preguntas-erradas'
import { idDelError, propsDeError } from '@/lib/campo-con-error'
import { useSearchParams } from 'next/navigation'
import { useOrigen } from '@/hooks/use-origen'

// LS99: «Subir programa» trae el asistente de materia entero y se abre con un clic: no viaja con la ficha.

const TARJETA = 'rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-6'

/**
 * La ficha de un alumno: el corazón del panel.
 *
 * Quién es y qué prepara, cómo le va tema por tema, los errores que se le
 * repiten y la planilla de sus prácticas. Arriba, la acción principal: mandarle una tarea guardada
 * o armarle una nueva, con su materia ya elegida.
 */
export function FichaAlumno({ userId, inicial, modalidad, inicio }: { userId: string; inicial?: FichaInicial; modalidad?: Modalidad | null; inicio?: PerfilDeInicio | null }) {
  const [sinDiagnosticoAlAbrir] = useState(() => Boolean(inicial?.diagnostico?.disponible) && (inicial?.diagnostico?.diagnosticos ?? []).length === 0)
  // BD4: con `inicial` (la página lo lee en el servidor) la ficha está completa desde el primer pintado.
  const [ficha, setFicha] = useState<Ficha | null>(inicial?.ficha ?? null)
  const [error, setError] = useState<string | null>(null)
  // LS458: un alumno que no existe o que no es de esta docente (para la API es lo mismo): la 404 de siempre, sin «Reintentar» ni «no es tu alumno».
  const [noEncontrado, setNoEncontrado] = useState(false)
  const [ahora, setAhora] = useState<Date | null>(inicial ? new Date(inicial.ahora) : null)
  const origen = useOrigen()
  // L59 (K9): ¿la tarea pendiente es de un grupo de un curso del instituto?
  const pendienteDelCurso = useEsGrupoDelCurso(ficha?.tareaPendiente?.codigo)
  const [confirmandoQuitar, setConfirmandoQuitar] = useState(false)
  // BS0b1: el link personal que la docente acaba de copiar; el mensaje de «Recordarle» lo usa en vez del link del grupo.
  const [linkPersonalCopiado, setLinkPersonalCopiado] = useState<string | null>(null)
  // L59 (K9): el link personal no depende del código, sirve también en un curso del instituto. null: no hay link para mandar.
  const linkDeRecordar = ficha?.tareaPendiente
    ? (linkPersonalCopiado ?? linkParaRecordar(origen, { codigo: ficha.tareaPendiente.codigo, asignacionId: ficha.tareaPendiente.asignacionId, delCurso: Boolean(pendienteDelCurso) }))
    : null
  // EQC8.5: con los links apagados, el recordado ya no sirve: «Recordarle» vuelve al del grupo hasta que se copie otro.
  const olvidarLinkPersonal = () => setLinkPersonalCopiado(null)
  // J2: la ficha por secciones. null mientras se lee; si la 027 no corrió
  // (`disponible: false`) o la lectura falla, queda el campo único de siempre.
  const [pedagogica, setPedagogica] = useState<FichaLeida | null>(inicial?.pedagogica ?? null)
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const subirPrograma = useSubirPrograma()
  // AE4: qué prepara y para cuándo (migración 051). Sin ella queda el campo de texto de siempre.
  const [preparacion, setPreparacion] = useState<{ hayLa051: boolean; grupos: PreparacionDeGrupo[] } | null>(
    inicial ? { hayLa051: inicial.hayLa051, grupos: inicial.grupos as PreparacionDeGrupo[] } : null,
  )
  // EQC8.1: la fecha de examen se borró en «Qué prepara»; el formulario de la ficha no la vuelve a mandar.
  const [fechaBorrada, setFechaBorrada] = useState(false)
  const router = useRouter()

  const leer = useCallback(async () => {
    try {
      const res = await fetch(`/api/teacher/alumnos/${encodeURIComponent(userId)}`)
      const data = await res.json().catch(() => null)
      if (res.status === 404) {
        setNoEncontrado(true)
        return
      }
      if (!res.ok) throw new Error(data?.error || ERRORES.leerFicha)
      setNoEncontrado(false)
      setFicha(data.ficha)
      setPreparacion({ hayLa051: Boolean(data.hayLa051), grupos: Array.isArray(data.grupos) ? data.grupos : [] })
      setAhora(new Date())
      setError(null)
    } catch (causa) {
      setError(textoDelError(causa, ERRORES.leerFicha))
    }
  }, [userId])

  const traidaDelServidor = useRef(Boolean(inicial))
  useEffect(() => {
    if (traidaDelServidor.current) return
    void leer()
  }, [leer])

  // J6: marcar los temas que falló cambia "Qué le cuesta": se vuelve a leer la ficha.
  const [versionFicha, setVersionFicha] = useState(0)
  // K4: el formulario se rearma cuando LLEGA la ficha releída, no cuando se pide.
  // Con `key={versionFicha}` se remontaba enseguida con la ficha vieja, y como el
  // formulario guarda su propio estado, la nueva ya no entraba: "Qué le cuesta"
  // seguía sin los temas recién marcados y un "Guardar" los pisaba.
  const [lecturaFicha, setLecturaFicha] = useState(inicial?.pedagogica ? 1 : 0)

  // AE4: el editor de «Qué prepara» espera a saber si hay ficha pedagógica (su fecha vieja
  // es el respaldo) para dibujarse una sola vez y no perder lo que se tipea.
  const [pedagogicaLeida, setPedagogicaLeida] = useState(Boolean(inicial?.pedagogica))
  const [errorDePreparacion, setErrorDePreparacion] = useState(false)
  const pedagogicaDelServidor = useRef(Boolean(inicial?.pedagogica))

  useEffect(() => {
    if (pedagogicaDelServidor.current) {
      pedagogicaDelServidor.current = false
      return
    }
    let vigente = true
    setErrorDePreparacion(false)
    fetch(`/api/teacher/fichas?alumno=${encodeURIComponent(userId)}`)
      .then((res) => {
        // LS392: un error del servidor ya no se toma por «no hay ficha»: el editor de la preparación esperaba a leerla (su fecha vieja es el
        // respaldo) y, abierto sin ella, un «Guardar» pisaba lo que había. Ahora se avisa y se puede reintentar.
        if (res.status === 404) return null
        if (!res.ok) throw new Error(`ficha ${res.status}`)
        return res.json()
      })
      .then((datos: FichaLeida | null) => {
        if (vigente && datos) {
          setPedagogica(datos)
          setLecturaFicha((n) => n + 1)
        }
        if (vigente) setPedagogicaLeida(true)
      })
      .catch(() => {
        if (vigente) setErrorDePreparacion(true)
      })
    return () => {
      vigente = false
    }
  }, [userId, versionFicha])

  // AG2: miga «Alumnos > Nombre», o «Grupos > Grupo > Nombre» si se llegó desde un grupo (`?volver=`).
  const parametros = useSearchParams()
  const volver = (
    <Migas
      migas={migasDeLaFicha({
        nombre: ficha?.nombre ?? MIGAS.ficha,
        volver: parametros?.get('volver'),
        grupo: parametros?.get('grupo'),
        modalidad,
        inicio,
      })}
    />
  )

  if (noEncontrado && !ficha) return <PaginaNoEncontrada inicio={LISTA_DE_LA_DOCENTE.alumno} propia={NO_ENCONTRADA_DOCENTE.alumno} />
  if (error && !ficha) {
    return (
      <div className="flex flex-col gap-3">
        {volver}
        <CargaFallida que={T.queCargamos} detalle={error} onReintentar={leer} />
      </div>
    )
  }
  if (!ficha || !ahora) return null

  // EQC9.1 · De dos materias, la que peor lleva y con sus temas (lib/tarea-para-alumno).
  const paraArmar = materiaParaArmarle(ficha.materias.map((m) => m.id), ficha.temas, (id) => ficha.materias.find((m) => m.id === id)?.nombre)
  const materiaId = paraArmar.materiaId
  // AE3: una materia sin unidades todavía no tiene programa (sólo se sabe con la ficha pedagógica leída).
  const sinPrograma = avisoDeProgramaPendiente(
    ficha.materias.map((materia) => ({
      id: materia.id,
      nombre: materia.nombre,
      pendiente: pedagogica?.materias.find((m) => m.id === materia.id)?.unidades.length === 0,
    })),
  )

  // AO5: «Contarle cómo le fue» con la última tarea que hizo.
  // EQB4.3b · «Flojo» y «Empieza flojo»: a quien anda mal en un tema no se le dice «seguí así».
  const paraContar = ultimaTareaParaContar(ficha.intentos, (materia) => temasFlojosDe(temasDeLaMateria(ficha.temas, materia)))

  // LS158: «Prepara: Mesa · 12/12». Con la 051, una frase por grupo con dato; sin ella, el texto libre de siempre.
  const frasesDePreparacion = preparacion?.hayLa051
    ? preparacion.grupos.flatMap((grupo) => {
        const que = etiquetaDePreparacion(grupo.preparacion)
        if (!que) return []
        return [preparacion.grupos.length > 1 ? T.preparaEn(grupo.materia, que) : T.prepara(que)]
      })
    : ficha.contexto.trim()
      ? [T.prepara(ficha.contexto.trim())]
      : []

  // CE7b · Sin diagnóstico hecho (según lo que la página ya leyó), «Cómo le va en cada tema» va antes que «Armar diagnóstico».
  // Se decide al abrir la ficha y no cambia: si la sección se mudara al armar uno, el diálogo se cerraría solo.
  const diagnostico = <SeccionDiagnostico inicial={inicial?.diagnostico} destino={{ alumno: ficha.userId }} nombre={ficha.nombre} alMarcarTemas={() => setVersionFicha((v) => v + 1)} />
  const hayTemasParaMostrar = !(ficha.temas.length === 0 && ficha.errores.length === 0 && ficha.intentos.length === 0)
  const diagnosticoDespuesDeLosTemas = hayTemasParaMostrar && sinDiagnosticoAlAbrir

  return (
    <div className="flex flex-col gap-3">
      {volver}

      <header className={cn(TARJETA, 'flex min-w-0 flex-col gap-4 [overflow-wrap:anywhere] sm:flex-row sm:items-start')}>
        <span
          aria-hidden="true"
          className="flex size-[42px] shrink-0 items-center justify-center rounded-md bg-superficie-suave font-titulo text-[1.0625rem] font-extrabold text-accion-hover"
        >
          {(ficha.nombre.trim()[0] ?? '?').toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
          <h1 className="titulo-l min-w-0 text-texto [overflow-wrap:anywhere]">{ficha.nombre}</h1>
          <ComoFunciona guia="grupos-y-alumnos" soloIcono />
        </div>
          <p className="nota mt-1 text-texto-suave">
            {ficha.materias.map((materia) => etiquetaPorId(materia, pedagogica?.materias ?? [])).join(' · ')}
            {' · '}
            {ficha.ultimaVez
              ? T.ultimaPractica(haceCuanto(new Date(ficha.ultimaVez), ahora))
              : T.nuncaPractico}
            {ficha.sinCuenta ? ` · ${T.sinCuenta}` : ''}
          </p>
          {/* LS158 · Qué prepara y para cuándo, a la vista junto al nombre; sin dato, nada. */}
          {frasesDePreparacion.map((frase) => (
            <p key={frase} className="nota mt-1 font-semibold text-texto" data-prepara-del-alumno>
              {frase}
            </p>
          ))}
          {/* EQB23.1 · Sin ninguna entrega, que ya tiene tareas esperando. */}
          {ficha.grupoParaMarcar && !ficha.intentos.some((i) => i.deTarea) && (
            <TareasQueEsperan classroomId={ficha.grupos ?? ficha.grupoParaMarcar} userId={ficha.userId} />
          )}
          {/* AO7: las acciones, justo bajo el nombre: a 390 px no quedan a un kilómetro de scroll. */}
          <div className={cn('mt-3 flex flex-wrap items-center gap-2', BOTONES_QUE_PARTEN)} role="group" aria-label={T.acciones} data-acciones-de-la-ficha>
            {/* AS2 + AS7b: «Mandarle una tarea» (si hay tareas guardadas) y «Armarle una tarea nueva»; una sola es la principal. */}
            <MandarAUnAlumno
              destino={{ userId: ficha.userId }}
              nombre={ficha.nombre}
              inicial={inicial?.mandar}
              tareasHechas={ficha.intentos.filter((i) => i.deTarea && !i.diagnostico && i.tareaId !== null).map((i) => i.tareaId as number)}
              armarHref={hrefDeArmarParaAlumno({ materiaId, alumnoId: ficha.userId, temas: paraArmar.temas })}
              linkPersonal={inicial?.linkPersonal ?? null}
              alCrearLink={setLinkPersonalCopiado}
              alApagarLink={olvidarLinkPersonal}
            />
            {/* BS0b1: el link que reconoce a este alumno aunque abra desde otro navegador; solo para un invitado, con la 075. */}
            {inicial?.linkPersonal && (
              <CopiarLinkPersonal classroomId={inicial.linkPersonal.classroomId} userId={ficha.userId} nombre={ficha.nombre} alCrear={setLinkPersonalCopiado} alApagar={olvidarLinkPersonal} />
            )}
            {/* LS6: con una tarea sin hacer, «Recordarle» abre WhatsApp con el mensaje armado. */}
            {ficha.tareaPendiente && linkDeRecordar === null && <MandarElLinkDelCurso />}
            {ficha.tareaPendiente && linkDeRecordar !== null && (
              // EQB21.2 · Sin el dominio todavía (servidor e hidratación) no se ve ni se puede tocar.
              <span className={origen && (linkPersonalCopiado || pendienteDelCurso !== undefined) ? 'contents' : 'invisible'}>
                <BotonWhatsApp
                  compacto
                  etiqueta={MENSAJES_WHATSAPP.botones.recordarle}
                  mensaje={mensajeRecordatorio({
                    nombre: ficha.nombre,
                    tarea: ficha.tareaPendiente.tarea,
                    hasta: ficha.tareaPendiente.hasta ? new Date(ficha.tareaPendiente.hasta) : null,
                    link: linkDeRecordar,
                    otras: ficha.tareaPendiente.otras?.map((t) => ({ tarea: t.tarea, hasta: t.hasta ? new Date(t.hasta) : null })),
                    sugerirCuenta: ficha.sinCuenta,
                  })}
                />
              </span>
            )}
            {paraContar && (
              <ContarComoLeFue
                etiqueta={MENSAJES_WHATSAPP.botones.contarComoLeFue}
                mensaje={mensajeComoLeFue({ nombre: ficha.nombre, ...paraContar })}
              />
            )}
            {/* V4: el informe para el alumno y la familia. */}
            <CompartirInforme userId={ficha.userId} nombre={ficha.nombre} />
          </div>
          {/* AK3: lo evaluado y lo practicado, arriba y a la vista, antes de los formularios. */}
          {ficha.poblaciones && <DosTarjetas userId={userId} poblaciones={ficha.poblaciones} temaQueMejoro={ficha.temaQueMejoro ?? null} />}
          {sinPrograma && (
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <span className="nota font-semibold text-flojo">{sinPrograma.texto}</span>
              <Boton
                variante="secundario"
                aria-label={MIS_ALUMNOS.programaPendiente.subirDe(
                  ficha.materias.find((m) => m.id === sinPrograma.materiaId)?.nombre ?? '',
                )}
                onClick={() => subirPrograma.abrir(sinPrograma.materiaId)}
                {...subirPrograma.botonProps()}
              >
                {MIS_ALUMNOS.programaPendiente.subir}
              </Boton>
            </p>
          )}
          <span id="ficha-prepara" className="block" />
          {/* LS401 · La región viva está SIEMPRE montada (vacía no ocupa lugar: `empty:sr-only`) y el aviso entra adentro: una región que nace con el texto no se anuncia (LS90c). */}
          <div role="status" className="empty:sr-only" data-aviso-de-preparacion>
            {errorDePreparacion && (
              <div className="mt-3 flex max-w-md flex-wrap items-center gap-2">
                <p className="cuerpo-s text-flojo">{ERRORES.leerPreparacion}</p>
                <Boton variante="secundario" onClick={() => setVersionFicha((v) => v + 1)}>
                  {ERRORES.reintentar}
                </Boton>
              </div>
            )}
          </div>
          {preparacion?.hayLa051 ? (
            pedagogicaLeida &&
            preparacion.grupos.map((grupo, i) => {
              const editor = (
                <EditorPreparacion
                  key={grupo.classroomId}
                  url={`/api/teacher/alumnos/${encodeURIComponent(ficha.userId)}`}
                  classroomId={grupo.classroomId}
                  enfocarAlAbrir={i === 0}
                  titulo={preparacion.grupos.length > 1 ? grupo.materia : undefined}
                  inicial={grupo.preparacion}
                  fechaDeRespaldo={
                    // EQC8.1: la fecha de la ficha es de la materia de la ficha (sin materia, con un solo grupo o si no es de ninguno, de cualquiera).
                    fechaBorrada ||
                    !pedagogica?.disponible ||
                    (preparacion.grupos.length > 1 &&
                      preparacion.grupos.some((g) => g.materiaId === pedagogica.ficha.materiaId) &&
                      pedagogica.ficha.materiaId !== grupo.materiaId)
                      ? null
                      : pedagogica.ficha.fechaExamen
                  }
                  alBorrarFecha={() => setFechaBorrada(true)}
                />
              )
              // AO7: sin nada cargado el bloque va plegado (no le gana lugar a lo que ya hay).
              const vacia = !grupo.preparacion?.tipo && !grupo.preparacion?.fecha && !(pedagogica?.disponible && pedagogica.ficha.fechaExamen)
              return vacia ? (
                <details key={grupo.classroomId} className="mt-3 max-w-md" data-preparacion-plegada>
                  <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center font-semibold text-accion">
                    {preparacion.grupos.length > 1 ? T.cargarPreparacionDe(grupo.materia) : T.cargarPreparacion}
                  </summary>
                  {editor}
                </details>
              ) : (
                editor
              )
            })
          ) : (
            preparacion &&
            pedagogica &&
            !pedagogica.disponible && <EditarContexto userId={ficha.userId} inicial={ficha.contexto} />
          )}
        </div>
      </header>

      <SubirPrograma
        {...subirPrograma.dialogoProps}
        alSubir={() => setVersionFicha((v) => v + 1)}
      />

      {!diagnosticoDespuesDeLosTemas && diagnostico}

      {/* AN4 · Sin ninguna actividad, una sola explicación y un solo paso en vez de tres secciones vacías. */}
      {ficha.temas.length === 0 && ficha.errores.length === 0 && ficha.intentos.length === 0 ? (
        <EstadoVacio
          data-ficha-vacia
          titulo={T.sinActividad.titulo}
          detalle={T.sinActividad.detalle}
          accion={
            <Boton variante="secundario" asChild>
              <Link href={`/teacher?seccion=tareas&armar=1${materiaId ? `&materia=${materiaId}` : ''}`}>{T.sinActividad.accion}</Link>
            </Boton>
          }
        />
      ) : (
      <>
      <section className={TARJETA} aria-labelledby="ficha-temas">
        <h2 id="ficha-temas" className="titulo-m text-texto">
          {T.temas.titulo}
        </h2>
        <p className="nota mt-1 text-texto-suave">{T.temas.detalle(RESPUESTAS_PARA_FLOJO, RESPUESTAS_PARA_DOMINADO)}</p>
        {ficha.temas.length === 0 ? (
          <p className="cuerpo-s mt-4 text-texto-suave">{T.temas.vacio}</p>
        ) : (
          <GraficoDeTemas temas={ficha.temas} />
        )}
      </section>

      {diagnosticoDespuesDeLosTemas && diagnostico}

      <section className={TARJETA} aria-labelledby="ficha-errores">
        <h2 id="ficha-errores" className="titulo-m text-texto">
          {T.errores.titulo}
        </h2>
        <p className="nota mt-1 text-texto-suave">{T.errores.detalle}</p>
        {ficha.errores.length === 0 ? (
          <p className="cuerpo-s mt-4 text-texto-suave">{T.errores.vacio}</p>
        ) : (
          <ErroresDelAlumno errores={ficha.errores} userId={ficha.userId} ahora={ahora} />
        )}
      </section>


      <section className={TARJETA} aria-labelledby="ficha-practicas">
        <h2 id="ficha-practicas" className="titulo-m text-texto">
          {T.planilla.titulo}
        </h2>
        <p className="nota mt-1 text-texto-suave">{T.planilla.detalle} {T.planilla.detalleAgrupado}</p>
        {ficha.intentos.length === 0 ? (
          <p className="cuerpo-s mt-4 text-texto-suave">{T.planilla.vacio}</p>
        ) : (
          // `relative`: el texto para lector de pantalla de la celda de temas es
          // `sr-only` (posición absoluta) y, sin un ancestro posicionado, se
          // escapaba del scroll y ensanchaba la página entera a 390 px.
          <PlanillaDeIntentos intentos={ficha.intentos} userId={ficha.userId} />
        )}
      </section>
      </>
      )}

      {/* AR0 · El formulario va después de lo que más mira el docente (temas y errores) y plegado; abierto si ya tiene datos. */}
      {pedagogica?.disponible && (
        <details
          key={`ficha-${pedagogica.origen}`}
          open={pedagogica.origen !== 'vacia'}
          className="flex flex-col gap-3"
          data-completar-la-ficha
        >
          <summary className="cuerpo flex min-h-11 cursor-pointer items-center font-bold text-accion">{T.completarLaFicha}</summary>
          <FichaPedagogica
            key={lecturaFicha}
            sinFechaDeExamen={Boolean(preparacion?.hayLa051)}
            url={`/api/teacher/fichas?alumno=${encodeURIComponent(ficha.userId)}`}
            nombreInicial={pedagogica.nombre}
            inicial={fechaBorrada ? { ...pedagogica.ficha, fechaExamen: null } : pedagogica.ficha}
            materias={pedagogica.materias}
            alGuardar={(nombre) => setFicha((actual) => (actual ? { ...actual, nombre } : actual))}
          />
        </details>
      )}

      {/* J1: quitar es reversible y va al final, lejos de la acción principal. */}
      <div className={cn('mt-6 border-t border-borde pt-6', BOTONES_QUE_PARTEN)} data-quitar-del-grupo>
        <Boton variante="secundario" onClick={() => setConfirmandoQuitar(true)}>
          <UserMinus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {modalidad === 'particular' ? MIS_ALUMNOS.quitarAlumno.botonParticular : vocabularioDe(modalidad)(MIS_ALUMNOS.quitarAlumno.boton)}
        </Boton>
      </div>
      <ConfirmarQuitar
        quienes={confirmandoQuitar ? [{ userId: ficha.userId, nombre: ficha.nombre }] : null}
        lote={false}
        particular={modalidad === 'particular'}
        vocabulario={vocabularioDe(modalidad)}
        onCerrar={() => setConfirmandoQuitar(false)}
        alQuitar={() => router.push('/teacher?seccion=alumnos&vista=alumnos')}
      />
    </div>
  )
}

/**
 * Los temas de una práctica, en la celda de la planilla: los primeros con su
 * nombre corto y el resto contado. El detalle entero queda en `title` (mouse)
 * y en el texto para lector de pantalla; no se pierde, sólo no ocupa la fila.
 */
/**
 * BM2e · «Lo que hizo»: una fila por tarea (su último intento y cuántos hubo). «Ver todo» abre cada intento,
 * como era antes. Sin tareas repetidas no hay nada que juntar y no se ofrece el botón.
 */
function PlanillaDeIntentos({ intentos, userId }: { intentos: Ficha['intentos']; userId: string }) {
  const grupos = agruparIntentos(intentos)
  const [verTodo, setVerTodo] = useState(false)
  const hayRepetidos = grupos.length < intentos.length
  const filas = verTodo || !hayRepetidos
    ? intentos.map((intento) => ({ clave: String(intento.id), ultimo: intento, cantidad: 1, temas: intento.temas }))
    : grupos
  return (
    <>
      {/* `relative`: el texto para lector de pantalla de la celda de temas es
          `sr-only` (posición absoluta) y, sin un ancestro posicionado, se
          escapaba del scroll y ensanchaba la página entera a 390 px. */}
      <TablaConScroll className="relative mt-4" etiqueta={T.planilla.regionAria}>
        <table className="cuerpo-s w-full border-collapse text-left sm:min-w-[560px]">
          <caption className="sr-only">{T.planilla.regionAria}</caption>
          <thead>
            <tr className="border-b border-borde">
              {[T.planilla.fecha, T.planilla.que, T.planilla.temas, T.planilla.resultado].map((titulo) => (
                // LS170: a 390 px la columna Temas se corta; ahí se reemplaza por «N temas» bajo la tarea.
                <th key={titulo} scope="col" className={cn('etiqueta py-2 pr-3 uppercase text-texto-suave', titulo === T.planilla.temas && 'hidden sm:table-cell')}>
                  {titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map(({ clave, ultimo: intento, cantidad, temas }) => (
              <tr key={clave} className="border-b border-borde last:border-b-0">
                <td className="whitespace-nowrap py-3 pr-3 align-top tabular-nums text-texto-suave">
                  {fechaCortaAR(intento.completadoEl)}
                </td>
                <td className="py-3 pr-3 align-top text-texto">
                  {intento.tarea !== null && intento.asignacionId !== null && !intento.diagnostico ? (
                    // CE5 · La fila abre las respuestas de este alumno en esta tarea (la revisión, filtrada por alumno).
                    <Link href={urlDeRevisionDelAlumno(userId, intento.asignacionId)} aria-label={T.planilla.verRespuestas(intento.tarea)} data-ver-respuestas className="inline-flex min-h-11 items-center font-semibold text-accion hover:text-accion-hover hover:underline">
                      {intento.tarea}
                    </Link>
                  ) : (
                    (intento.tarea ?? (intento.diagnostico ? T.planilla.diagnostico : T.planilla.practicaLibre))
                  )}
                  {cantidad > 1 && <span className="nota block text-texto-suave">{T.planilla.intentos(cantidad)}</span>}
                  {resumirTemas(temas).total > 0 && (
                    <span className="nota block text-texto-suave sm:hidden" data-temas-en-celular title={resumirTemas(temas).completo}>
                      {T.planilla.cuantosTemas(resumirTemas(temas).total)}
                    </span>
                  )}
                  {intento.pistas && (
                    <span className="nota mt-1 flex items-center gap-1 font-semibold text-flojo" data-pistas-de-la-tarea>
                      <Lightbulb aria-hidden="true" className="size-4 shrink-0" strokeWidth={TRAZO_ICONO} />
                      {T.pistas(intento.pistas.pidio, intento.pistas.de)}
                    </span>
                  )}
                </td>
                <td className="hidden py-3 pr-3 align-top text-texto-suave sm:table-cell">
                  <TemasDeIntento temas={temas} />
                </td>
                {/* EQB38.1: a 390 el borde de foco del link (4 px) quedaba cortado contra el borde de la tabla; y la celda puede partir líneas. */}
                <td className="py-3 pr-1 align-top tabular-nums text-texto sm:whitespace-nowrap">
                  {/* EQB36.1b: sin nada calificado no se dice «0 de 0»; en una tarea, falta que la corrija. */}
                  {intento.calificadas > 0 || intento.sinCalificar === 0 ? (
                    T.temas.aciertos(intento.correctas, intento.calificadas)
                  ) : !intento.deTarea ? null : intento.asignacionId !== null && !intento.diagnostico ? (
                    <Link href={urlDeRevisionDelAlumno(userId, intento.asignacionId)} aria-label={faltaCorregirDe(intento.tarea ?? intento.materia)} className="inline-flex min-h-11 items-center font-semibold text-accion underline hover:text-accion-hover">
                      {FALTA_CORREGIR}
                    </Link>
                  ) : (
                    FALTA_CORREGIR
                  )}
                  {intento.sinCalificar > 0 && (
                    <span className="nota block text-texto-suave">{T.planilla.sinCalificar(intento.sinCalificar)}</span>
                  )}
                  {(intento.erradasALaVista ?? 0) > 0 && intento.asignacionId !== null && !intento.diagnostico && (
                    <Link
                      href={`${urlDeRevisionDelAlumno(userId, intento.asignacionId)}#${ID_DE_LO_QUE_ERRO}`}
                      aria-label={T.planilla.verLoQueErro.etiqueta(intento.tarea ?? intento.materia)}
                      className="flex min-h-11 items-center rounded-sm font-semibold text-accion underline hover:text-accion-hover"
                    >
                      {T.planilla.verLoQueErro.boton}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaConScroll>
      {hayRepetidos && (
        <button
          type="button"
          aria-expanded={verTodo}
          onClick={() => setVerTodo((v) => !v)}
          className="cuerpo-s mt-3 inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
        >
          {verTodo ? T.planilla.verAgrupado : T.planilla.verTodo(intentos.length)}
        </button>
      )}
    </>
  )
}

function TemasDeIntento({ temas }: { temas: string[] }) {
  const { visibles, resto, completo } = resumirTemas(temas)
  if (visibles.length === 0) return null
  return (
    <span title={completo}>
      <span aria-hidden="true">
        {visibles.join(' · ')}
        {resto > 0 && <span className="whitespace-nowrap"> {T.planilla.masTemas(resto)}</span>}
      </span>
      <span className="sr-only">{completo}</span>
    </span>
  )
}

/** El color de la barra según el estado. El estado va además escrito al lado: nunca color solo. */
const BARRA: Record<EstadoTema, string> = {
  dominado: 'bg-logrado',
  flojo: 'bg-flojo',
  sin_datos: 'bg-borde-fuerte',
}

/**
 * Aciertos por tema, en barras horizontales.
 *
 * Barras y no otra forma porque el dato es una magnitud (qué proporción
 * responde bien) comparada entre categorías con nombres largos: los temas se
 * leen a la izquierda, sin rotar, y a 390 px entran igual. Un solo eje, de 0 a
 * 100 %. Los temas van del que peor le va al que mejor, que es el orden en que
 * el docente los quiere mirar.
 *
 * Es una lista de verdad (<ul>), con el nombre, el estado y la cuenta escritos
 * en cada fila: el gráfico se lee igual sin ver el color y con lector de
 * pantalla, así que no necesita una tabla aparte.
 */
/** LS159 · A 390 px, con más de 4 temas con datos, la lista entera va plegada detrás de un resumen que se lee sin abrir. */
const TEMAS_A_LA_VISTA_EN_CELULAR = 4

function GraficoDeTemas({ temas }: { temas: TemaDeAlumno[] }) {
  const [verTodos, setVerTodos] = useState(false)
  const [verSinDatos, setVerSinDatos] = useState(false)
  const listaId = useId()
  const sinDatosId = useId()
  const proporcion = (tema: TemaDeAlumno) => (tema.calificadas > 0 ? tema.correctas / tema.calificadas : 0)
  // CE2 · «Empieza flojo» (menos de 5 respuestas y menos de la mitad bien) va con los flojos, fuera del plegado de «sin datos».
  const empiezaFlojo = (t: TemaDeAlumno) => t.estado === 'sin_datos' && esEmpiezaFlojo(t.correctas, t.calificadas)
  const orden = (t: TemaDeAlumno) => (t.estado === 'flojo' ? 0 : empiezaFlojo(t) ? 1 : t.estado === 'dominado' ? 2 : 3)
  const ordenados = [...temas].sort((a, b) => orden(a) - orden(b) || proporcion(a) - proporcion(b) || a.tema.localeCompare(b.tema, 'es'))
  // BM2e · Los temas sin datos no aportan nada a primera vista: van plegados debajo.
  const conDatos = ordenados.filter((t) => t.estado !== 'sin_datos' || empiezaFlojo(t))
  const sinDatos = ordenados.filter((t) => t.estado === 'sin_datos' && !empiezaFlojo(t))

  const plegable = conDatos.length > TEMAS_A_LA_VISTA_EN_CELULAR
  const plegada = plegable && !verTodos
  const flojos = conDatos.filter((t) => t.estado === 'flojo' || empiezaFlojo(t)).length
  return (
    <>
    {conDatos.length === 0 && <p className="cuerpo-s mt-4 text-texto-suave">{T.temas.sinDatosTodos}</p>}
    {plegable && (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 sm:hidden">
        <p className="cuerpo-s font-semibold text-texto" data-resumen-de-temas>
          {T.temas.resumen(temas.length, flojos, conDatos.filter((t) => t.estado === 'dominado').length)}
        </p>
        <button
          type="button"
          aria-expanded={verTodos}
          aria-controls={listaId}
          onClick={() => setVerTodos((v) => !v)}
          className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
        >
          {verTodos ? T.temas.ocultarTemas : T.temas.mostrarTemas}
        </button>
      </div>
    )}
    {/* LS171 · El pliegue de los temas sin datos va arriba, pegado al título: abajo de todo quedaba lejos. */}
    {sinDatos.length > 0 && (
      <>
        <button
          type="button"
          aria-expanded={verSinDatos}
          aria-controls={sinDatosId}
          onClick={() => setVerSinDatos((v) => !v)}
          className="cuerpo-s -mb-1 mt-2 inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
        >
          {verSinDatos ? T.temas.ocultarSinDatos(sinDatos.length) : T.temas.verSinDatos(sinDatos.length)}
        </button>
        {verSinDatos && (
          <ul role="list" id={sinDatosId} aria-label={T.temas.grafico} className="mt-3 flex flex-col gap-4" data-temas-sin-datos>
            {sinDatos.map((tema) => (
              <FilaDeTema key={`${tema.materia ?? ''}|${tema.tema}`} tema={tema} />
            ))}
          </ul>
        )}
      </>
    )}
    {conDatos.length > 0 && (
      <ul role="list" id={listaId} aria-label={T.temas.grafico} className={cn('mt-4 flex flex-col gap-4', plegada && 'max-sm:hidden')} data-temas-de-la-ficha>
        {conDatos.map((tema) => (
          <FilaDeTema key={`${tema.materia ?? ''}|${tema.tema}`} tema={tema} />
        ))}
      </ul>
    )}
    </>
  )
}

function FilaDeTema({ tema }: { tema: TemaDeAlumno }) {
  const sinMovimiento = useReducedMotion()
  const porcentaje = tema.calificadas > 0 ? Math.round((tema.correctas / tema.calificadas) * 100) : 0
  // BM2e · Con menos respuestas que el mínimo para opinar, sólo «Sin datos»: un «0 %» al lado se contradice.
  const empiezaFlojo = tema.estado === 'sin_datos' && esEmpiezaFlojo(tema.correctas, tema.calificadas)
  const soloSinDatos = tema.calificadas < RESPUESTAS_PARA_FLOJO && !empiezaFlojo
  const fuentes = (['diagnostico', 'tareas', 'practica'] as const)
    .map((id) => ({ nombre: T.temas.fuente[id], correctas: tema.fuentes?.[id].correctas ?? 0, calificadas: tema.fuentes?.[id].calificadas ?? 0 }))
    .filter((f) => f.calificadas > 0)
  return (
    <li>
      {/* En celular el resultado baja a su propio renglón; desde `sm` va
          a la derecha y NO se achica: el nombre largo es el que cede, a
          dos renglones como mucho, con el nombre entero en `title`. */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 sm:flex-nowrap">
        <span className="flex min-w-0 flex-wrap items-start gap-2">
          <span className="cuerpo-s line-clamp-2 min-w-0 font-semibold text-texto" title={TEMA_CON_MATERIA(tema.tema, tema.materia)}>
            {TEMA_CON_MATERIA(tema.tema, tema.materia)}
          </span>
          {/* El nombre del botón empieza por lo que dice el chip (WCAG 2.5.3): con «Empieza flojo», ese texto. */}
          <OrigenDelTema origen={tema.origen} estado={empiezaFlojo ? T.temas.empiezaFlojo(tema.correctas, tema.calificadas) : CHIP_TEMA[tema.estado]} className="shrink-0">
            {empiezaFlojo ? (
              <ChipTema tema={T.temas.empiezaFlojo(tema.correctas, tema.calificadas)} estado="flojo" anuncio={null} />
            ) : (
              <ChipTema tema={CHIP_TEMA[tema.estado]} estado={tema.estado} anuncio={null} />
            )}
          </OrigenDelTema>
        </span>
        {!soloSinDatos && !empiezaFlojo && (
          <span className="nota shrink-0 whitespace-nowrap tabular-nums text-texto-suave sm:pt-0.5">
            {`${T.temas.porcentaje(porcentaje)} · ${T.temas.aciertos(tema.correctas, tema.calificadas)}`}
          </span>
        )}
      </div>
      {fuentes.length > 0 && (
        <p className="nota mt-1 tabular-nums text-texto-suave" data-de-donde-sale>
          <span aria-hidden="true">{fuentes.map((f) => T.temas.deUnTotal(f.nombre, f.correctas, f.calificadas)).join(' · ')}</span>
          <span className="sr-only">{T.temas.deDondeSale(fuentes)}</span>
        </p>
      )}
      {!soloSinDatos && (
        <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-superficie-base">
          <motion.div
            className={cn('h-full rounded-full', BARRA[empiezaFlojo ? 'flojo' : tema.estado])}
            // EQB21.2 · El mismo `initial` siempre: el servidor no sabe si hay movimiento reducido.
            initial={{ width: 0 }}
            animate={{ width: `${porcentaje}%` }}
            transition={sinMovimiento ? { duration: 0 } : { duration: 0.5, ease: 'easeOut' }}
          />
        </div>
      )}
    </li>
  )
}

/** Qué prepara el alumno y para cuándo: texto libre del docente, editable en el lugar. */
function EditarContexto({ userId, inicial }: { userId: string; inicial: string }) {
  const id = useId()
  const [valor, setValor] = useState(inicial)
  const [guardadoComo, setGuardadoComo] = useState(inicial)
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'guardado' | 'fallo'>('quieto')

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setEstado('guardando')
    try {
      const res = await fetch(`/api/teacher/alumnos/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contexto: valor }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setGuardadoComo(valor.trim())
      setEstado('guardado')
    } catch {
      setEstado('fallo')
    }
  }

  const cambio = valor.trim() !== guardadoComo

  return (
    <form onSubmit={guardar} className="mt-4 max-w-md scroll-mb-[calc(4.25rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px))] sm:scroll-mb-[calc(5.5rem+var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom,0px))]" data-contexto-form noValidate>
      <label htmlFor={id} className="nota mb-2 block font-semibold text-texto-suave">
        {T.contexto.etiqueta}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={valor}
          onChange={(evento) => {
            setValor(evento.target.value)
            setEstado('quieto')
          }}
          placeholder={T.contexto.ejemplo}
          maxLength={120}
          autoComplete="off"
          {...propsDeError(id, estado === 'fallo' ? T.contexto.fallo : null)}
          className="h-11 min-w-0 flex-1 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave"
        />
        <Boton type="submit" variante="secundario" disabled={!cambio || estado === 'guardando'}>
          {estado === 'guardando' && <Cargando />}
          {estado === 'guardando' ? T.contexto.guardando : T.contexto.guardar}
        </Boton>
      </div>
      <p id={idDelError(id)} role="status" className={cn('nota mt-2 empty:sr-only', estado === 'fallo' ? 'text-flojo' : 'text-texto-suave')}>
        {estado === 'guardado' ? T.contexto.guardado : estado === 'fallo' ? T.contexto.fallo : ''}
      </p>
    </form>
  )
}


/** AK3 · Lo evaluado y lo practicado, en dos tarjetas que no se mezclan: la nota es sólo de las tareas; la práctica no lleva nota. */
function DosTarjetas({ userId, poblaciones, temaQueMejoro }: { userId: string; poblaciones: DosPoblaciones; temaQueMejoro: string | null }) {
  const { tareas, practica } = poblaciones
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <section className="rounded-md border border-borde bg-superficie-suave p-3" aria-labelledby="ficha-tareas">
        <h2 id="ficha-tareas" className="cuerpo font-bold text-texto">
          {REPORTE_DOS.tareas.titulo}
        </h2>
        {tareas.nota === null ? (
          // EQB37.1: entregó y todavía no hay nota: no es «sin tareas hechas».
          <p className="cuerpo-s mt-2 text-texto">{tareas.intentos > 0 ? FALTA_CORREGIR : REPORTE_DOS.tareas.vacio}</p>
        ) : (
          <>
            <p className="cuerpo mt-2 text-texto">
              {REPORTE_DOS.tareas.nota}: <span className="font-bold tabular-nums">{formatearNotaDeTareas(tareas.nota)}</span>
              {tareas.porCorregir ? (
                <span className="nota flex flex-wrap items-center gap-x-2">
                  {NOTA_PARCIAL.porCorregir(tareas.porCorregir)}
                  <Link href={urlDeRevisionDelAlumno(userId)} className="inline-flex min-h-11 items-center rounded-sm font-semibold text-accion underline hover:text-accion-hover">
                    {NOTA_PARCIAL.corregirlas(tareas.porCorregir)}
                  </Link>
                </span>
              ) : null}
            </p>
            <p className="nota mt-1 text-texto">{REPORTE_DOS.tareas.detalle}</p>
          </>
        )}
      </section>
      <section className="rounded-md border border-borde bg-superficie-suave p-3" aria-labelledby="ficha-practica">
        <h2 id="ficha-practica" className="cuerpo font-bold text-texto">
          {REPORTE_DOS.practica.titulo}
        </h2>
        {practica.ejercicios === 0 ? (
          <p className="cuerpo-s mt-2 text-texto">{DOS_POBLACIONES.practica.sin}</p>
        ) : (
          <p className="cuerpo mt-2 text-texto">{REPORTE_DOS.practica.resumen(practica.ejercicios, practica.mejora, temaQueMejoro)}</p>
        )}
      </section>
    </div>
  )
}
