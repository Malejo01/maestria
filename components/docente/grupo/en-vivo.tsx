'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { Check, ChevronDown, Lightbulb, X } from 'lucide-react'
import { Anuncio } from '@/components/sistema/anuncio'
import { Aparecer } from '@/components/sistema/aparecer'
import { useAnuncioDeCambio } from '@/hooks/use-anuncio-de-cambio'
import { abiertaVigente, contarRindiendo, estadoVisible, minutosSinLatido, resumenDeCasillas, type CasillaEnVivo, type FilaEnVivo } from '@/lib/en-vivo'
import { almacenDeSesion, EVENTO_RECORRIDO, leerRecorrido } from '@/lib/recorrido'
import { PAGINA_DEL_GRUPO, PISTA } from '@/lib/textos'
import { cn } from '@/lib/utils'

const T = PAGINA_DEL_GRUPO.tareas.enVivo

/** Cada cuánto se vuelve a leer. */
export const CADA_MS = 10_000
/** Cada cuánto se refrescan los «hace cuánto» (sin ir al servidor). */
const TIC_MS = 5_000

/** Lo que devuelve GET .../assignments/[assignmentId]/en-vivo. */
export interface DatosEnVivo {
  tipo: 'tarea' | 'diagnostico'
  conProgreso: boolean
  preguntas: { numero: number; id: string; enunciado: string }[]
  alumnos: FilaEnVivo[]
}

/** Segundos entre una fecha ISO y `ahora`, sin bajar de 0. */
export function segundosDesde(iso: string, ahora: number): number {
  return Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000))
}

/**
 * Lee cada ~10 s con `If-None-Match`: si nada cambió el servidor responde 304
 * y se queda lo que ya había. Con la pestaña oculta no pregunta.
 */
