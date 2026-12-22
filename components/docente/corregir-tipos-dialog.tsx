'use client'

import { useEffect, useRef, useState } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'
import { ArrowDown, Sparkles } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { aplicables, aplicarPropuestas, type PropuestaDeCorreccion } from '@/lib/corregir-tipos'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { CORREGIR_TIPOS as T, TIPO_INCOHERENTE, ERRORES } from '@/lib/textos'
import type { Question } from '@/lib/types'
import { textoDelError } from '@/lib/mensaje-de-error'

/**
 * N2: el diálogo de antes → después. Pide las propuestas al servidor (que NO
 * guarda), muestra cada pregunta marcada con su corrección y una casilla
 * (todas tildadas), y recién con Aplicar le pasa las preguntas nuevas a
 * `alAplicar`, que decide cómo se guardan (Mis tareas: el PATCH con copia si
 * hay intentos; Revisar y editar: a la pantalla, sin guardar).
 */
export function CorregirTiposDialog({
  quizId,
  preguntas,
  abierto,
  guarda,
  onOpenChange,
  alAplicar,
  alBloquear,
  alCerrarFoco,
}: {
  quizId: number
  /** Las preguntas como están (en Revisar y editar, con lo no guardado). */
  preguntas: Question[]
  abierto: boolean
  /** Si «Aplicar» guarda (Mis tareas) o deja los cambios en pantalla (Revisar). */
  guarda?: boolean
  onOpenChange: (abierto: boolean) => void
  /** Devuelve un error para mostrar, o nada si salió bien (y el diálogo se cierra). */
  alAplicar: (nuevas: Question[], cambios: number) => Promise<string | void> | string | void
  /** Un 402 del plan: lo muestra quien abrió el diálogo. */
  alBloquear?: (bloqueo: CuerpoDeBloqueo) => void
  /** Se corre al cerrar, antes de que Radix devuelva el foco: con `preventDefault()` el foco lo maneja quien lo pasa. */
  alCerrarFoco?: (e: Event) => void
}) {
  const [propuestas, setPropuestas] = useState<PropuestaDeCorreccion[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [elegidas, setElegidas] = useState<Set<number>>(new Set())
  const [aplicando, setAplicando] = useState(false)
  const [vuelta, setVuelta] = useState(0)

  // Las preguntas y los avisos se leen al abrir (o al pedir otra vuelta): si cambian con el diálogo abierto, no se vuelve a pedir.
  const preguntasRef = useUltimo(preguntas)
  const onOpenChangeRef = useUltimo(onOpenChange)
  const alBloquearRef = useUltimo(alBloquear)

  const pedidoEnCurso = useRef<{ clave: string; respuesta: Promise<{ res: Response; data: { propuestas?: unknown; error?: unknown } }> } | null>(null)

  useEffect(() => {
    if (!abierto) {
      pedidoEnCurso.current = null
      return
    }
    let vigente = true
    // LS29: cada pedido puede gastar una llamada de IA. StrictMode corre el efecto dos veces seguidas:
    // el segundo reusa el pedido del primero (misma clave) en lugar de mandar otro.
    const clave = `${quizId}:${vuelta}`
    if (pedidoEnCurso.current?.clave !== clave) {
      pedidoEnCurso.current = {
        clave,
        respuesta: (async () => {
          const res = await fetch(`/api/teacher/quizzes/${quizId}/corregir-tipos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ questions: preguntasRef.current }),
          })
          const data = await res.json().catch(() => ({}))
          return { res, data }
        })(),
      }
    }
    const pedido = pedidoEnCurso.current.respuesta
    void (async () => {
      try {
        const { res, data } = await pedido
        if (!vigente) return
        const bloqueo = res.status === 402 ? leerBloqueo(data) : null
        if (bloqueo) {
          onOpenChangeRef.current(false)
          alBloquearRef.current?.(bloqueo)
          return
        }
        if (!res.ok || !Array.isArray(data?.propuestas)) {
          setError(typeof data?.error === 'string' ? textoDelError(data.error, ERRORES.corregirTipos) : ERRORES.corregirTipos)
          return
        }
        const lista = data.propuestas as PropuestaDeCorreccion[]
        setError(null)
        setPropuestas(lista)
        setElegidas(new Set(aplicables(lista).map((p) => p.indice)))
      } catch (e) {
        if (vigente) setError(textoDelError(e, ERRORES.corregirTipos))
      }
    })()
    return () => {
      vigente = false
    }
  }, [abierto, quizId, vuelta, preguntasRef, onOpenChangeRef, alBloquearRef])

  function cerrar(abrir: boolean) {
    if (aplicando) return
    if (!abrir) {
      setPropuestas(null)
      setError(null)
    }
    onOpenChange(abrir)
  }

  async function aplicar() {
    if (!propuestas) return
    setAplicando(true)
    const fallo = await alAplicar(aplicarPropuestas(preguntas, propuestas, elegidas), elegidas.size)
    setAplicando(false)
    if (fallo) {
      setError(fallo)
      return
    }
    setPropuestas(null)
    onOpenChange(false)
  }

  const cuantas = elegidas.size

  const sinNadaAplicable = propuestas !== null && aplicables(propuestas).length === 0

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent etiquetaDeCierre={T.cerrarVentana} onCloseAutoFocus={alCerrarFoco} className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="p-6 pb-3 pr-12 text-left">
          <DialogTitle>{T.titulo}</DialogTitle>
          <DialogDescription>{T.detalle(guarda ?? true)}</DialogDescription>
        </DialogHeader>

        <div data-testid="corregir-lista" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pb-3">
        {error && !propuestas ? (
          // Sin `detalle`: CargaFallida muestra su mensaje propio y no el texto crudo del servidor.
          <CargaFallida compacta que={T.queCargamos} onReintentar={() => setVuelta((n) => n + 1)} />
        ) : !propuestas ? (
          <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
            <Cargando /> {T.buscando}
          </p>
        ) : propuestas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.sinCambios}</p>
        ) : (
          <ul role="list" className="flex flex-col gap-3">
            {propuestas.map((p) => (
              <li key={p.indice} className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3">
                <div className="flex items-start gap-3">
                  {p.despues ? (
                    <Checkbox
                      id={`corregir-${p.indice}`}
                      aria-label={T.casilla(p.indice + 1, p.antes.question)}
                      // Área táctil de 44 px sin cambiar el tamaño visible (20 px + 12 por lado).
                      className="relative mt-0.5 size-5 after:absolute after:-inset-3 after:content-['']"
                      checked={elegidas.has(p.indice)}
                      onCheckedChange={(v) =>
                        setElegidas((prev) => {
                          const sig = new Set(prev)
                          if (v === true) sig.add(p.indice)
                          else sig.delete(p.indice)
                          return sig
                        })
                      }
                    />
                  ) : null}
                  <label htmlFor={`corregir-${p.indice}`} className="flex-1">
                    <span className="cuerpo-s font-semibold text-texto">{T.pregunta(p.indice + 1)}</span>
                    <span className="nota block text-texto-suave">
                      {p.despues &&
                        (p.via === 'regla' ? (
                          <span data-via="regla" className="etiqueta mr-2 inline-block rounded-full border border-borde bg-superficie-base px-2 py-0.5 text-texto-suave">
                            {T.pildoraRegla}
                          </span>
                        ) : (
                          <span data-via="ia" className="etiqueta mr-2 inline-flex items-center gap-1 rounded-full border border-borde bg-superficie-base px-2 py-0.5 text-texto-suave">
                            <Sparkles aria-hidden="true" className="size-3" strokeWidth={TRAZO_ICONO} />
                            {T.pildoraIa}
                          </span>
                        ))}
                      {TIPO_INCOHERENTE.detalle[p.problema]}
                    </span>
                  </label>
                </div>
                <Version etiqueta={T.antes} pregunta={p.antes} />
                {p.despues ? (
                  <>
                    <ArrowDown aria-hidden="true" className="mx-auto size-4 text-texto-suave" strokeWidth={TRAZO_ICONO} />
                    <Version etiqueta={T.despues} pregunta={p.despues} />
                  </>
                ) : (
                  <p className="nota text-texto-suave">
                    {T.noSePudo}: {p.motivo}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        {error && propuestas && (
          <p className="cuerpo-s text-flojo" role="alert">
            {T.noSeGuardo}: {error}
          </p>
        )}
        </div>

        <DialogFooter className="gap-2 border-t border-borde bg-superficie-base px-6 py-4">
          <Boton variante="secundario" disabled={aplicando} onClick={() => cerrar(false)}>
            {(error && !propuestas) || sinNadaAplicable ? T.cerrar : T.cancelar}
          </Boton>
          {propuestas && aplicables(propuestas).length > 0 && (
            <Boton disabled={aplicando || cuantas === 0} onClick={() => void aplicar()}>
              {aplicando ? T.aplicando(guarda ?? true) : T.aplicar(cuantas)}
            </Boton>
          )}
          {/* EQB13.4 · Ninguna se pudo corregir (casi siempre, la IA no respondió): sin esto el pie era un callejón con «Cancelar» solo. */}
          {/* EQB13.4b · Solo si alguna dependía de la IA: las que no tienen corrección automática (`via: null`) volverían iguales. */}
          {propuestas && sinNadaAplicable && propuestas.some((p) => p.via === 'ia') && (
            <Boton
              onClick={() => {
                setPropuestas(null)
                setError(null)
                setVuelta((n) => n + 1)
              }}
            >
              {T.reintentar}
            </Boton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Una versión de la pregunta: consigna, opciones y la respuesta correcta. */
function Version({ etiqueta, pregunta }: { etiqueta: string; pregunta: Question }) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-borde bg-superficie-base p-2">
      <p className="etiqueta text-texto-suave">{etiqueta}</p>
      <LaTeXRenderer content={pregunta.question} className="cuerpo-s text-texto" />
      {pregunta.type === 'multiple_choice' && (
        <ol role="list" className="cuerpo-s list-[upper-alpha] pl-6 text-texto">
          {pregunta.options.map((o, i) => (
            <li key={i} className={i === pregunta.correctAnswer ? 'font-semibold' : undefined}>
              <LaTeXRenderer content={o} />
              {i === pregunta.correctAnswer && <span className="nota text-logrado"> · {T.correcta}</span>}
            </li>
          ))}
        </ol>
      )}
      {pregunta.type === 'true_false' && (
        <p className="nota text-texto-suave">
          {T.correcta}: {pregunta.correctAnswer ? T.verdadero : T.falso}
        </p>
      )}
      {pregunta.type === 'short_answer' && (
        <p className="nota text-texto-suave">
          {T.correcta}: {pregunta.acceptedAnswers.join(' · ')}
        </p>
      )}
    </div>
  )
}
