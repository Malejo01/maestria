'use client'

import { useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useToast } from '@/hooks/use-toast'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { pedirJson } from '@/lib/pedir-json'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { viewerIdConocido } from '@/lib/viewer-cliente'
import { recargarPorOtraPersona } from '@/lib/lista-de-otra-persona'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { muestraLaPracticaExtra, type ConfigDePracticaExtra, type EstadoDePracticaExtra } from '@/lib/practica-extra'
import { useAppStore } from '@/lib/store'
import { empezarAEsperar } from '@/lib/espera-del-cuestionario'
import { PRACTICA_EXTRA as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

interface Reserva {
  ok: true
  id: number
  classroomId: number
  config: ConfigDePracticaExtra
  restantes: number
}

/**
 * P4 · "Practicar otra vez con preguntas nuevas", en los resultados de una
 * tarea (y de una práctica extra de esa tarea). Misma configuración que la
 * tarea, preguntas distintas, y NO cuenta como intento: no cambia la nota.
 *
 * No aparece si el plan del docente venció, si es un diagnóstico o sin la 036.
 * Con el tope del día (3) alcanzado, en su lugar va el texto del tope.
 */
export function PracticaExtra({ asignacionId, etiqueta, duenioDeLaLista, alVerse = false }: { asignacionId: number; etiqueta?: string; duenioDeLaLista?: string; /** EQD6.2 · En una lista: se pide recién cuando se ve (plegada, no se ve). */ alVerse?: boolean }) {
  const [estado, setEstado] = useState<EstadoDePracticaExtra | null>(null)
  const [armando, setArmando] = useState(false)
  const startQuiz = useAppStore((s) => s.startQuiz)
  const setActiveView = useAppStore((s) => s.setActiveView)
  const duenioDeLaTarea = useAppStore((s) => s.currentQuiz?.config?.duenio)
  const { toast } = useToast()
  const { antes, aviso } = useAntesDePracticar()

  // Sin IntersectionObserver se pide enseguida.
  const [visto, setVisto] = useState(() => !alVerse || typeof IntersectionObserver === 'undefined')
  const marca = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (visto || !marca.current) return
    const mirador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) setVisto(true)
    })
    mirador.observe(marca.current)
    return () => mirador.disconnect()
  }, [visto])

  useEffect(() => {
    if (!visto) return
    let vigente = true
    void pedirJson<EstadoDePracticaExtra>(`/api/student/practica-extra?asignacion=${asignacionId}`).then((r) => {
      if (vigente && !('error' in r)) setEstado(r.data)
    })
    return () => {
      vigente = false
    }
  }, [asignacionId, visto])

  // LS118a2: ya no se devuelve `null` antes de saber: la región viva existe desde el primer render (vacía mientras carga), así que un tope que viene
  // en la primera lectura entra en una región que ya estaba y se anuncia. Lo que se ve no cambia: sin tope ni práctica no hay nada a la vista.
  const muestra = muestraLaPracticaExtra(estado)
  const textoDelTope = muestra && (estado?.motivo === 'tope' || estado?.motivo === 'topeMes') ? (estado.motivo === 'topeMes' ? T.topeMes : T.tope) : null

  /** EQC1.12: el tope del mes solo lo sabe el servidor. Si esta lectura falla, queda lo que se veía. */
  const lecturas = useRef(0)
  async function releer() {
    const esta = ++lecturas.current
    const r = await pedirJson<EstadoDePracticaExtra>(`/api/student/practica-extra?asignacion=${asignacionId}`)
    // Una reserva o una lectura posterior sabe más que esta.
    if ('error' in r || esta !== lecturas.current) return null
    setEstado(r.data)
    return r.data
  }

  async function practicar() {
    setArmando(true)
    lecturas.current++
    const reserva = await pedirJson<Reserva>('/api/student/practica-extra', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // EQC6.2: de quién es la pantalla, para no gastarle una práctica a quien entró después.
      body: JSON.stringify({ asignacion: asignacionId, duenio: duenioDeLaLista ?? duenioDeLaTarea ?? viewerIdConocido() ?? undefined }),
    })
    if ('error' in reserva) {
      // EQC6.3 · La lista en pantalla es de otra persona: recargada, es la de la sesión.
      if (duenioDeLaLista && reserva.codigo === CODIGO_DE_OTRA_CUENTA) return recargarPorOtraPersona()
      if (reserva.error === T.tope) setEstado((e) => (e ? { ...e, disponible: false, motivo: 'tope', restantes: 0 } : e))
      else {
        // El tope del mes se explica en la tarjeta; lo demás, con un aviso.
        const ahora = reserva.error === T.noDisponible ? await releer() : null
        const detalle = reserva.codigo === CODIGO_DE_OTRA_CUENTA ? reserva.error : reserva.error === T.noDisponible ? T.noDisponible : T.falloDetalle
        if (ahora?.motivo !== 'topeMes') toast({ title: T.fallo, description: detalle })
      }
      setArmando(false)
      return
    }
    const { id, classroomId, config, restantes } = reserva.data
    // EQC1.11: la reserva ya gastó una del día, se abra o no. Se toma la cuenta del servidor (no se resta acá: no baja dos veces).
    setEstado((e) => (e ? { ...e, restantes } : e))
    // EQC1.12: la tarjeta también está en «Mis tareas»; si falla se vuelve ahí, no a unos resultados vacíos.
    const desde = useAppStore.getState().activeView
    const sigue = empezarAEsperar()
    try {
      const respuesta = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ practicaExtraId: id }),
      })
      const corte = await aiCutoffMessage(respuesta)
      const datos = (await respuesta.json().catch(() => null)) as { questions?: Question[] } | null
      const preguntas = Array.isArray(datos?.questions) ? datos.questions : []
      if (!sigue()) return
      if (!respuesta.ok || preguntas.length === 0) {
        setActiveView(desde)
        toast({ title: T.fallo, description: corte ?? T.falloDetalle })
        return
      }
      startQuiz(
        {
          subject: config.subject,
          subjectName: config.subjectName,
          area: config.area,
          topics: config.topics,
          mode: config.mode,
          questionCount: preguntas.length,
          questionTypes: config.questionTypes,
          nivel: config.nivel,
          grado: config.grado,
          pedagogyContext: config.pedagogyContext,
          classroomId,
          practicaExtraId: id,
          practicaDeTarea: asignacionId,
        },
        preguntas,
      )
    } catch {
      if (!sigue()) return
      setActiveView(desde)
      toast({ title: T.fallo, description: T.falloDetalle })
    } finally {
      setArmando(false)
      // EQC1.11: si era la última y la tarjeta sigue a la vista, el aviso del tope (no un botón que ya no puede).
      if (restantes === 0) setEstado((e) => (e ? { ...e, disponible: false, motivo: 'tope' } : e))
      void releer()
    }
  }

  // LS118: el aviso del tope reemplaza al botón; la región viva queda montada antes y el texto entra en ella.
  return (
    <>
      {!visto && <span ref={marca} aria-hidden="true" className="block h-px" />}
      <Anuncio texto={textoDelTope} />
      {aviso}
      {!muestra ? null : textoDelTope ? (
        <p aria-hidden="true" className="nota rounded-lg border border-borde bg-superficie-suave px-3 py-2 text-center text-texto">
          {textoDelTope}
        </p>
      ) : (
        <div className="space-y-1">
          <Boton variante="secundario" ancho disabled={armando} onClick={() => antes(() => void practicar())} className="min-h-12 whitespace-normal">
            {armando ? <Cargando /> : <RefreshCw aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />}
            {armando ? T.armando : (etiqueta ?? T.boton)}
          </Boton>
          <p className="nota text-center text-texto-suave">
            {T.detalle} {estado ? T.quedan(estado.restantes) : ''}
          </p>
        </div>
      )}
    </>
  )
}
