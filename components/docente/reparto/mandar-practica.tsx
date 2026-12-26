'use client'

import { useCallback, useState } from 'react'
import { Send, Undo2 } from 'lucide-react'
import { AprobarPractica } from '@/components/docente/reparto/aprobar-practica'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pedirJson } from '@/lib/pedir-json'
import {
  alumnosQueRecibenAlgo,
  cuestionariosNecesarios,
  entranTodas,
  planDePractica,
  sinLosExcluidos,
  type PropuestaDeReparto,
} from '@/lib/reparto-practica'
import type { RepartoGuardado } from '@/lib/reparto-practica-server'
import { REPARTO } from '@/lib/textos'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { errorParaMostrar } from '@/lib/sesion-vencida'

const T = REPARTO

interface Vista {
  disponible: boolean
  permitido?: boolean
  propuesta?: PropuestaDeReparto
  quedan?: number | null
  reparto?: RepartoGuardado | null
}

const nombres = (lista: { nombre: string }[]) => lista.map((a) => a.nombre).join(', ')

/**
 * AD3: «Mandar la práctica que le corresponde a cada uno», en el reporte del
 * diagnóstico de un grupo. No pinta nada sin la 052/053 ni en el Aula.
 *
 * Tres momentos, todos en este mismo panel (sin diálogos encimados, porque la
 * revisión de cada práctica abre el suyo):
 *  1. la vista previa: qué práctica recibe cada alumno, con los alumnos tildados
 *     (se puede destildar) y lo que gasta del plan;
 *  2. «Revisá y aprobá» cada práctica (la compuerta de AC2): recién al aprobarla
 *     se manda, y sólo a los alumnos de esa práctica;
 *  3. «Deshacer», 24 horas.
 */
