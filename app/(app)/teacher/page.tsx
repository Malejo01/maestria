'use client'

import { AvisoDeEjemplo } from '@/components/docente/materia-de-ejemplo'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { HitosOnboarding } from '@/components/docente/hitos-onboarding'
import { ArranqueGuiado } from '@/components/docente/arranque-guiado'
import { cupoGratis as cupoGratisPorDefecto } from '@/lib/planes'
import { EstaSemana } from '@/components/docente/esta-semana'
import { InicioDelDocente } from '@/components/docente/inicio-del-docente'
import { useEstaSemana } from '@/components/docente/use-esta-semana'
import { Cargando } from '@/components/sistema/cargando'
import { CopiarTuLink } from '@/components/docente/copiar-tu-link'
import { MIS_GRUPOS, NAVEGACION } from '@/lib/textos'
import { usePanelDocente } from '@/components/docente/use-panel-docente'
import { EsqueletoPanel } from '@/components/docente/esqueletos'
import { AvisoDePrueba } from '@/components/docente/aviso-de-prueba'
import { EstadoDelPlan } from '@/components/docente/estado-del-plan'
import { ContadorDelPlan } from '@/components/docente/contador-del-plan'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { ComoFunciona } from '@/components/sistema/como-funciona'

// AL3: lo que está bajo el pliegue o en otra sección se baja aparte, sin pasar la página a servidor.
const Recomendar = dynamic(() => import('@/components/docente/recomendar').then((x) => x.Recomendar), { ssr: false })
const ComoDasClases = dynamic(() => import('@/components/docente/como-das-clases').then((x) => x.ComoDasClases), { ssr: false })
const MuroDesdeElAviso = dynamic(() => import('@/components/docente/muro-del-tercer-alumno').then((x) => x.MuroDesdeElAviso), { ssr: false })
const MisAlumnos = dynamic(() => import('@/components/docente/mis-alumnos').then((x) => x.MisAlumnos), { ssr: false })
const MisGrupos = dynamic(() => import('@/components/docente/mis-grupos').then((x) => x.MisGrupos), { ssr: false })
const MisMaterias = dynamic(() => import('@/components/docente/mis-materias').then((x) => x.MisMaterias), { ssr: false })
const MisTareas = dynamic(() => import('@/components/docente/mis-tareas').then((x) => x.MisTareas), { ssr: false })

/**
 * El panel del docente, como contenedor: tres pestañas (Mis alumnos, Mis
 * materias, Mis tareas) sobre un solo estado.
 *
 * La pestaña la manda la URL (`?seccion=`), que es lo que marcan las pestañas
 * de la barra. El estado y los datos están en use-panel-docente.ts; cada
 * pestaña es un componente de components/docente/.
 */
