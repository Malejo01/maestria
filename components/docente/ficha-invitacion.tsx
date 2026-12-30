'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import { SubirPrograma, useSubirPrograma } from '@/components/docente/subir-programa-diferido'
import { MandarAUnAlumno } from '@/components/docente/mandar-a-un-alumno'
import { CargaFallida } from '@/components/carga-fallida'
import { FichaPedagogica } from '@/components/docente/ficha-pedagogica'
import { SeccionDiagnostico } from '@/components/docente/seccion-diagnostico'
import { EditorPreparacion } from '@/components/docente/editor-preparacion'
import type { PreparacionDeGrupo } from '@/lib/fichas-server'
import { avisoDeProgramaPendiente } from '@/lib/materia-pendiente'
import { Boton } from '@/components/sistema/boton'
import type { FichaLeida } from '@/lib/fichas-server'
import { FICHA_PEDAGOGICA as T, MIGAS, MIS_ALUMNOS, ERRORES } from '@/lib/textos'
import { textoDelError } from '@/lib/mensaje-de-error'
import { ComoFunciona } from '@/components/sistema/como-funciona'
import { Migas } from '@/components/sistema/migas'
import { migasDeLaFicha } from '@/lib/migas'
import type { Modalidad } from '@/lib/modalidad'
import type { PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { useSearchParams } from 'next/navigation'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { AccionesDelLink } from '@/components/docente/acciones-del-link'
import { TareasQueEsperan } from '@/components/docente/tareas-que-esperan'
import { primerNombreDe } from '@/lib/nombres-cortos'

/**
 * J2: la ficha de alguien que todavía no entró. Así el docente arma la ficha
 * (y en J4, el diagnóstico) antes de mandarle el link. Cuando el alumno entra
 * con ese link y con el mismo nombre, la ficha pasa a ser suya.
 */
// LS99: «Subir programa» trae el asistente de materia entero y se abre con un clic: no viaja con la ficha.

export function FichaInvitacion({ invitacionId, modalidad, inicio }: { invitacionId: number; modalidad?: Modalidad | null; inicio?: PerfilDeInicio | null }) {
  const [datos, setDatos] = useState<FichaLeida | null>(null)
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)
  // La invitación ya no existe: el alumno entró y su ficha está en Mis alumnos.
  const [yaEntro, setYaEntro] = useState(false)
  // J6: marcar los temas que falló cambia la ficha; se relee y se vuelve a montar.
  const [version, setVersion] = useState(0)
  // AE3: la materia sin programa cuyo temario se está subiendo.
  const subirPrograma = useSubirPrograma()
  const url = `/api/teacher/fichas?invitacion=${invitacionId}`
  const urlPreparacion = `/api/teacher/alumnos/invitaciones/${invitacionId}`
  // AE4: qué prepara y para cuándo (migración 051). Sin ella no se muestra el editor.
  const [preparacion, setPreparacion] = useState<{ hayLa051: boolean; grupos: PreparacionDeGrupo[] } | null>(null)
  // EQC8.1: la fecha de examen se borró en «Qué prepara»; el formulario de la ficha no la vuelve a mandar.
  const [fechaBorrada, setFechaBorrada] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    // «No existe» (404: la invitación se usó porque el alumno entró) no es lo mismo que «falló la consulta».
    let respuesta: Response
    try {
      respuesta = await fetch(url)
    } catch (causa) {
      if (!sigueVigente(v)) return
      setError(textoDelError(causa, ERRORES.generico))
      return
    }
    if (!sigueVigente(v)) return
    if (respuesta.status === 404) {
      setYaEntro(true)
      setError(null)
      return
    }
    const cuerpo = await respuesta.json().catch(() => ({}) as Record<string, unknown>)
    if (!sigueVigente(v)) return
    if (!respuesta.ok) {
      setError(typeof cuerpo?.error === 'string' && cuerpo.error ? cuerpo.error : ERRORES.generico)
      return
    }
    const leida = cuerpo as unknown as FichaLeida
    setYaEntro(false)
    setError(null)
    setDatos(leida)
    setNombre(leida.nombre)
    // Un fallo acá no tumba la ficha: sin dato, el editor no se ofrece.
    try {
      const res = await fetch(urlPreparacion)
      const lectura = res.ok ? await res.json() : null
      if (!sigueVigente(v)) return
      setPreparacion(lectura ? { hayLa051: Boolean(lectura.hayLa051), grupos: Array.isArray(lectura.grupos) ? lectura.grupos : [] } : null)
    } catch {
      if (sigueVigente(v)) setPreparacion(null)
    }
  }, [url, urlPreparacion])

  useCargaInicial(leer)

  // AG2: miga «Alumnos > Nombre», o «Grupos > Grupo > Nombre» si se llegó desde un grupo (`?volver=`).
  const parametros = useSearchParams()
  const volver = (
    <Migas
      migas={migasDeLaFicha({
        nombre: nombre || MIGAS.ficha,
        volver: parametros?.get('volver'),
        grupo: parametros?.get('grupo'),
        modalidad,
        inicio,
      })}
    />
  )

  if (yaEntro) {
    return (
      <div className="flex flex-col gap-3">
        {volver}
        <section className="rounded-lg border border-borde bg-superficie-tarjeta p-6">
          <h1 className="titulo-m text-texto">{MIS_ALUMNOS.invitacionUsada.titulo}</h1>
          <p className="cuerpo-s mt-1 max-w-prose text-texto-suave">{MIS_ALUMNOS.invitacionUsada.detalle}</p>
          <Boton className="mt-4" asChild>
            <Link href="/teacher?seccion=alumnos&vista=alumnos">{MIS_ALUMNOS.invitacionUsada.ir}</Link>
          </Boton>
        </section>
      </div>
    )
  }

  if (error && !datos) {
    return (
      <div className="flex flex-col gap-3">
        {volver}
        <CargaFallida titular que={T.queCargamos} detalle={error} onReintentar={leer} />
      </div>
    )
  }
  if (!datos) return null

  // AE3: la materia del grupo del alumno, sin unidades, todavía no tiene programa.
  const materiaDelGrupo = datos.materias.find((m) => m.id === datos.grupo?.materiaId)
  const sinPrograma = materiaDelGrupo
    ? avisoDeProgramaPendiente([{ id: materiaDelGrupo.id, nombre: materiaDelGrupo.nombre, pendiente: materiaDelGrupo.unidades.length === 0 }])
    : null

  return (
    <div className="flex flex-col gap-3">
      {volver}
      <header className="flex flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:flex-row sm:items-start sm:p-6">
        <span
          aria-hidden="true"
          className="flex size-[42px] shrink-0 items-center justify-center rounded-md bg-superficie-suave font-titulo text-[1.0625rem] font-extrabold text-accion-hover"
        >
          {(nombre.trim()[0] ?? '?').toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
          <h1 className="titulo-l text-texto">{nombre}</h1>
          <ComoFunciona guia="grupos-y-alumnos" soloIcono />
        </div>
          <p className="nota mt-1 text-texto-suave">
            {T.todaviaNoEntro} · {T.pasaleElLink(nombre ? primerNombreDe(nombre) : null)}
          </p>
          {datos.grupo && (
            <>
              <TareasQueEsperan classroomId={datos.grupo.id} invitacionId={invitacionId} />
              <div className="mt-3">
                <AccionesDelLink nombre={nombre || datos.nombre} codigo={datos.grupo.codigo} />
              </div>
            </>
          )}
          {/* AS2: mandarle una tarea sólo a él, aunque todavía no haya entrado. */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <MandarAUnAlumno
              destino={{ invitacionId }}
              nombre={nombre}
              armarHref={datos.grupo ? `/teacher?seccion=tareas&armar=1&materia=${datos.grupo.materiaId}` : undefined}
            />
          </div>
          {sinPrograma && materiaDelGrupo && (
            <p className="mt-2 flex flex-wrap items-center gap-2">
              <span className="nota font-semibold text-flojo">{sinPrograma.texto}</span>
              <Boton
                variante="secundario"
                aria-label={MIS_ALUMNOS.programaPendiente.subirDe(materiaDelGrupo.nombre)}
                onClick={() => subirPrograma.abrir(materiaDelGrupo.id)}
                {...subirPrograma.botonProps()}
              >
                {MIS_ALUMNOS.programaPendiente.subir}
              </Boton>
            </p>
          )}
          {preparacion?.hayLa051 && (
            <EditorPreparacion
              key={invitacionId}
              enfocarAlAbrir
              url={urlPreparacion}
              inicial={preparacion.grupos[0]?.preparacion ?? null}
              fechaDeRespaldo={datos.disponible ? datos.ficha.fechaExamen : null}
              alBorrarFecha={() => setFechaBorrada(true)}
            />
          )}
        </div>
      </header>

      {datos.disponible && <p className="nota text-texto-suave" data-aparecen-cuando>{T.aparecenCuando()}</p>}

      <SubirPrograma
        {...subirPrograma.dialogoProps}
        alSubir={() => {
          setVersion((v) => v + 1)
          void leer()
        }}
      />

      <SeccionDiagnostico
        destino={{ invitacion: invitacionId }}
        nombre={nombre || null}
        alMarcarTemas={() => {
          setVersion((v) => v + 1)
          void leer()
        }}
      />

      {datos.disponible && (
        <FichaPedagogica
          key={`${version}-${datos.ficha.temasDificiles.join(',')}`}
          sinFechaDeExamen={Boolean(preparacion?.hayLa051)}
          url={url}
          nombreInicial={datos.nombre}
          inicial={fechaBorrada ? { ...datos.ficha, fechaExamen: null } : datos.ficha}
          materias={datos.materias}
          alGuardar={setNombre}
        />
      )}
    </div>
  )
}