export function MandarPractica({ grupoId, diagnosticoId, alCambiar }: { grupoId: number; diagnosticoId: number; alCambiar?: () => void }) {
  const [vista, setVista] = useState<Vista | null>(null)
  const [abierto, setAbierto] = useState(false)
  const [excluidos, setExcluidos] = useState<Set<string>>(new Set())
  const [confirmando, setConfirmando] = useState(false)
  const [armando, setArmando] = useState<{ hechas: number; total: number } | null>(null)
  const [confirmandoDeshacer, setConfirmandoDeshacer] = useState(false)
  const [deshaciendo, setDeshaciendo] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const leer = useCallback(async (v?: Vigencia) => {
    // Siempre del servidor: lo que se ve después de generar, aprobar o deshacer no puede ser lo de antes.
    const respuesta = await pedirJson<Vista>(`/api/teacher/grupos/${grupoId}/reparto?diagnosticoId=${diagnosticoId}`, { cache: 'no-store' })
    if (!sigueVigente(v)) return
    setVista('error' in respuesta ? { disponible: false } : respuesta.data)
  }, [grupoId, diagnosticoId])
  useCargaInicial(leer)

  const propuesta = vista?.propuesta ? sinLosExcluidos(vista.propuesta, excluidos) : null

  if (!vista || !vista.disponible || !vista.propuesta || !propuesta) return null
  const reparto = vista.reparto ?? null
  const hayPropuesta = vista.propuesta.practicas.length > 0
  // Sin reparto en pie y sin nada que proponer, no hay botón: quedaría un botón que no hace nada.
  if (!reparto && !hayPropuesta) return null

  const practicas = propuesta.practicas.filter((p) => planDePractica(p) !== null)
  const recortada = { ...propuesta, practicas }
  const necesarios = cuestionariosNecesarios(recortada)
  const quedan = vista.quedan ?? null
  const entran = entranTodas(necesarios, quedan)

  async function generar(repartoId: number, ids: number[]) {
    for (const [i, practicaId] of ids.entries()) {
      setArmando({ hechas: i, total: ids.length })
      const r = await pedirJson<{ quizId: number }>(`/api/teacher/grupos/${grupoId}/reparto/${repartoId}/generar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ practicaId }),
      })
      if ('error' in r) {
        setError(errorParaMostrar(r))
        break
      }
      // Cada práctica que sale se refleja enseguida, sin esperar a las demás.
      await leer()
    }
    setArmando(null)
    await leer()
    alCambiar?.()
  }

  async function confirmar() {
    // Desde el primer clic: un doble clic no arma dos repartos.
    if (confirmando) return
    setConfirmando(true)
    try {
      await armar()
    } finally {
      setConfirmando(false)
    }
  }

  async function armar() {
    setError(null)
    setMensaje(null)
    const creado = await pedirJson<{ repartoId: number }>(`/api/teacher/grupos/${grupoId}/reparto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ diagnosticoId, excluidos: [...excluidos] }),
    })
    if ('error' in creado) {
      setError(errorParaMostrar(creado))
      return
    }
    const guardado = await pedirJson<{ reparto: RepartoGuardado }>(`/api/teacher/grupos/${grupoId}/reparto/${creado.data.repartoId}`)
    if ('error' in guardado) {
      setError(T.noSeLeyo)
      return
    }
    await generar(guardado.data.reparto.id, guardado.data.reparto.practicas.map((p) => p.id))
  }

  async function deshacer() {
    // LS371: un segundo clic en «Sí, deshacer» no manda otro POST (el segundo daría un aviso falso).
    if (!reparto || deshaciendo) return
    setDeshaciendo(true)
    setError(null)
    const r = await pedirJson<{ retiradas: number; cerradas: number; descartadas: number; fueraDePlazo: number; compartidas?: number }>(
      `/api/teacher/grupos/${grupoId}/reparto/${reparto.id}/deshacer`,
      { method: 'POST' },
    )
    setDeshaciendo(false)
    setConfirmandoDeshacer(false)
    if ('error' in r) {
      setError(T.deshacer.fallo)
      return
    }
    setMensaje(T.deshacer.hecho(r.data.retiradas, r.data.cerradas, r.data.descartadas, r.data.fueraDePlazo, r.data.compartidas))
    setExcluidos(new Set())
    // Ya no hay reparto en pie: se saca de la pantalla ahora, y se vuelve a leer para confirmarlo.
    setVista((actual) => (actual ? { ...actual, reparto: null } : actual))
    await leer()
    alCambiar?.()
  }

  const alternar = (userId: string) =>
    setExcluidos((actual) => {
      const nuevo = new Set(actual)
      if (nuevo.has(userId)) nuevo.delete(userId)
      else nuevo.add(userId)
      return nuevo
    })

  const faltanGenerar = reparto?.practicas.filter((p) => p.estado === 'sin_generar') ?? []
  const sinAprobar = reparto?.practicas.filter((p) => p.estado !== 'mandada').length ?? 0
  const sePuedeDeshacer = reparto?.practicas.some((p) => p.puedeDeshacer || p.estado !== 'mandada') ?? false

  return (
    <div className="flex flex-col gap-3">
      {/* LS118: regiones vivas siempre montadas; el progreso y el resultado entran en ellas. */}
      <Anuncio texto={armando ? T.armando(armando.hechas, armando.total) : null} />
      <Anuncio texto={mensaje} />
      {/* LS124c · Al destildar a todos la lista queda sin repartos: eso se oye con la región ya montada; el aviso visible queda igual, sin leerse dos veces. */}
      <Anuncio texto={!reparto && abierto && vista.permitido !== false && practicas.length === 0 ? (hayPropuesta ? T.vista.ninguna : T.vista.nadie) : null} />
      {/* B2: un reparto en pie se ve acá mismo, sin tocar nada: cuántas faltan aprobar y los botones. */}
      {reparto && (
        <section aria-label={T.revisar.titulo} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <div>
            <h5 className="cuerpo-s font-bold text-texto">{T.revisar.titulo}</h5>
            <p className="nota text-texto-suave">{T.revisar.enPie(reparto.practicas.length, sinAprobar)}</p>
            {sinAprobar > 0 && <p className="nota text-texto-suave">{T.revisar.detalle}</p>}
          </div>
          <ul role="list" className="flex flex-col gap-2">
            {reparto.practicas.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 rounded-md border border-borde p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="cuerpo-s font-bold text-texto">{p.titulo}</p>
                  <p className="nota text-texto-suave">
                    {p.estado === 'mandada' ? T.revisar.mandada(p.userIds.length) : p.estado === 'por_aprobar' ? T.revisar.sinAprobar : T.revisar.sinGenerar}
                    {' · '}
                    {T.vista.recibe(p.userIds.length)}
                  </p>
                </div>
                {p.estado === 'por_aprobar' && p.teacherQuizId !== null && (
                  <AprobarPractica
                    grupoId={grupoId}
                    repartoId={reparto.id}
                    practicaId={p.id}
                    quizId={p.teacherQuizId}
                    unidad={p.titulo}
                    alAprobar={() => {
                      void leer()
                      alCambiar?.()
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
          {faltanGenerar.length > 0 && !armando && (
            <Boton variante="secundario" onClick={() => void generar(reparto.id, faltanGenerar.map((p) => p.id))}>
              {T.revisar.generarFaltantes}
            </Boton>
          )}
          {armando && (
            <p className="nota text-texto-suave" aria-hidden="true">
              {T.armando(armando.hechas, armando.total)}
            </p>
          )}
          {sePuedeDeshacer && (
            <div className="flex flex-col items-start gap-2 border-t border-borde pt-3">
              {confirmandoDeshacer ? (
                <>
                  <p className="cuerpo-s text-texto">{T.deshacer.confirmar}</p>
                  <div className="flex flex-wrap gap-2">
                    <Boton variante="principal" disabled={deshaciendo} aria-busy={deshaciendo} onClick={() => void deshacer()}>
                      {T.deshacer.confirmarBoton}
                    </Boton>
                    <Boton variante="secundario" onClick={() => setConfirmandoDeshacer(false)}>
                      {T.cerrar}
                    </Boton>
                  </div>
                </>
              ) : (
                <>
                  {/* Destructiva: va aparte y como texto, no con el peso de «Revisá y aprobá». */}
                  <button
                    type="button"
                    onClick={() => setConfirmandoDeshacer(true)}
                    className="nota inline-flex min-h-11 items-center gap-2 rounded-md px-1 text-texto-suave underline underline-offset-2 hover:text-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion"
                  >
                    <Undo2 aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                    {T.deshacer.boton}
                  </button>
                  <p className="nota text-texto-suave">{T.deshacer.detalle}</p>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Mientras haya un reparto en pie no se arma otro: el botón no aparece. */}
      {!reparto && !abierto && (
        <div className="flex w-full flex-col items-start gap-2">
          {/* En 390 px el nombre completo se cortaba: el botón ocupa el ancho y dice lo corto; el completo va en el título. */}
          <Boton variante="secundario" ancho className="flex-wrap" title={T.boton} onClick={() => setAbierto(true)}>
            <Send aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.botonCorto}
          </Boton>
        </div>
      )}

      {!reparto && abierto && (
        <section aria-label={T.titulo} className="flex flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <header className="flex flex-col gap-1">
            <h4 className="cuerpo-l text-texto">{T.titulo}</h4>
            <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
          </header>

          {vista.permitido === false ? (
            <p className="cuerpo-s text-texto">{T.soloParticular}</p>
          ) : (
            <div className="flex flex-col gap-4">
              {practicas.length > 0 ? (
                <p className="cuerpo-s font-bold text-texto">{T.vista.resumen(practicas.length, alumnosQueRecibenAlgo(recortada))}</p>
              ) : (
                <p className="cuerpo-s text-texto" aria-hidden="true">
                  {hayPropuesta ? T.vista.ninguna : T.vista.nadie}
                </p>
              )}
              {/* B1: la lista y sus casillas se ven siempre, también con todos destildados: así se puede volver a tildar. */}
              <ul role="list" className="flex flex-col gap-3">
                {vista.propuesta.practicas.map((practica) => {
                  const vigente = practicas.find((p) => p.clave === practica.clave)
                  return (
                    <li key={practica.clave} className="flex flex-col gap-2 rounded-md border border-borde p-3">
                      <div>
                        <p className="cuerpo-s font-bold text-texto">{T.vista.unidad(practica.unidad)}</p>
                        {/* Sin alumnos tildados esta práctica no se arma: no se dice «La reciben 0 alumnos». */}
                        {vigente && (
                          <p className="nota text-texto-suave">
                            {T.vista.recibe(vigente.alumnos.length)}
                            {` · ${T.vista.temas(vigente.temas.map((t) => t.nombre).join(', '))}`}
                          </p>
                        )}
                      </div>
                      <ul role="list" className="flex flex-col gap-1">
                        {practica.alumnos.map((alumno) => (
                          <li key={alumno.userId}>
                            <label className="flex min-h-11 cursor-pointer items-center gap-3 cuerpo-s text-texto">
                              <input
                                type="checkbox"
                                className="size-5 shrink-0 accent-[var(--accion)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accion"
                                checked={!excluidos.has(alumno.userId)}
                                onChange={() => alternar(alumno.userId)}
                                aria-label={T.vista.destildar(alumno.nombre, practica.unidad)}
                              />
                              <span>{alumno.nombre}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </li>
                  )
                })}
              </ul>
              {vista.propuesta.sinPractica.length > 0 && <p className="nota text-texto-suave">{T.vista.sinPractica(nombres(vista.propuesta.sinPractica))}</p>}
              {vista.propuesta.noRindieron.length > 0 && <p className="nota text-texto-suave">{T.vista.noRindieron(nombres(vista.propuesta.noRindieron))}</p>}
              {practicas.length > 0 && (
                <p className={entran ? 'nota text-texto-suave' : 'nota text-flojo'} role={entran ? undefined : 'alert'}>
                  {entran ? T.cupo.gasta(necesarios, quedan) : T.cupo.noEntran(necesarios, quedan ?? 0)}
                </p>
              )}
              {hayPropuesta && (
                <div>
                  <Boton disabled={practicas.length === 0 || !entran || armando !== null || confirmando} onClick={() => void confirmar()}>
                    {armando ? <Cargando /> : <Send aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
                    {armando ? T.armando(armando.hechas, armando.total) : practicas.length > 0 ? T.confirmar(practicas.length) : T.confirmar(1)}
                  </Boton>
                </div>
              )}
            </div>
          )}

          <div>
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              {T.cerrar}
            </Boton>
          </div>
        </section>
      )}

      {mensaje && (
        <p className="nota text-texto-suave" aria-hidden="true">
          {mensaje}
        </p>
      )}
      {error && (
        <p className="nota text-flojo" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