export function useEnVivo(grupoId: number, tareaId: number, cadaMs: number = CADA_MS): { datos: DatosEnVivo | null; falla: boolean } {
  const [datos, setDatos] = useState<DatosEnVivo | null>(null)
  const [falla, setFalla] = useState(false)

  useEffect(() => {
    let vigente = true
    let etag: string | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    async function leer() {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        try {
          const res = await fetch(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/en-vivo`, {
            headers: etag ? { 'If-None-Match': etag } : {},
            cache: 'no-store',
          })
          if (!vigente) return
          if (res.status === 304) setFalla(false)
          else if (res.ok) {
            etag = res.headers.get('ETag')
            setDatos((await res.json()) as DatosEnVivo)
            setFalla(false)
          } else setFalla(true)
        } catch {
          if (vigente) setFalla(true)
        }
      }
      if (vigente) timer = setTimeout(leer, cadaMs)
    }

    void leer()
    // Al volver a la pestaña, se lee enseguida (y se reprograma el ritmo).
    function alVolver() {
      if (document.visibilityState !== 'visible' || !vigente) return
      if (timer) clearTimeout(timer)
      void leer()
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vigente = false
      document.removeEventListener('visibilitychange', alVolver)
      if (timer) clearTimeout(timer)
    }
  }, [grupoId, tareaId, cadaMs])

  return { datos, falla }
}

function etiquetaDeCasilla(c: CasillaEnVivo): string {
  const base = etiquetaBase(c)
  return c.pidioPista ? `${base}${PISTA.enVivo.casilla(c.numero)}` : base
}

function etiquetaBase(c: CasillaEnVivo): string {
  if (c.estado === 'abierta') return T.casilla.abierta(c.numero)
  if (c.estado === 'sin_responder') return T.casilla.sinResponder(c.numero)
  if (c.acierto === true) return T.casilla.correcta(c.numero)
  if (c.acierto === false) return T.casilla.incorrecta(c.numero)
  return T.casilla.respondida(c.numero)
}

/** El número: ✓/✗ con ícono (no sólo color), la abierta con aro, la pendiente con borde punteado. */
function Casilla({ casilla, activa, onTocar }: { casilla: CasillaEnVivo; activa: boolean; onTocar: () => void }) {
  const { estado, acierto } = casilla
  return (
    <button
      type="button"
      onClick={onTocar}
      aria-pressed={activa}
      aria-label={etiquetaDeCasilla(casilla)}
      className={cn(
        'relative flex size-11 shrink-0 items-center justify-center rounded-md border cuerpo-s font-semibold tabular-nums',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
        estado === 'sin_responder' && 'border-dashed border-borde-fuerte text-texto-suave',
        estado === 'abierta' && 'border-2 border-accion bg-accion-tenue text-accion',
        estado === 'respondida' && acierto === null && 'border-borde-fuerte bg-superficie-suave text-texto',
        estado === 'respondida' && acierto === true && 'border-logrado bg-logrado-fondo text-logrado',
        estado === 'respondida' && acierto === false && 'border-flojo bg-flojo-fondo text-flojo',
        activa && 'ring-2 ring-foco ring-offset-1',
      )}
    >
      <span aria-hidden="true">{casilla.numero}</span>
      {estado === 'respondida' && acierto === true && (
        <Check aria-hidden="true" strokeWidth={3} className="absolute -right-1 -top-1 size-3.5 rounded-full bg-superficie-tarjeta" />
      )}
      {estado === 'respondida' && acierto === false && (
        <X aria-hidden="true" strokeWidth={3} className="absolute -right-1 -top-1 size-3.5 rounded-full bg-superficie-tarjeta" />
      )}
      {casilla.pidioPista && (
        <>
          <Lightbulb aria-hidden="true" strokeWidth={2.5} className="absolute -bottom-1 -right-1 size-4 rounded-full bg-superficie-tarjeta text-texto" data-pidio-pista />
          <span className="sr-only">{PISTA.enVivo.marca}</span>
        </>
      )}
    </button>
  )
}

function Detalle({ casilla, enunciado, total, onCerrar }: { casilla: CasillaEnVivo; enunciado: string; total: number; onCerrar: () => void }) {
  const veredicto = casilla.estado !== 'respondida' ? null : casilla.acierto === true ? T.detalle.correcta : casilla.acierto === false ? T.detalle.incorrecta : T.detalle.sinCorreccion
  return (
    <Aparecer>
      <div className="flex flex-col gap-1 rounded-md border border-borde bg-superficie-suave p-3" data-detalle-en-vivo>
        <div className="flex items-start justify-between gap-2">
          <p className="nota font-semibold text-texto">{T.detalle.titulo(casilla.numero, total)}</p>
          <button type="button" onClick={onCerrar} className="nota rounded-sm text-texto underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco">
            {T.detalle.cerrar}
          </button>
        </div>
        <p className="cuerpo-s whitespace-pre-line break-words text-texto">{enunciado}</p>
        {casilla.estado === 'respondida' ? (
          <>
            <p className="cuerpo-s break-words text-texto">
              <span className="font-semibold">{T.detalle.respondio}:</span> {casilla.respuesta ?? '—'}
              {veredicto && <span className="nota ml-2 font-semibold text-texto">· {veredicto}</span>}
            </p>
            {/* Sólo el docente ve esta lectura: la correcta no llega al alumno. */}
            {casilla.correcta && (
              <p className="cuerpo-s break-words text-texto">
                <span className="font-semibold">{T.correctaEs}:</span> {casilla.correcta}
              </p>
            )}
          </>
        ) : (
          <p className="cuerpo-s text-texto">{T.detalle.sinResponder}</p>
        )}
      </div>
    </Aparecer>
  )
}

function FilaDeAlumno({ fila, datos, ahora, primera = false }: { fila: FilaEnVivo; datos: DatosEnVivo; ahora: number; /** AT4: la demo señala la fila de preguntas de la primera. */ primera?: boolean }) {
  const [abierta, setAbierta] = useState<number | null>(null)
  const total = datos.preguntas.length
  const casilla = abierta === null ? null : fila.casillas.find((c) => c.numero === abierta) ?? null
  const enunciado = casilla ? datos.preguntas.find((p) => p.numero === casilla.numero)?.enunciado ?? '' : ''

  let linea: string
  const visible = estadoVisible(fila, ahora)
  const resumen = total > 10 ? resumenDeCasillas(fila.casillas) : null
  if (visible === 'dejo_de_responder') linea = T.dejoDeResponder(minutosSinLatido(fila.ultimaActividad, ahora) ?? 0)
  else if (fila.estado === 'termino' || fila.estado === 'a_medias') linea = fila.ultimaActividad ? T.ultima(T.hace(segundosDesde(fila.ultimaActividad, ahora))) : ''
  else if (fila.abierta && abiertaVigente(fila, ahora)) linea = T.abierta(fila.abierta.numero, total, T.hace(segundosDesde(fila.abierta.desde, ahora)))
  else linea = fila.abierta ? '' : datos.conProgreso ? T.sinAbierta : T.sinLatido

  return (
    <li className="flex flex-col gap-2 rounded-md border border-borde p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="cuerpo-s break-words font-semibold text-texto">{fila.nombre}</p>
        <p className="nota text-texto-suave">
          {visible === 'dejo_de_responder' ? T.estado.dejoDeResponder : T.estado[fila.estado === 'termino' ? 'termino' : fila.estado === 'a_medias' ? 'aMedias' : 'rindiendo']}
          {fila.intento !== null && fila.intento > 1 ? ` · ${T.intento(fila.intento)}` : ''}
        </p>
      </div>
      {resumen && (
        <p className="nota font-semibold text-texto">{T.resumenFila(resumen.respondidas, resumen.total, resumen.correctas, resumen.incorrectas)}</p>
      )}
      <div className="flex flex-wrap gap-1.5 p-1" role="group" aria-label={T.filaDe(fila.nombre)} data-recorrido={primera ? 'grupo-preguntas' : undefined}>
        {fila.casillas.map((c) => (
          <Casilla key={c.id} casilla={c} activa={abierta === c.numero} onTocar={() => setAbierta(abierta === c.numero ? null : c.numero)} />
        ))}
      </div>
      {linea && <p className="nota text-texto-suave">{linea}</p>}
      {casilla && <Detalle casilla={casilla} enunciado={enunciado} total={total} onCerrar={() => setAbierta(null)} />}
    </li>
  )
}

/** EQB13.1 · ¿El recorrido en curso (la demo) está señalando las casillas de preguntas? Entonces «En vivo» va desplegado. */
function useRecorridoSenalaPreguntas(): boolean {
  const [senala, setSenala] = useState(false)
  useEffect(() => {
    const leer = () => {
      const estado = leerRecorrido(almacenDeSesion())
      setSenala(estado?.pasos[estado.indice]?.objetivo === 'grupo-preguntas')
    }
    leer()
    window.addEventListener(EVENTO_RECORRIDO, leer)
    return () => window.removeEventListener(EVENTO_RECORRIDO, leer)
  }, [])
  return senala
}

/**
 * AO1 · Lo que rinde cada alumno de esta tarea o diagnóstico, en vivo: la fila
 * «1 2 3 …» con la numeración que ve el alumno, qué respondió, ✓/✗ (en tareas)
 * y qué pregunta tiene abierta y hace cuánto. Sólo la ve el docente del grupo.
 */
export function EnVivo({ grupoId, tareaId, buscandoAlumno = false, soloSiHayAlguien = false }: { grupoId: number; tareaId: number; /** EQD6.1 · Tarea cerrada: la sección aparece solo si alguien está rindiendo. */ soloSiHayAlguien?: boolean; /** LS13 · Se llegó con `?tarea=`: hasta el primer dato, se dice que se busca al alumno. */ buscandoAlumno?: boolean }) {
  const { datos, falla } = useEnVivo(grupoId, tareaId)
  // EQB2.2 · EQB14.2 · «En vivo» se pliega en todos los anchos: abierto si hay alguien rindiendo, salvo que el docente lo haya tocado.
  const [pliegueManual, setPliegueManual] = useState<boolean | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())
  const tic = useCallback(() => setAhora(Date.now()), [])

  useEffect(() => {
    const id = setInterval(tic, TIC_MS)
    return () => clearInterval(id)
  }, [tic])
  // Cuando llegan datos nuevos, los «hace cuánto» se calculan contra el reloj de ahora.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reloj: al llegar datos nuevos se recalcula «hace cuánto» contra la hora de ahora
    if (datos) tic()
  }, [datos, tic])

  const empezaron = useMemo(() => (datos?.alumnos ?? []).filter((a) => a.estado !== 'sin_empezar'), [datos])
  const rindiendo = contarRindiendo(empezaron, ahora)
  // LS481 · Quién empezó o terminó, dicho una vez cuando el refresco lo trae. Con los mismos datos el texto no se toca; el primer
  // pedido no anuncia nada (la pantalla recién se abrió y el resumen de arriba ya dice cómo está).
  const quienes = datos ? { empezaron: empezaron.map((a) => ({ id: a.userId, nombre: a.nombre })), terminaron: empezaron.filter((a) => a.estado === 'termino').map((a) => a.userId) } : null
  const anuncio = useAnuncioDeCambio(quienes, {
    igual: (a, b) => a.empezaron.length === b.empezaron.length && a.terminaron.length === b.terminaron.length && a.terminaron.every((id, i) => id === b.terminaron[i]),
    cambio: (antes, ahoraSon) => {
      // LS487 · Un nombre vacío no da « terminó.»: se dice «Un alumno».
      const dicho = (nombre: string | undefined) => (nombre?.trim() ? nombre : T.anuncio.sinNombre)
      const nuevosTerminaron = ahoraSon.terminaron.filter((id) => !antes.terminaron.includes(id)).map((id) => dicho(ahoraSon.empezaron.find((a) => a.id === id)?.nombre))
      const nuevos = ahoraSon.empezaron.filter((a) => !antes.empezaron.some((p) => p.id === a.id)).map((a) => dicho(a.nombre))
      // Si en el mismo refresco uno termina y otro empieza, se dicen las dos cosas en un solo texto.
      const partes = [...(nuevosTerminaron.length > 0 ? [T.anuncio.termino(nuevosTerminaron)] : []), ...(nuevos.length > 0 ? [T.anuncio.empezo(nuevos)] : [])]
      return partes.length > 0 ? partes.join(' ') : null
    },
  })

  const idPlegable = useId()
  // EQB13.1 · Si la demo señala las casillas de preguntas, se despliega: plegado, el globo no las encuentra.
  const senalaPreguntas = useRecorridoSenalaPreguntas()
  // EQB14.2b · Si se abrió solo porque alguien rendía, queda abierto: no se cierra mientras la docente lo mira cuando termina el último.
  const [seAbrioSolo, setSeAbrioSolo] = useState(false)
  if (rindiendo > 0 && !seAbrioSolo) setSeAbrioSolo(true)
  const desplegado = pliegueManual ?? (rindiendo > 0 || seAbrioSolo || senalaPreguntas)
  const plegable = desplegado ? '' : 'hidden'

  if (soloSiHayAlguien && rindiendo === 0 && !seAbrioSolo) return null

  return (
    <section aria-label={T.titulo} className="flex flex-col gap-2 rounded-md border border-borde p-3" data-en-vivo>
      <div className="flex flex-col gap-0.5">
        <h3 className="cuerpo-s font-bold text-texto">
          {!datos ? (
            T.titulo
          ) : (
            <button
              type="button"
              data-en-vivo-pliegue=""
              aria-expanded={desplegado}
              aria-controls={idPlegable}
              onClick={() => setPliegueManual(!desplegado)}
              className="cuerpo-s flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left font-bold text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco"
            >
              {T.plegado(rindiendo)}
              <ChevronDown aria-hidden="true" strokeWidth={2} className={cn('size-5 shrink-0', desplegado && 'rotate-180')} />
            </button>
          )}
        </h3>
        <p className={cn('nota text-texto-suave', plegable)} data-en-vivo-plegable="">{T.bajada}</p>
      </div>
      {/* LS124a · Un solo nodo vivo, siempre el mismo: «Cargando…» y después «N rindiendo ahora» son texto que CAMBIA en una región que ya estaba (antes el resumen
          nacía con su aviso en otro nodo y no se anunciaba la primera vez). Cambia sólo el estilo; lo que se ve es igual. */}
      <p role="status" className={datos ? 'nota font-semibold text-texto' : 'nota text-texto-suave'}>
        {!datos ? (falla ? T.noActualiza : buscandoAlumno ? T.buscandoAlumno : T.cargando) : rindiendo > 0 ? T.resumen(rindiendo) : T.nadie}
      </p>
      <Anuncio texto={anuncio} data-en-vivo-anuncio="" />
      {!datos ? null : (
        <div id={idPlegable} className={cn('flex flex-col gap-2', plegable)} data-en-vivo-plegable="">
          {empezaron.length > 0 && (
            <ul role="list" className="flex flex-col gap-2">
              {empezaron.map((fila, i) => (
                <FilaDeAlumno key={fila.userId} fila={fila} datos={datos} ahora={ahora} primera={i === 0} />
              ))}
            </ul>
          )}
          {empezaron.some((f) => f.casillas.some((c) => c.pidioPista)) && (
            <p className="nota flex items-center gap-1.5 text-texto-suave" data-leyenda-pista>
              <Lightbulb aria-hidden="true" strokeWidth={2.5} className="size-4 shrink-0 text-texto" />
              <span>
                <span className="font-semibold text-texto">{PISTA.enVivo.leyenda}.</span> {PISTA.enVivo.leyendaDetalle}
              </span>
            </p>
          )}
          {falla && <p className="nota text-texto-suave">{T.noActualiza}</p>}
        </div>
      )}
    </section>
  )
}

