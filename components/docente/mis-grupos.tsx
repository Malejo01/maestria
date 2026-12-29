'use client'

import type { Modalidad } from '@/lib/modalidad'
import { useCallback, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { CrearGrupo } from '@/components/docente/grupo/crear-grupo'
import { ConfirmarCerrarGrupo } from '@/components/docente/grupo/confirmar-cerrar-grupo'
import { TarjetaDeGrupo } from '@/components/docente/tarjeta-de-grupo'
import { AccesoAlDiagnosticoDeAgosto } from '@/components/docente/acceso-diagnostico-agosto'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import Link from 'next/link'
import { Cargando } from '@/components/sistema/cargando'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { CLASES_DE_CAMPO } from '@/components/sistema/campo'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { etiquetaDeMateria, materiaDePrograma } from '@/lib/etiqueta-materia'
import { cursoQueRecibe } from '@/lib/recibe-por-link'
import { filtrarGrupos, UMBRAL_BUSQUEDA_DE_GRUPOS } from '@/lib/filtrar-grupos'
import { pedirJson } from '@/lib/pedir-json'
import { EMPEZAR_CON_UN_CURSO, ETIQUETAS_ACCESIBLES, MIS_GRUPOS as T, vocabularioDe } from '@/lib/textos'
import type { TeacherProgram } from '@/lib/types'
import { cn } from '@/lib/utils'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { errorParaMostrar } from '@/lib/sesion-vencida'

/** Una fila de GET /api/teacher/classrooms. */
export interface GrupoDelDocente {
  id: number
  teacher_program_id: number
  name: string
  join_code: string
  status: 'open' | 'closed'
  subject_name: string
  nivel: string | null
  grado: string | null
  member_count: number
  assignment_count: number
}

/**
 * L4: la pestaña *Mis grupos*, al mismo nivel que *Mis alumnos*. Cada grupo
 * con su materia, código, alumnos, tareas mandadas y link; cerrar, y los
 * cerrados aparte (plegados) con reabrir y borrar. Cerrar o borrar un grupo
 * nunca borra la materia.
 *
 * M3: la tarjeta abre la página del grupo (`/teacher/grupos/[id]`), donde
 * vive todo el seguimiento —alumnos, tareas, temas, diagnósticos— y se arma
 * un diagnóstico o se manda una tarea. "+ Crear grupo" va arriba.
 */
export function MisGrupos({
  materias,
  alCambiar,
  modalidad = null,
  abrirCrear = false,
  materiaPedida,
  materiasLeidas = true,
  materiasConError = false,
  onReintentarMaterias,
}: {
  materias: TeacherProgram[]
  /** EQB30.2 · Para que «Crear curso» no diga «creá la materia» antes de leerlas. */
  materiasLeidas?: boolean
  materiasConError?: boolean
  onReintentarMaterias?: () => void
  alCambiar?: () => void
  /** AC1: el particular no ve «Crear grupo». */
  modalidad?: Modalidad | null
  /** AG2 · `?crear=grupo`: abre el diálogo de «+ Grupo» (la acción de la barra del docente de curso). */
  abrirCrear?: boolean
  /** EQB31.2 · La materia que «Crear curso» trae elegida. */
  materiaPedida?: number | null
}) {
  // LS5: «curso» en lugar de «grupo» para quien tiene modalidad curso.
  const v = vocabularioDe(modalidad)
  const [grupos, setGrupos] = useState<GrupoDelDocente[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cerradosAbiertos, setCerradosAbiertos] = useState(false)
  const [borrando, setBorrando] = useState<GrupoDelDocente | null>(null)
  // AG5 · Cerrar un grupo pregunta antes.
  const [porCerrar, setPorCerrar] = useState<GrupoDelDocente | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [texto, setTexto] = useState('')
  const [programaId, setProgramaId] = useState<number | null>(null)

  const leer = useCallback(async (v?: Vigencia) => {
    const respuesta = await pedirJson<{ classrooms: GrupoDelDocente[] }>('/api/teacher/classrooms')
    if (!sigueVigente(v)) return
    if ('error' in respuesta) setError(errorParaMostrar(respuesta))
    else {
      setError(null)
      setGrupos(respuesta.data.classrooms)
    }
  }, [])

  useCargaInicial(leer)

  const todas = materias.map(materiaDePrograma)
  const etiqueta = (g: GrupoDelDocente) => {
    const programa = materias.find((m) => m.id === g.teacher_program_id)
    return programa ? etiquetaDeMateria(materiaDePrograma(programa), todas) : g.subject_name
  }

  async function cambiarEstado(grupo: GrupoDelDocente, status: 'open' | 'closed') {
    setOcupado(grupo.id)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    setOcupado(null)
    if ('error' in respuesta) setError(errorParaMostrar(respuesta))
    await leer()
    alCambiar?.()
  }

  // LS444 · Al terminar se avisa por voz con el nombre del grupo borrado.
  const [avisoDeBorrado, setAvisoDeBorrado] = useState<string | null>(null)

  async function borrar(grupo: GrupoDelDocente) {
    setOcupado(grupo.id)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupo.id}`, { method: 'DELETE' })
    setOcupado(null)
    setBorrando(null)
    if ('error' in respuesta) setError(errorParaMostrar(respuesta))
    else setAvisoDeBorrado(T.borrarDialogo.listo(grupo.name))
    await leer()
    alCambiar?.()
  }

  if (error && !grupos) {
    return (
      <div className="rounded-lg border border-borde bg-superficie-tarjeta">
        <CargaFallida que={v(T.queCargamos)} detalle={error} onReintentar={leer} />
      </div>
    )
  }
  if (!grupos) {
    return (
      <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
        <Cargando /> {modalidad === 'particular' ? T.particular.cargando : v(T.cargando)}
      </p>
    )
  }

  const todosLosAbiertos = grupos.filter((g) => g.status === 'open')
  const conBusqueda = todosLosAbiertos.length > UMBRAL_BUSQUEDA_DE_GRUPOS
  // Si la materia elegida ya no tiene grupos abiertos (se cerraron o borraron), el filtro vuelve a «Todas».
  const programaVigente = programaId !== null && todosLosAbiertos.some((g) => g.teacher_program_id === programaId) ? programaId : null
  const abiertos = conBusqueda ? filtrarGrupos(todosLosAbiertos, { texto, programaId: programaVigente }, etiqueta) : todosLosAbiertos
  const materiasDeLosGrupos = [...new Map(todosLosAbiertos.map((g) => [g.teacher_program_id, etiqueta(g)])).entries()]
  const limpiar = () => {
    setTexto('')
    setProgramaId(null)
  }
  const cerrados = grupos.filter((g) => g.status === 'closed')
  // EQB29.2b · Curso sin cursos abiertos: «Crear curso» es la acción del vacío y no se repite arriba.
  const crearEnElVacio = modalidad === 'curso' && todosLosAbiertos.length === 0
  const crearGrupo = <CrearGrupo materias={materias} materiasLeidas={materiasLeidas} materiasConError={materiasConError} onReintentarMaterias={onReintentarMaterias} modalidad={modalidad} abrirAlMontar={abrirCrear} materiaPedida={materiaPedida} />

  return (
    <div className="flex flex-col gap-4">
      {/* EQB35.1 · Ya leídos y sin ninguno abierto: «Mostrame dónde» avisa sin esperar la lista. */}
      {todosLosAbiertos.length === 0 && <span hidden data-recorrido-vacio="lista-de-grupos" />}
      {/* EQB23.1 · La particular no crea cursos: ni botón ni hueco. */}
      {modalidad !== 'particular' && !crearEnElVacio && <div className="flex justify-end">{crearGrupo}</div>}

      {error && (
        <p className="nota text-flojo" role="alert">
          {error}
        </p>
      )}

      {conBusqueda && (
        <div role="search" className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="buscar-grupo" className="sr-only">
            {v(T.busqueda.buscar)}
          </label>
          <div className="relative sm:w-72">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-texto-suave"
              strokeWidth={TRAZO_ICONO}
            />
            <input
              id="buscar-grupo"
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={v(T.busqueda.buscar)}
              autoComplete="off"
              enterKeyHint="search"
              className={cn(CLASES_DE_CAMPO, 'pl-9')}
            />
          </div>
          {materiasDeLosGrupos.length > 1 && (
            <>
              <label htmlFor="filtrar-grupo-materia" className="sr-only">
                {T.busqueda.materia}
              </label>
              <select
                id="filtrar-grupo-materia"
                value={programaVigente ?? ''}
                onChange={(e) => setProgramaId(e.target.value ? Number(e.target.value) : null)}
                className={cn(CLASES_DE_CAMPO, 'sm:w-56')}
              >
                <option value="">{T.busqueda.todasLasMaterias}</option>
                {materiasDeLosGrupos.map(([id, nombre]) => (
                  <option key={id} value={id}>
                    {nombre}
                  </option>
                ))}
              </select>
            </>
          )}
          <p className="nota text-texto-suave" role="status" aria-live="polite">
            {v(T.busqueda.resultado(abiertos.length))}
          </p>
        </div>
      )}

      {conBusqueda && abiertos.length === 0 ? (
        <EstadoVacio
          titulo={v(T.busqueda.ningunoCoincide)}
          detalle={T.busqueda.ningunoDetalle}
          accion={
            <Boton variante="secundario" onClick={limpiar}>
              {T.busqueda.limpiar}
            </Boton>
          }
        />
      ) : abiertos.length === 0 ? (
        <EstadoVacio
          titulo={modalidad === 'particular' ? T.particular.vacio.titulo : v(T.vacio.titulo)}
          detalle={modalidad === 'particular' ? T.particular.vacio.detalle : modalidad === 'curso' ? EMPEZAR_CON_UN_CURSO.vacioDeCursos : T.vacio.detalle}
          accion={
            crearEnElVacio ? (
              crearGrupo
            ) : (
              <Boton asChild>
                <Link href="/teacher?seccion=alumnos&vista=alumnos&agregar=1" data-recorrido="alumno">{T.vacio.agregar}</Link>
              </Boton>
            )
          }
        />
      ) : (
        <ul role="list" className="flex flex-col gap-4" data-recorrido="lista-de-grupos">
          {abiertos.map((g) => (
            <TarjetaDeGrupo
              key={g.id}
              grupo={g}
              materia={etiqueta(g)}
              ocupado={ocupado === g.id}
              alCerrar={() => setPorCerrar(g)}
              particular={modalidad === 'particular'}
              vocabulario={v}
              cursoQueRecibe={cursoQueRecibe(todosLosAbiertos)}
              mostrarNombre={todosLosAbiertos.some((otro) => otro.id !== g.id && otro.teacher_program_id === g.teacher_program_id)}
            />
          ))}
        </ul>
      )}

      {cerrados.length > 0 && (
        <section className="rounded-lg border border-borde bg-superficie-tarjeta">
          <button
            type="button"
            aria-expanded={cerradosAbiertos}
            onClick={() => setCerradosAbiertos((abierto) => !abierto)}
            className="flex min-h-11 w-full items-center justify-between gap-3 p-4 text-left"
          >
            <span>
              <span className="cuerpo block text-texto">{v(T.cerrados.titulo(cerrados.length))}</span>
              <span className="nota block text-texto-suave">{v(T.cerrados.detalle)}</span>
            </span>
            <ChevronDown
              aria-hidden="true"
              className={cn('size-5 shrink-0 text-texto-suave transition-transform', cerradosAbiertos && 'rotate-180')}
              strokeWidth={TRAZO_ICONO}
            />
          </button>
          {cerradosAbiertos && (
            <ul role="list" className="flex flex-col border-t border-borde">
              {cerrados.map((g) => (
                <li key={g.id} className="flex flex-col gap-3 border-b border-borde p-4 last:border-b-0 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="nota text-texto-suave">{etiqueta(g)}</p>
                    <p className="cuerpo-s font-bold text-texto">{g.name}</p>
                    <p className="nota text-texto-suave">{T.resumen(g.join_code, g.member_count, g.assignment_count)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Boton variante="secundario" aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.reabrir, g.name)} disabled={ocupado === g.id} onClick={() => void cambiarEstado(g, 'open')}>
                      {T.reabrir}
                    </Boton>
                    <Boton variante="secundario" aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.borrar, g.name)} disabled={ocupado === g.id} onClick={() => setBorrando(g)}>
                      {T.borrar}
                    </Boton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* El diagnóstico del 10/08 no se tomó dentro de un grupo y lee los intentos de
          todos los docentes: el acceso es sólo para admin (AD1). */}
      <AccesoAlDiagnosticoDeAgosto />

      <ConfirmarCerrarGrupo
        nombre={porCerrar?.name ?? null}
        vocabulario={v}
        ocupado={ocupado !== null}
        alCancelar={() => setPorCerrar(null)}
        alConfirmar={() => {
          const g = porCerrar
          setPorCerrar(null)
          if (g) void cambiarEstado(g, 'closed')
        }}
      />

      <Anuncio texto={avisoDeBorrado} />
      {/* LS444 · Borrar un grupo no se deshace: nombra el grupo y el foco empieza en «No borrar». */}
      <ConfirmarAccion
        abierto={Boolean(borrando)}
        titulo={T.borrarDialogo.titulo(borrando?.name ?? '')}
        detalle={borrando ? T.borrarDialogo.detalle(borrando.member_count, borrando.assignment_count) : ''}
        textoConfirmar={v(T.borrarDialogo.confirmar)}
        textoCancelar={T.borrarDialogo.cancelar}
        ocupado={ocupado !== null}
        alCancelar={() => setBorrando(null)}
        alConfirmar={() => borrando && void borrar(borrando)}
      >
        <p className="cuerpo-s text-texto">{v(T.borrarDialogo.materia)}</p>
      </ConfirmarAccion>
    </div>
  )
}
