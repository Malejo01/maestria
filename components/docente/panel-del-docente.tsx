'use client'

import { AvisoDelPiloto } from '@/components/docente/aviso-del-piloto'
import { AvisoDelInstituto } from '@/components/docente/aviso-del-instituto'
import { NadieEntro } from '@/components/docente/nadie-entro'
import type { AvisoDelFinDelPiloto } from '@/lib/aviso-piloto-instituto'
import { AvisoDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { PrimerosPasos } from '@/components/docente/primeros-pasos'
import { AccionesDeLaDemo, DemoGuiada, useDemo } from '@/components/docente/demo-guiada'
import { useMateriaDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { cupoGratis as cupoGratisPorDefecto } from '@/lib/planes'
import { EstaSemana } from '@/components/docente/esta-semana'
import { EntroDeNuevo } from '@/components/docente/entro-de-nuevo'
import { InicioDelDocente } from '@/components/docente/inicio-del-docente'
import { useEstaSemana } from '@/components/docente/use-esta-semana'
import type { EstaSemana as EstaSemanaDatos } from '@/lib/esta-semana-server'
import { Cargando } from '@/components/sistema/cargando'
import { CopiarTuLink } from '@/components/docente/copiar-tu-link'
import { Building2, ChevronRight, Flag } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { CURSOS_INSTITUTO, DEMO, ESTA_SEMANA, INSTITUCION, MIS_GRUPOS, NAVEGACION, PRIMEROS_PASOS, vocabularioDe } from '@/lib/textos'
import { usePanelDocente } from '@/components/docente/use-panel-docente'
import { useAppStore } from '@/lib/store'
import { EsqueletoPanel } from '@/components/docente/esqueletos'
import { AvisoDePrueba } from '@/components/docente/aviso-de-prueba'
import { EstadoDelPlan } from '@/components/docente/estado-del-plan'
import { ContadorDelPlan } from '@/components/docente/contador-del-plan'
import { usePlanDocente, type PlanDelPanel } from '@/components/docente/use-plan-docente'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { AccesosGrandes } from '@/components/docente/accesos-grandes'
import { ACCESOS_GRANDES, CALENDARIO_DE_EXAMENES } from '@/lib/textos'
import { leerPerfilGuardado, perfilEfectivo, vistaPorDefecto, type PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { rutaDelListado, rutaParaArmarTarea } from '@/lib/alumnos-docente'
import { primerosPasosAbiertosPorDefecto, RUTA_DEL_PASO } from '@/lib/onboarding-docente'

// AL3: lo que está bajo el pliegue o en otra sección se baja aparte, sin pasar la página a servidor.
const Recomendar = dynamic(() => import('@/components/docente/recomendar').then((x) => x.Recomendar), { ssr: false })
const ComoDasClases = dynamic(() => import('@/components/docente/como-das-clases').then((x) => x.ComoDasClases), { ssr: false })
const MuroDesdeElAviso = dynamic(() => import('@/components/docente/muro-del-tercer-alumno').then((x) => x.MuroDesdeElAviso), { ssr: false })
const CLAVE_PRIMEROS_PASOS_ABIERTOS = 'maestria:primeros-pasos-abiertos'
// Las tarjetas del instituto en «Hoy» (coordinación y cursos) comparten la forma; el color lo pone cada una.
const TARJETA_DEL_INSTITUTO =
  'flex min-h-11 items-center gap-3 rounded-lg border px-4 py-2 text-texto hover:border-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'
const TARJETA_DISCRETA = 'border-borde bg-superficie-tarjeta'
const MisAlumnos = dynamic(() => import('@/components/docente/mis-alumnos').then((x) => x.MisAlumnos), { ssr: false })
const MisGrupos = dynamic(() => import('@/components/docente/mis-grupos').then((x) => x.MisGrupos), { ssr: false })
const MisMaterias = dynamic(() => import('@/components/docente/mis-materias').then((x) => x.MisMaterias), { ssr: false })
// EQB9.1: MisTareas se dibuja también en el servidor (sin `ssr: false`): con `?seccion=tareas` y las tareas leídas ahí, la lista sale en el HTML.
const MisTareas = dynamic(() => import('@/components/docente/mis-tareas').then((x) => x.MisTareas))

/**
 * C495 · «Hoy» sin materia: un solo camino. Los cuatro accesos llevaban a pantallas sin salida, así que van el
 * temario (principal) y la demo (secundaria).
 */
function SinMateria() {
  const ejemplo = useMateriaDeEjemplo()
  const { arrancar, creando, error } = useDemo()
  const T = DEMO.oferta
  return (
    <div className="space-y-2" data-sin-materia>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Boton asChild>
          <Link href={RUTA_DEL_PASO.temario}>{PRIMEROS_PASOS.pasos.temario.titulo}</Link>
        </Boton>
        {ejemplo?.disponible && (
          <Boton variante="secundario" disabled={creando} aria-busy={creando} onClick={() => void arrancar()} className="h-auto whitespace-normal">
            {creando && <Cargando />}
            {creando ? T.armando : T.ver}
          </Boton>
        )}
      </div>
      {error && (
        <p className="nota text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** L21-b: un curso cuyo link vence en pocos días o venció hace poco. */
export interface LinkPorVencer {
  cursoId: number
  curso: string
  estado: 'vencePronto' | 'vencido'
  venceEl: string
}

/**
 * El panel del docente, como contenedor: tres pestañas (Mis alumnos, Mis
 * materias, Mis tareas) sobre un solo estado.
 *
 * La pestaña la manda la URL (`?seccion=`), que es lo que marcan las pestañas
 * de la barra. El estado y los datos están en use-panel-docente.ts; cada
 * pestaña es un componente de components/docente/.
 */
export function PanelDelDocente({ planInicial, estaSemanaInicial, tareasIniciales, ahoraDelServidor, cursosDelInstituto = false, coordinacion = false, coordinaSinMaterias = false, conCursoDelInstituto = false, soloCursosDelInstituto = false, armarPrimerCurso = false, conCursosCerrados = false, sinLineaDelPlan = false, sugerenciasVencidas = [], linksPorVencer = [], avisoDelPiloto = null }: { planInicial?: PlanDelPanel | null; /** EQB9.1: la primera página de Mis tareas leída en el servidor (`?seccion=tareas`); con ella el panel no la pide al montar. */ tareasIniciales?: readonly unknown[] | null; /** EQB9.1b: la hora del servidor (ISO) para «Programada para…», igual en el HTML y en la hidratación. */ ahoraDelServidor?: string; /** EQB7.1: «Esta semana» leída en el servidor; con ella el panel no la pide al montar. */ estaSemanaInicial?: EstaSemanaDatos | null; /** BZ5: la docente es miembro docente de un instituto y los cursos están disponibles: un acceso discreto en «Hoy». */ cursosDelInstituto?: boolean; /** C448: coordina un instituto: la tarjeta que lleva a su coordinación. */ coordinacion?: boolean; /** C518: coordina y el servidor no le encontró materias propias; vale hasta que llega la cuenta del navegador. */ coordinaSinMaterias?: boolean; /** C449: tiene al menos un curso abierto del instituto: las tarjetas van primeras y la guía, plegada. */ conCursoDelInstituto?: boolean; /** C579: tiene un curso abierto del instituto y ninguna materia propia (lo decide el servidor): sin línea del plan ni primeros pasos. */ soloCursosDelInstituto?: boolean; /** C670: docente de un instituto sin materias ni curso abierto (lo decide el servidor). */ armarPrimerCurso?: boolean; /** ux57: de esos, tiene cursos cerrados: el que arme no es el primero. */ conCursosCerrados?: boolean; /** C618: solo da cursos del instituto y el plan no cuenta a nadie: sin la línea del plan en ninguna sección. */ sinLineaDelPlan?: boolean; /** CR2: cursos cuya sugerencia de temas venció en los últimos 7 días. */ sugerenciasVencidas?: readonly { cursoId: number; curso: string }[]; /** L21-b: cursos con el link por vencer o recién vencido; su aviso va antes que el de la sugerencia (C423: con las dos se muestran las dos). */ linksPorVencer?: readonly LinkPorVencer[]; /** L48-7: desde 15 días antes de que los cursos del instituto cuenten en el plan (lo decide el servidor). */ avisoDelPiloto?: AvisoDelFinDelPiloto | null }) {
  const panel = usePanelDocente({ tareasIniciales, ahoraDelServidor })
  const enHoy = CURSOS_INSTITUTO.docente.enHoy
  const [link] = linksPorVencer
  const detalleDelLink = !link
    ? null
    : linksPorVencer.length > 1
      ? enHoy.linksPorVencer(linksPorVencer.length)
      : link.estado === 'vencido'
        ? enHoy.linkVencido(link.curso)
        : enHoy.linkPorVencer(link.curso, fechaLargaAR(link.venceEl))
  const detalleDeLaSugerencia =
    sugerenciasVencidas.length === 0
      ? null
      : sugerenciasVencidas.length === 1
        ? enHoy.vencida(sugerenciasVencidas[0].curso)
        : enHoy.vencidas(sugerenciasVencidas.length)
  // C423 · El link no tapa la sugerencia vencida: con las dos van dos líneas (primero el link).
  const avisos = [detalleDelLink, detalleDeLaSugerencia].filter((aviso) => aviso !== null)
  const lineas = avisos.length > 0 ? avisos : [enHoy.detalle]
  const hayUrgente = Boolean(link) || sugerenciasVencidas.length > 0
  // L23-a (C427) · Si lo urgente es de un solo curso, el acceso va a su seguimiento, que muestra el link y la sugerencia.
  const cursosUrgentes = [...new Set([...linksPorVencer, ...sugerenciasVencidas].map((c) => c.cursoId))]
  const destino =
    cursosUrgentes.length === 1
      ? `/teacher/institucion/seguimiento?curso=${cursosUrgentes[0]}${link ? '' : '#sugerir'}`
      : '/teacher/institucion/cursos'
  // CR2 · Con una vencida (o un link por vencer o recién vencido, L21-b) el acceso se marca (borde y fondo de «flojo», ícono y texto fuerte); sin ella es el discreto de siempre.
  const accesoACursos = (
    <Link
      href={destino}
      data-acceso-cursos-del-instituto
      data-con-urgente={hayUrgente ? '' : undefined}
      className={cn(
        TARJETA_DEL_INSTITUTO,
        hayUrgente ? 'border-flojo/40 bg-flojo-fondo' : 'border-borde bg-superficie-tarjeta',
      )}
    >
      {hayUrgente ? (
        <Flag aria-hidden="true" data-icono-urgente className="size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
      ) : (
        <Building2 aria-hidden="true" className="size-5 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
      )}
      <span className="min-w-0 flex-1">
        <span className="cuerpo-s block font-semibold">{CURSOS_INSTITUTO.docente.enHoy.titulo}</span>
        {lineas.map((linea) => (
          <span key={linea} className={cn('nota block', hayUrgente ? 'text-texto' : 'text-texto-suave')}>
            {linea}
          </span>
        ))}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
    </Link>
  )
  // C448 y C449 · Coordinación antes que los cursos; con un curso ya creado las dos van arriba de todo.
  const tarjetasDelInstituto = (
    <>
      {coordinacion && (
        <Link href="/teacher/institucion" data-acceso-coordinacion className={cn(TARJETA_DEL_INSTITUTO, TARJETA_DISCRETA)}>
          <Building2 aria-hidden="true" className="size-5 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
          <span className="min-w-0 flex-1">
            <span className="cuerpo-s block font-semibold">{INSTITUCION.enHoy.titulo}</span>
            <span className="nota block text-texto-suave">{INSTITUCION.enHoy.detalle}</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-texto-suave" strokeWidth={TRAZO_ICONO} />
        </Link>
      )}
      {cursosDelInstituto && accesoACursos}
    </>
  )
  const {
    isSignedIn,
    router,
    isTeacher,
    sesionCargando,
    seccionDeLaBarra,
    seccionLista,
    agregarDesdeLaUrl,
    agregarAlumno,
    setAgregarAlumno,
    vistaDeLaUrl,
    crearGrupoDesdeLaUrl,
    userProfile,
    teacherPrograms,
    tareasLeidas,
    materiasLeidas,
    materiasConError,
    reintentarMaterias,
    teacherQuizzes,
    teacherSection,
    version,
  } = panel
  // El plan se relee cuando el docente crea o borra algo: cambia cuántos
  // alumnos tiene contra su cupo.
  const { datos: planDatos, recargar: recargarPlan, cargado: planCargado } = usePlanDocente(
    // LS7: hasta que no terminó de leerse la lista no hay «cambio» que releer (sería el propio arranque).
    // EQB16.3 · También las materias: con las tareas traídas del servidor, «0 materias → las que hay» se tomaba como un cambio y pedía el plan.
    tareasLeidas && materiasLeidas ? `${teacherPrograms.length}-${teacherQuizzes.length}-${version}` : undefined,
    planInicial,
  )

  // AG3 · «Para hoy» y «Esta semana» comparten una sola lectura; el arranque dice qué se omite arriba.
  const [arranqueMostrado, setArranqueMostrado] = useState<'lista' | 'listo' | null | undefined>(undefined)
  const lecturaDeLaSemana = useEstaSemana(version, seccionDeLaBarra === 'hoy', estaSemanaInicial)
  // AG2 · Alumnos y Grupos son un solo destino: el docente de curso abre en sus grupos y el resto en sus alumnos; `?vista=` lo fija.
  const modalidad = planDatos?.plan.modalidad ?? null
  // AN1: el perfil de inicio (preferencia de vista, guardada en este navegador) decide qué lista abre sin `?vista=`; sin preferencia, sale de la modalidad.
  const [perfilGuardado, setPerfilGuardado] = useState<PerfilDeInicio | null>(null)
  const [perfilLeido, setPerfilLeido] = useState(false)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo se lee en el cliente, después de hidratar
    setPerfilGuardado(leerPerfilGuardado())
    setPerfilLeido(true)
  }, [])
  const vista: 'alumnos' | 'grupos' =
    vistaDeLaUrl ?? (agregarDesdeLaUrl ? 'alumnos' : vistaPorDefecto(perfilEfectivo(modalidad, perfilGuardado), modalidad))
  // C495 · Sólo cuando ya se sabe que no hay ninguna. Con un curso del instituto no hace falta temario propio.
  // C504 · La cuenta sin filtros, como la barra: `teacherPrograms` viene filtrado por «Mis materias». Sin ella todavía, se está leyendo.
  const cuantasMaterias = useAppStore((s) => s.materiasDelDocente)
  const sinMateria = cuantasMaterias === 0 && !materiasConError && !conCursoDelInstituto
  const leyendoMaterias = cuantasMaterias === null && !materiasConError && !conCursoDelInstituto
  // L55 · C670: vale hasta que la cuenta del navegador encuentre una materia.
  const porElCurso = armarPrimerCurso && !cuantasMaterias
  // Quien además da particular puede tener alumnos o tareas sin materias activas: su semana no se oculta.
  const sinSemanaPorElCurso = porElCurso && !teacherQuizzes.length && !planDatos?.plan.alumnos && !lecturaDeLaSemana.datos?.resumen.total
  // C512 · Quien coordina y no tiene materias propias empieza por la coordinación (solo en «Hoy»). C518: hasta que llega la cuenta vale lo que leyó el servidor, así no salta.
  const empiezaPorCoordinar = seccionDeLaBarra === 'hoy' && coordinacion && (cuantasMaterias === null ? coordinaSinMaterias : cuantasMaterias === 0)
  // C522 · Y sin alumnos, «Esta semana» no se dibuja vacía: ese vacío habla de sumar al primer alumno.
  const sinSemanaPropia = empiezaPorCoordinar && lecturaDeLaSemana.datos?.resumen.total === 0
  // AN3: «Tus primeros pasos» plegada o abierta; se recuerda en este navegador para no replegarla en cada visita.
  // BF5 · Sin elección guardada, arranca desplegada mientras haya pasos sin hacer y no haya mandado ninguna tarea.
  const [eleccionDePasos, setEleccionDePasos] = useState<boolean | null>(null)
  const [conteoDePasos, setConteoDePasos] = useState<{ hechos: number; total: number; mandada: boolean } | null>(null)
  // C449 · Con un curso del instituto arranca plegada (ya no hay que crear nada); si la abrió, vale su elección.
  const primerosPasosAbiertos = conteoDePasos && !conCursoDelInstituto
    ? primerosPasosAbiertosPorDefecto({ hechos: conteoDePasos.hechos, total: conteoDePasos.total, tareasMandadas: conteoDePasos.mandada ? 1 : 0 }, eleccionDePasos)
    : eleccionDePasos === true
  const reservaDePasos = !conCursoDelInstituto && arranqueMostrado === 'lista' && conteoDePasos === null && eleccionDePasos === null
  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(CLAVE_PRIMEROS_PASOS_ABIERTOS)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage solo se lee en el cliente, después de hidratar
      if (guardado === '1' || guardado === '0') setEleccionDePasos(guardado === '1')
    } catch {
      /* sin storage: vale el valor por defecto */
    }
  }, [])
  function alternarPrimerosPasos() {
    const abierto = !primerosPasosAbiertos
    setEleccionDePasos(abierto)
    try {
      window.localStorage.setItem(CLAVE_PRIMEROS_PASOS_ABIERTOS, abierto ? '1' : '0')
    } catch {
      /* sin storage: vale en esta visita */
    }
  }
  // EQB35.2 · La lista de grupos habla de «grupo», «curso» o «materia»: aun pedida en la URL, espera el plan.
  const vistaPendiente = (vistaDeLaUrl === 'grupos' && !planCargado) || (!vistaDeLaUrl && !agregarDesdeLaUrl && (!planCargado || !perfilLeido))
  // Si el arranque no informa en 3 s, se trata como que no corresponde y «Para hoy» aparece igual.
  useEffect(() => {
    if (arranqueMostrado !== undefined) return
    const espera = setTimeout(() => setArranqueMostrado((actual) => (actual === undefined ? null : actual)), 3000)
    return () => clearTimeout(espera)
  }, [arranqueMostrado])

  if (isSignedIn && userProfile && !isTeacher) {
    return null
  }

  // Antes de saber quién es o en qué pestaña está, el panel no tiene nada
  // propio que dibujar. La pestaña la dice la URL, así que el esqueleto ya es
  // el de la pantalla que viene, no uno genérico.
  // AQ1: «Hoy» no depende de la sección del store (sólo de la URL), así que se dibuja ya en el HTML del servidor;
  // las otras pestañas sí esperan a que el store coincida con la URL.
  // EQB24.2 · H9: Guardadas y Armar van en la misma columna que el Banco, así las pestañas no saltan de lugar.
  const anchoDeLaSeccion = seccionDeLaBarra === 'tareas' && 'mx-auto w-full max-w-4xl'

  if (sesionCargando || (!seccionLista && seccionDeLaBarra !== 'hoy')) {
    return (
      <div className={cn(anchoDeLaSeccion, seccionDeLaBarra === 'tareas' && 'pt-6')}>
        <EsqueletoPanel seccion={seccionDeLaBarra} />
      </div>
    )
  }

  return (
    <div className={cn('space-y-4', anchoDeLaSeccion)}>
      <AvisoDePrueba plan={planDatos?.plan} onArranco={recargarPlan} />
      {/* EQB26.1 · N5: en Tareas el contador ocupa los 24 px de arriba que las otras pestañas tienen de padding, esté o no. */}
      {empiezaPorCoordinar || soloCursosDelInstituto || ((sinLineaDelPlan || porElCurso) && !planDatos?.plan.alumnos) ? null : seccionDeLaBarra === 'tareas' ? (
        <div className="mb-0 min-h-6">
          <ContadorDelPlan datos={planDatos} />
        </div>
      ) : (
        <ContadorDelPlan datos={planDatos} conTareas={seccionDeLaBarra === 'hoy'} />
      )}
      <EstadoDelPlan datos={planDatos} resumido={seccionDeLaBarra !== 'hoy'} quien={userProfile?.id} />
      {/* AR2: en «Hoy» el aviso del ejemplo va debajo de los accesos (llega del cliente y arriba empujaba la página). */}
      {seccionDeLaBarra !== 'hoy' && <AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />}
      {/* AC1: «Cómo das clases» (?comoDasClases=1) y el muro desde la campanita (?muro=1). */}
      <ComoDasClases
        actual={planDatos?.plan.modalidad ?? null}
        alGuardar={() => {
          recargarPlan()
          // La barra llama «Grupos» o «Alumnos» a su destino según la modalidad: se vuelve a leer en el servidor.
          router.refresh()
        }}
      />
      {/* EQB27.1 · Con el plan ya leído: el muro depende de la modalidad. */}
      {planCargado && (
        <MuroDesdeElAviso
          cupoGratis={planDatos?.plan.cupoGratis ?? cupoGratisPorDefecto()}
          alumnos={planDatos?.plan.alumnos}
          precioBloque={planDatos?.renovar?.nivel === 1 ? (planDatos.renovar.mensual?.monto ?? null) : null}
          // EQB27.1b · «Pasales el link» habla del plan gratis: con otro plan, el muro de siempre.
          modalidad={planDatos?.plan.estado === 'gratis' ? modalidad : null}
          alumnosPorCurso={planDatos?.plan.alumnosPorCurso}
        />
      )}

      {/* AG2 · Hoy: lo urgente, la semana, el arranque y Recomendar. */}
      {seccionDeLaBarra === 'hoy' && (
        <div className="space-y-4">
          <h1 className="sr-only">{NAVEGACION.docente.hoy}</h1>
          {avisoDelPiloto && <AvisoDelPiloto aviso={avisoDelPiloto} />}
          <AvisoDelInstituto />
          {/* L62 (ux71-2) · Mandó una tarea y no entró nadie: el link, arriba. Se va con el primer alumno. */}
          {!soloCursosDelInstituto && lecturaDeLaSemana.datos?.linkSinEntradas && <NadieEntro codigo={lecturaDeLaSemana.datos.linkSinEntradas} modalidad={modalidad} />}
          {empiezaPorCoordinar ? (
            <>
              {tarjetasDelInstituto}
              <Link href={RUTA_DEL_PASO.temario} className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover">
                {INSTITUCION.enHoy.darClases}
              </Link>
            </>
          ) : (
            <>
              {conCursoDelInstituto && tarjetasDelInstituto}
              {/* AN3 · La primera pantalla: los accesos grandes. BD4: van primero y no dependen de nada que llegue tarde; lo que llega después (el arranque, «Para hoy», la semana) va debajo y con su lugar reservado, así no corren nada. */}
              {porElCurso ? (
                <div data-armar-primer-curso>
                  <Boton asChild>
                    <Link href="/teacher/institucion/cursos">{conCursosCerrados ? INSTITUCION.unirse.armarUnCurso : INSTITUCION.unirse.armarPrimerCurso}</Link>
                  </Boton>
                </div>
              ) : sinMateria ? (
                <SinMateria />
              ) : (
                <AccesosGrandes leyendo={leyendoMaterias} vista={planCargado && perfilLeido ? vistaPorDefecto(perfilEfectivo(modalidad, perfilGuardado), modalidad) : null} crearCurso={planCargado ? modalidad === 'curso' : null} soloCursosDelInstituto={soloCursosDelInstituto} />
              )}
              {/* CW7 · Para quien integra un instituto, «Cursos del instituto» va antes de «Tus primeros pasos» (en el DOM, sin `order-`): a 390 quedaba a ~1750 px de scroll. */}
              {!conCursoDelInstituto && tarjetasDelInstituto}
              {!soloCursosDelInstituto && !porElCurso && (
                <>
                  {/* AN3 · «Tus primeros pasos», plegada. */}
                  {/* Mientras no se sabe si la lista corresponde, se reserva su alto: el primer pintado no salta. */}
                  {arranqueMostrado === undefined && <div aria-hidden="true" className="min-h-14" />}
                  {arranqueMostrado === 'lista' && (
                    <button
                      type="button"
                      aria-expanded={primerosPasosAbiertos}
                      aria-controls="primeros-pasos-plegable"
                      onClick={alternarPrimerosPasos}
                      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-accion-tenue-borde bg-accion-tenue px-4 py-2 text-left"
                    >
                      <span className="cuerpo font-bold text-texto">
                        {conteoDePasos
                          ? ACCESOS_GRANDES.primerosPasos.conteo(conteoDePasos.hechos, conteoDePasos.total)
                          : ACCESOS_GRANDES.primerosPasos.mostrar}
                      </span>
                      <span className="nota text-texto-suave">
                        {primerosPasosAbiertos ? ACCESOS_GRANDES.primerosPasos.ocultar : ACCESOS_GRANDES.primerosPasos.detalle}
                      </span>
                    </button>
                  )}
                  {/* Sigue montada aunque esté plegada: es la que avisa qué mostrar y se relee sola. */}
                  <div
                    id="primeros-pasos-plegable"
                    // BF5 · Mientras llega el conteo (y sin elección guardada) se reserva el alto de la lista desplegada: no corre lo de abajo.
                    className={reservaDePasos ? 'min-h-72' : undefined}
                    hidden={arranqueMostrado === 'lista' && !primerosPasosAbiertos && !reservaDePasos}
                  >
                    {/* AM7: «Tus primeros pasos», una sola lista que se tilda sola. */}
                    <PrimerosPasos
                      refrescarCon={`${teacherPrograms.length}-${teacherQuizzes.length}-${teacherSection}-${version}`}
                      alMostrar={setArranqueMostrado}
                      alContar={setConteoDePasos}
                      modalidad={modalidad}
                      sinMateria={sinMateria}
                    />
                  </div>
                </>
              )}
            </>
          )}
          {/* AN2: la demo guiada (se ofrece la primera vez), debajo de los accesos. */}
          {/* C495 · Sin materia la demo ya está arriba; acá queda sólo su aviso de error. */}
          {!porElCurso && <DemoGuiada pasosHechos={conteoDePasos?.hechos} esperandoPasos={empiezaPorCoordinar || soloCursosDelInstituto || sinMateria || arranqueMostrado === undefined} />}
          <AvisoDeEjemplo acciones={<AccionesDeLaDemo />} />
          {/* Lo urgente, la semana y Recomendar quedan debajo del pliegue. */}
          <InicioDelDocente
            tareas={teacherQuizzes}
            lectura={lecturaDeLaSemana}
            // C512 · Sin la lista de primeros pasos no hay arranque que esperar.
            arranque={empiezaPorCoordinar || soloCursosDelInstituto || porElCurso ? null : arranqueMostrado}
          />
          {/* AG2: la guía de esta pantalla, a la vista (el título «Hoy» es sólo para el lector de pantalla). */}
          <div className="flex justify-end">
            {/* Mientras no hay alumnos lo que hace falta es cargar el temario; después, cómo seguir a los alumnos. */}
            {!porElCurso && <ComoFunciona guia={(lecturaDeLaSemana.datos?.resumen.total ?? 0) === 0 ? 'cargar-el-programa' : 'grupos-y-alumnos'} />}
          </div>
          {/* BD4: mientras la semana no llegó se reserva su lugar: «Recomendar» y el pie no bajan al llegar. */}
          {/* C522 · Quien empieza por coordinar casi nunca tiene semana: no se reserva un lugar que se va a cerrar. */}
          {!empiezaPorCoordinar && !soloCursosDelInstituto && !sinSemanaPorElCurso && !lecturaDeLaSemana.datos && !lecturaDeLaSemana.fallo && <div aria-hidden="true" data-reserva="esta-semana" className="min-h-56" />}
          {/* BS0b2: «{nombre} entró de nuevo: ¿es la misma persona?» de todos sus grupos (nada si no hay pares o falta la 075). */}
          <EntroDeNuevo />
          {soloCursosDelInstituto ? (
            // C579 · No tiene semana propia: lo de sus cursos está en el seguimiento.
            <EstadoVacio
              data-esta-semana-vacia="cursos-del-instituto"
              titulo={ESTA_SEMANA.titulo}
              detalle={CURSOS_INSTITUTO.docente.enHoy.avanceEnSeguimiento}
              accion={
                <Boton asChild variante="secundario">
                  <Link href="/teacher/institucion/seguimiento">{CURSOS_INSTITUTO.docente.enHoy.verSeguimiento}</Link>
                </Boton>
              }
            />
          ) : (
            !sinSemanaPorElCurso && !sinSemanaPropia && <EstaSemana lectura={lecturaDeLaSemana} sinExamenes sinAgregar modalidad={modalidad} />
          )}
          <Recomendar />
        </div>
      )}

      {/* Se montan con el store ya alineado a la URL: así «Hoy» pintado en el servidor no deja ver un instante «Mis materias». */}
      {seccionLista && <MisTareas panel={panel} />}
      {seccionLista && <MisMaterias panel={panel} modalidad={modalidad} />}

      {seccionDeLaBarra === 'alumnos' && (
        <div className="space-y-4">
          {vistaPendiente ? (
            <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
              <Cargando /> {MIS_GRUPOS.cargandoSinModalidad}
            </p>
          ) : vista === 'alumnos' ? (
            <>
              <MisAlumnos
                accesos={
                  <>
                    <Link
                      href="/teacher/calendario"
                      className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                    >
                      {CALENDARIO_DE_EXAMENES.enlace}
                    </Link>
                    {modalidad === 'particular' && <CopiarTuLink refrescarCon={version} />}
                    <Link
                      href="/teacher?seccion=alumnos&vista=grupos"
                      data-recorrido="link-materia"
                      className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                    >
                      {modalidad === 'particular' ? MIS_GRUPOS.verLink : vocabularioDe(modalidad)(MIS_GRUPOS.verGrupos)}
                    </Link>
                  </>
                }
                agregarAbierto={agregarAlumno}
                onAgregarCambia={(abierto) => {
                  setAgregarAlumno(abierto)
                  // Saca ?agregar=1 de la URL: si no, recargar reabre el diálogo.
                  if (!abierto && agregarDesdeLaUrl) router.replace(rutaDelListado(vista))
                }}
                onArmarTarea={(materiaId) => router.push(rutaParaArmarTarea(materiaId))}
                refrescarCon={teacherPrograms.length}
                modalidad={modalidad}
                // K4: el contador del plan y los hitos se releen con `version`.
                alCambiarAlumnos={() => panel.setVersion((v) => v + 1)}
              />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                  <h1 className="titulo-l text-texto">{modalidad === 'particular' ? MIS_GRUPOS.tituloParticular : MIS_GRUPOS.titulo}</h1>
                  <ComoFunciona guia="grupos-y-alumnos" soloIcono />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/teacher/calendario"
                    className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                  >
                    {CALENDARIO_DE_EXAMENES.enlace}
                  </Link>
                  <Link
                    href="/teacher?seccion=alumnos&vista=alumnos"
                    className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                  >
                    {MIS_GRUPOS.verAlumnos}
                  </Link>
                </div>
              </div>
              <MisGrupos
                materias={teacherPrograms}
                materiasLeidas={materiasLeidas}
                materiasConError={materiasConError}
                onReintentarMaterias={reintentarMaterias}
                alCambiar={() => panel.setVersion((v) => v + 1)}
                modalidad={modalidad}
                abrirCrear={crearGrupoDesdeLaUrl}
                materiaPedida={crearGrupoDesdeLaUrl ? panel.materiaDesdeLaUrl : null}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}