export default function TeacherPage() {
  const panel = usePanelDocente()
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
    setShowOnboardingModal,
    userProfile,
    teacherPrograms,
    teacherQuizzes,
    teacherSection,
    version,
  } = panel
  // El plan se relee cuando el docente crea o borra algo: cambia cuántos
  // alumnos tiene contra su cupo.
  const { datos: planDatos, recargar: recargarPlan, cargado: planCargado } = usePlanDocente(
    `${teacherPrograms.length}-${teacherQuizzes.length}-${version}`,
  )

  // AG3 · «Para hoy» y «Esta semana» comparten una sola lectura; el arranque dice qué se omite arriba.
  const [arranqueMostrado, setArranqueMostrado] = useState<'lista' | 'listo' | null | undefined>(undefined)
  const lecturaDeLaSemana = useEstaSemana(version, seccionDeLaBarra === 'hoy')
  // AG2 · Alumnos y Grupos son un solo destino: el docente de curso abre en sus grupos y el resto en sus alumnos; `?vista=` lo fija.
  const modalidad = planDatos?.plan.modalidad ?? null
  const vista: 'alumnos' | 'grupos' = vistaDeLaUrl ?? (agregarDesdeLaUrl ? 'alumnos' : modalidad === 'curso' ? 'grupos' : 'alumnos')
  const vistaPendiente = !vistaDeLaUrl && !agregarDesdeLaUrl && !planCargado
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
  if (sesionCargando || !seccionLista) {
    return <EsqueletoPanel seccion={seccionDeLaBarra} />
  }

  return (
    <div className="space-y-4">
      <AvisoDePrueba plan={planDatos?.plan} onArranco={recargarPlan} />
      <ContadorDelPlan datos={planDatos} />
      <EstadoDelPlan datos={planDatos} />
      <AvisoDeEjemplo />
      {/* AC1: «Cómo das clases» (?comoDasClases=1) y el muro desde la campanita (?muro=1). */}
      <ComoDasClases
        actual={planDatos?.plan.modalidad ?? null}
        alGuardar={() => {
          recargarPlan()
          // La barra llama «Grupos» o «Alumnos» a su destino según la modalidad: se vuelve a leer en el servidor.
          router.refresh()
        }}
      />
      <MuroDesdeElAviso
        cupoGratis={planDatos?.plan.cupoGratis ?? cupoGratisPorDefecto()}
        precioBloque={planDatos?.renovar?.nivel === 1 ? (planDatos.renovar.mensual?.monto ?? null) : null}
      />

      {/* AG2 · Hoy: lo urgente, la semana, el arranque y Recomendar. */}
      {seccionDeLaBarra === 'hoy' && (
        <div className="space-y-4">
          <h1 className="sr-only">{NAVEGACION.docente.hoy}</h1>
          {/* AG2: la guía de esta pantalla, a la vista (el título «Hoy» es sólo para el lector de pantalla). */}
          <div className="flex justify-end">
            {/* Mientras no hay alumnos lo que hace falta es cargar el temario; después, cómo seguir a los alumnos. */}
            <ComoFunciona guia={(lecturaDeLaSemana.datos?.resumen.total ?? 0) === 0 ? 'cargar-el-programa' : 'grupos-y-alumnos'} />
          </div>
          {/* AB4: mientras 2 alumnos no practicaron, el arranque guiado reemplaza a los primeros pasos. */}
          <ArranqueGuiado
            tareas={teacherQuizzes}
            onSubirPrograma={() => setShowOnboardingModal(true)}
            onArmar={() => router.push('/teacher?seccion=tareas&armar=1')}
            refrescarCon={`${teacherPrograms.length}-${teacherQuizzes.length}-${teacherSection}-${version}`}
            alMostrar={setArranqueMostrado}
          >
            <HitosOnboarding
              onCrearMateria={() => setShowOnboardingModal(true)}
              onCargarTemario={() => router.push('/teacher?seccion=materias')}
              onArmarTarea={() => router.push('/teacher?seccion=tareas&armar=1')}
              onMandarTarea={() => router.push('/teacher?seccion=tareas')}
              refrescarCon={`${teacherPrograms.length}-${teacherQuizzes.length}-${teacherSection}-${version}`}
            />
          </ArranqueGuiado>
          <InicioDelDocente
            tareas={teacherQuizzes}
            lectura={lecturaDeLaSemana}
            arranque={arranqueMostrado}
            alAgregarAlumno={() => router.push('/teacher?seccion=alumnos&vista=alumnos&agregar=1')}
          />
          <EstaSemana lectura={lecturaDeLaSemana} sinExamenes />
          <Recomendar />
        </div>
      )}

      <MisTareas panel={panel} />
      <MisMaterias panel={panel} />

      {seccionDeLaBarra === 'alumnos' && (
        <div className="space-y-4">
          {vistaPendiente ? (
            <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
              <Cargando /> {MIS_GRUPOS.cargando}
            </p>
          ) : vista === 'alumnos' ? (
            <>
              <div className="flex flex-wrap items-center justify-end gap-3">
                {modalidad === 'particular' && <CopiarTuLink refrescarCon={version} />}
                <Link
                  href="/teacher?seccion=alumnos&vista=grupos"
                  className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                >
                  {modalidad === 'particular' ? MIS_GRUPOS.verLink : MIS_GRUPOS.verGrupos}
                </Link>
              </div>
              <MisAlumnos
                agregarAbierto={agregarAlumno}
                onAgregarCambia={(abierto) => {
                  setAgregarAlumno(abierto)
                  // Saca ?agregar=1 de la URL: si no, recargar reabre el diálogo.
                  if (!abierto && agregarDesdeLaUrl) router.replace('/teacher?seccion=alumnos')
                }}
                onArmarTarea={(materiaId) =>
                  router.push(`/teacher?seccion=tareas&armar=1${materiaId ? `&materia=${materiaId}` : ''}`)
                }
                refrescarCon={teacherPrograms.length}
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
                <Link
                  href="/teacher?seccion=alumnos&vista=alumnos"
                  className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
                >
                  {MIS_GRUPOS.verAlumnos}
                </Link>
              </div>
              <MisGrupos
                materias={teacherPrograms}
                alCambiar={() => panel.setVersion((v) => v + 1)}
                modalidad={modalidad}
                abrirCrear={crearGrupoDesdeLaUrl}
              />
            </>
          )}
        </div>
      )}
    </div>
  )
}
