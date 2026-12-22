'use client'

import { useMemo, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { Cargando } from '@/components/sistema/cargando'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { PantallaDeLimite } from '@/components/docente/pantalla-de-limite'
import { AccionesDeCuestionario } from '@/components/docente/acciones-de-cuestionario'
import { AprobarDiagnostico } from '@/components/docente/grupo/aprobar-diagnostico'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { hastaEsteTema, planDiagnostico, resumirPlan, type CuestionarioPlaneado, type ModoDiagnostico } from '@/lib/diagnostico'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { DIAGNOSTICO, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { useEnvioUnico } from '@/hooks/use-envio-unico'
import type { ProgramUnit } from '@/lib/types'
import { cn } from '@/lib/utils'

const T = DIAGNOSTICO.dialogo

type Paso =
  | { tipo: 'elegir' }
  | {
      tipo: 'generando'
      diagnosticoId: number
      estados: ('pendiente' | 'generando' | 'listo' | 'fallo')[]
      /** L1: el id de cada cuestionario ya guardado, para sus acciones. */
      ids: (number | null)[]
    }

/**
 * J4: armar el diagnóstico. Se elige el modo y qué unidades entran, se ve el
 * resumen ("4 cuestionarios · 37 preguntas · unos 45 minutos") y se genera.
 *
 * Cada cuestionario es un pedido aparte: el docente ve el avance, y si uno
 * falla, los demás quedan asignados y se puede reintentar sólo ése.
 *
 * L1: al terminar ya está todo guardado y asignado; cada cuestionario listo
 * trae sus acciones (revisar y editar, ver como alumno, hacerlo, imprimir).
 */
export function ArmarDiagnostico({
  abierto,
  onCambiar,
  destino,
  materia,
  unidades,
  temasDificiles,
  alTerminar,
  nombre = null,
  particular = false,
  vocabulario: v = vocabularioDe(null),
}: {
  /** EQB19.1c · Docente particular: «tus alumnos de esta materia» en lugar de «del grupo». */
  particular?: boolean
  /** EQB19.1c · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
  abierto: boolean
  onCambiar: (abierto: boolean) => void
  /** { alumno } o { invitacion }, tal cual lo espera POST /api/teacher/diagnosticos. */
  destino: { alumno: string } | { invitacion: number } | { grupo: number }
  materia: string
  unidades: ProgramUnit[]
  temasDificiles: string[]
  alTerminar: () => void
  /** L1: a quién quedó asignado, para el "Listo". null: al grupo. */
  nombre?: string | null
}) {
  const consulta =
    'alumno' in destino
      ? `alumno=${encodeURIComponent(destino.alumno)}`
      : 'grupo' in destino
        ? `grupo=${destino.grupo}`
        : `invitacion=${destino.invitacion}`
  const deGrupo = 'grupo' in destino
  const [modo, setModo] = useState<ModoDiagnostico>('por_unidad')
  // L4: los temas destildados (destildar todos los de una unidad la excluye).
  const [temasExcluidos, setTemasExcluidos] = useState<Set<string>>(new Set())
  const [titulo, setTitulo] = useState('')
  const [paso, setPaso] = useState<Paso>({ tipo: 'elegir' })
  const { enviar, ocupado: enviando } = useEnvioUnico()
  const [error, setError] = useState<string | null>(null)
  const [bloqueo, setBloqueo] = useState<CuerpoDeBloqueo | null>(null)
  // AD1: los cuestionarios que ya se aprobaron y se mandaron desde este diálogo.
  const [mandados, setMandados] = useState<Set<number>>(new Set())

  const conTemas = unidades.filter((u) => u.topics.length > 0)
  const plan = useMemo(
    () => planDiagnostico(unidades, modo, { temasDificiles, temasExcluidos: [...temasExcluidos] }),
    [unidades, modo, temasDificiles, temasExcluidos],
  )
  const resumen = resumirPlan(plan)
  const ocupado = paso.tipo === 'generando' && paso.estados.some((e) => e === 'generando' || e === 'pendiente')

  function cerrar(siguiente: boolean) {
    if (ocupado) return
    onCambiar(siguiente)
    if (!siguiente) {
      setPaso({ tipo: 'elegir' })
      setError(null)
      setBloqueo(null)
      setTemasExcluidos(new Set())
      setTitulo('')
      setMandados(new Set())
    }
  }

  async function generarUno(
    diagnosticoId: number,
    cuestionario: CuestionarioPlaneado,
  ): Promise<{ quizId: number } | 'fallo' | CuerpoDeBloqueo> {
    try {
      const res = await fetch(`/api/teacher/diagnosticos/${diagnosticoId}/cuestionarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unidadId: cuestionario.unidadId,
          temas: cuestionario.temas.map(({ id, preguntas }) => ({ id, preguntas })),
          ...(titulo.trim() ? { titulo: titulo.trim() } : {}),
        }),
      })
      const datos = await res.json().catch(() => null)
      if (res.status === 402) {
        const frenado = leerBloqueo(datos)
        if (frenado) return frenado
      }
      return res.ok && datos?.quizId ? { quizId: Number(datos.quizId) } : 'fallo'
    } catch {
      return 'fallo'
    }
  }

  async function correr(diagnosticoId: number, indices: number[], base: Paso & { tipo: 'generando' }) {
    const estados = [...base.estados]
    const ids = [...base.ids]
    const mostrar = () => setPaso({ tipo: 'generando', diagnosticoId, estados: [...estados], ids: [...ids] })
    for (const i of indices) {
      estados[i] = 'generando'
      mostrar()
      const resultado = await generarUno(diagnosticoId, plan[i])
      if (resultado !== 'fallo' && !('quizId' in resultado)) {
        // Se frenó por el plan: lo que falta queda sin generar.
        for (const j of indices) if (estados[j] !== 'listo') estados[j] = 'fallo'
        mostrar()
        setBloqueo(resultado)
        return
      }
      if (resultado === 'fallo') {
        estados[i] = 'fallo'
      } else {
        estados[i] = 'listo'
        ids[i] = resultado.quizId
      }
      mostrar()
    }
    // K4: la ficha de abajo ya muestra los cuestionarios, sin esperar a que se cierre.
    alTerminar()
  }

  function generar() {
    if (plan.length === 0) return
    // LS454: una sola generación a la vez; la traba se pone en el mismo evento, antes del primer await.
    return enviar(async () => {
      setError(null)
      try {
        const res = await fetch('/api/teacher/diagnosticos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...destino, modo }),
        })
        const datos = await res.json().catch(() => null)
        if (res.status === 402) {
          const frenado = leerBloqueo(datos)
          if (frenado) {
            setBloqueo(frenado)
            return
          }
        }
        if (!res.ok || !datos?.diagnosticoId) throw new Error(datos?.error)
        const inicial: Paso & { tipo: 'generando' } = {
          tipo: 'generando',
          diagnosticoId: datos.diagnosticoId,
          estados: plan.map(() => 'pendiente' as const),
          ids: plan.map(() => null),
        }
        setPaso(inicial)
        await correr(datos.diagnosticoId, plan.map((_, i) => i), inicial)
      } catch {
        setError(T.fallo)
      }
    })
  }

  function reintentar() {
    if (paso.tipo !== 'generando') return
    const fallados = paso.estados.flatMap((e, i) => (e === 'fallo' ? [i] : []))
    void correr(paso.diagnosticoId, fallados, paso)
  }

  const fallados = paso.tipo === 'generando' ? paso.estados.filter((e) => e === 'fallo').length : 0
  const enCurso = paso.tipo === 'generando' ? paso.estados.findIndex((e) => e === 'generando') : -1

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent
        className={cn('rounded-lg border-borde', bloqueo ? 'sm:max-w-[560px]' : 'sm:max-w-[520px]')}
        // AG · El pie ya dice «Cerrar»: la X se nombra distinto para que no se oigan dos iguales.
        etiquetaDeCierre={paso.tipo === 'generando' ? T.cerrarVentana : T.cerrarSinArmar}
      >
        {bloqueo ? (
          <PantallaDeLimite bloqueo={bloqueo} onVolver={() => setBloqueo(null)} />
        ) : (
          <>
            <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
            <DialogDescription className="text-texto-suave">{particular && deGrupo ? T.detalleParticular(materia) : v(T.detalle('\u0000', deGrupo)).replace('\u0000', () => materia.replace(/\.$/, ''))}</DialogDescription>
            {deGrupo && paso.tipo === 'elegir' && <p className="nota text-texto-suave">{T.sirveParaAmbos}</p>}

            {paso.tipo === 'elegir' ? (
              <div className="flex flex-col gap-4">
                <fieldset>
                  <legend className="nota mb-2 font-semibold text-texto-suave">{T.modo}</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(['por_unidad', 'integral'] as const).map((opcion) => {
                      const textos = opcion === 'por_unidad' ? T.porUnidad : T.integral
                      return (
                        <label
                          key={opcion}
                          className={cn(
                            'flex cursor-pointer flex-col gap-1 rounded-md border p-3',
                            modo === opcion ? 'border-accion bg-accion-tenue' : 'border-borde-control bg-superficie-tarjeta',
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="modo-diagnostico"
                              value={opcion}
                              checked={modo === opcion}
                              onChange={() => setModo(opcion)}
                              className="size-5 accent-accion"
                            />
                            <span className="cuerpo-s font-bold text-texto">{textos.titulo}</span>
                          </span>
                          <span className="nota text-texto-suave">{textos.detalle}</span>
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                {conTemas.length === 0 ? (
                  <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
                ) : (
                  <SelectorDeTemas
                    unidades={conTemas}
                    excluidos={temasExcluidos}
                    alCambiar={setTemasExcluidos}
                  />
                )}

                <label className="flex flex-col gap-1">
                  <span className="nota font-semibold text-texto-suave">{T.tituloPropio}</span>
                  <input autoComplete="off"
                    value={titulo}
                    onChange={(evento) => setTitulo(evento.target.value)}
                    maxLength={80}
                    placeholder={T.tituloEjemplo}
                    className="cuerpo-s min-h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto"
                  />
                  <span className="nota text-texto-suave">{T.tituloAyuda[modo]}</span>
                </label>

                <div className="rounded-md border border-borde bg-superficie-base p-3">
                  <p className="cuerpo-s font-bold text-texto" aria-live="polite">
                    {plan.length > 0 ? T.resumen(resumen.cuestionarios, resumen.preguntas, resumen.minutos) : T.nada}
                  </p>
                  <p className="nota mt-1 text-texto-suave">{T.tipos}</p>
                </div>

                {error && (
                  <p className="nota text-flojo" role="alert">
                    {error}
                  </p>
                )}

                {/* A 390 px el pie se queda pegado abajo y deja libre la barra inferior (--alto-barra-inferior). */}
                <div className="sticky bottom-0 -mx-6 -mb-6 flex flex-col-reverse gap-2 border-t border-borde bg-background px-6 pt-3 pb-[calc(1.5rem+var(--alto-barra-inferior,0px))] sm:static sm:mx-0 sm:mb-0 sm:flex-row sm:justify-end sm:border-t-0 sm:bg-transparent sm:p-0">
                  <Boton variante="secundario" onClick={() => cerrar(false)}>
                    {T.cancelar}
                  </Boton>
                  <Boton onClick={generar} disabled={plan.length === 0 || enviando} aria-busy={enviando}>
                    {T.generar}
                  </Boton>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div aria-live="polite">
                  <p className="cuerpo-s font-bold text-texto">
                    {enCurso >= 0 ? T.generando(enCurso + 1, plan.length) : fallados > 0 ? T.fallaron(fallados) : T.listo(nombre)}
                  </p>
                  {enCurso >= 0 && <p className="nota mt-1 text-texto-suave">{T.tardaHasta}</p>}
                  {!ocupado && fallados === 0 && <p className="nota mt-1 text-texto-suave">{T.listoDetalle}</p>}
                </div>
                <ul role="list" className="flex flex-col gap-2">
                  {plan.map((c, i) => (
                    <li key={`${c.unidadId}-${i}`} className="cuerpo-s flex items-center gap-3 text-texto">
                      <span className="flex size-5 shrink-0 items-center justify-center">
                        {paso.estados[i] === 'generando' ? (
                          <Cargando />
                        ) : paso.estados[i] === 'listo' ? (
                          <Check aria-hidden="true" className="size-5 text-logrado" strokeWidth={TRAZO_ICONO} />
                        ) : paso.estados[i] === 'fallo' ? (
                          <X aria-hidden="true" className="size-5 text-flojo" strokeWidth={TRAZO_ICONO} />
                        ) : (
                          <span aria-hidden="true" className="size-2 rounded-full bg-borde-fuerte" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        {c.titulo}
                        <span className="nota block text-texto-suave">{DIAGNOSTICO.preguntas(c.total)}</span>
                      </span>
                      {!ocupado && paso.estados[i] === 'listo' && paso.ids[i] !== null && (
                        <>
                          {/* AD1: nada le llega al alumno hasta que se aprueba acá. */}
                          {mandados.has(paso.ids[i]!) ? (
                            <span className="nota text-texto-suave">{DIAGNOSTICO.aprobar.mandado}</span>
                          ) : (
                            <AprobarDiagnostico
                              quizId={paso.ids[i]!}
                              diagnosticoId={paso.diagnosticoId}
                              titulo={c.titulo}
                              alAprobar={() => {
                                setMandados((actual) => new Set(actual).add(paso.ids[i]!))
                                alTerminar()
                              }}
                            />
                          )}
                          <AccionesDeCuestionario
                            quizId={paso.ids[i]!}
                            titulo={c.titulo}
                            consulta={consulta}
                            acciones={mandados.has(paso.ids[i]!) ? ['revisar', 'verComoAlumno', 'hacerlo', 'imprimir'] : ['verComoAlumno', 'hacerlo', 'imprimir']}
                            // El cuestionario se abre encima de la ficha: el diálogo se cierra antes.
                            antesDeAbrir={() => cerrar(false)}
                          />
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                {!ocupado && (
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Boton variante={fallados > 0 ? 'secundario' : 'principal'} onClick={() => cerrar(false)}>
                      {T.cerrar}
                    </Boton>
                    {fallados > 0 && <Boton onClick={reintentar}>{T.reintentar}</Boton>}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/**
 * L4: qué entra, tema por tema. Cada unidad se despliega con sus temas
 * tildados; se puede destildar uno suelto, destildar todos excluye la unidad,
 * y "Hasta este tema" tilda todo lo anterior en el orden del programa y
 * destilda todo lo posterior ("vimos hasta suma y resta de fracciones").
 */
function SelectorDeTemas({
  unidades,
  excluidos,
  alCambiar,
}: {
  unidades: ProgramUnit[]
  excluidos: Set<string>
  alCambiar: (siguiente: Set<string>) => void
}) {
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set())
  const alternar = (ids: string[], incluir: boolean) => {
    const siguiente = new Set(excluidos)
    for (const id of ids) {
      if (incluir) siguiente.delete(id)
      else siguiente.add(id)
    }
    alCambiar(siguiente)
  }

  return (
    <fieldset>
      <legend className="nota mb-1 font-semibold text-texto-suave">{T.unidades}</legend>
      <p className="nota mb-2 text-texto-suave">{T.unidadesAyuda}</p>
      <ul role="list" className="flex max-h-72 flex-col overflow-y-auto">
        {unidades.map((u) => {
          const ids = u.topics.map((t) => t.id)
          const incluidos = ids.filter((id) => !excluidos.has(id)).length
          const abierta = abiertas.has(u.id)
          return (
            <li key={u.id} className="border-b border-borde last:border-b-0">
              <div className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  aria-label={u.name}
                  checked={incluidos > 0}
                  ref={(el) => {
                    if (el) el.indeterminate = incluidos > 0 && incluidos < ids.length
                  }}
                  onChange={() => alternar(ids, incluidos === 0)}
                  className="size-5 shrink-0 accent-accion"
                />
                <button
                  type="button"
                  aria-expanded={abierta}
                  onClick={() =>
                    setAbiertas((actual) => {
                      const siguiente = new Set(actual)
                      if (siguiente.has(u.id)) siguiente.delete(u.id)
                      else siguiente.add(u.id)
                      return siguiente
                    })
                  }
                  className="cuerpo-s flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 text-left text-texto"
                >
                  <span className="min-w-0 flex-1">{u.name}</span>
                  <span className="nota shrink-0 text-texto-suave">{T.temasDe(incluidos, ids.length)}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={cn('size-4 shrink-0 text-texto-suave transition-transform', abierta && 'rotate-180')}
                    strokeWidth={TRAZO_ICONO}
                  />
                </button>
              </div>
              {abierta && (
                <ul role="list" className="mb-2 ml-8 flex flex-col">
                  {u.topics.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-x-3">
                      <label className="cuerpo-s flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-texto">
                        <input
                          type="checkbox"
                          checked={!excluidos.has(t.id)}
                          onChange={() => alternar([t.id], excluidos.has(t.id))}
                          className="size-5 shrink-0 accent-accion"
                        />
                        <span className="min-w-0">{t.name}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => alCambiar(new Set(hastaEsteTema(unidades, t.id)))}
                        aria-label={T.hastaEsteTemaAria(t.name)}
                        className="nota min-h-11 shrink-0 underline underline-offset-2 text-texto-suave hover:text-texto"
                      >
                        {T.hastaEsteTema}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
