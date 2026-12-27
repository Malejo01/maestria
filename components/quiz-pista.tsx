'use client'

import { CODIGO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { viewerIdConocido } from '@/lib/viewer-cliente'
import { CODIGO_DE_OTRA_CUENTA } from '@/lib/resultado-del-cliente'
import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Lightbulb } from 'lucide-react'
import { useSession } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { pistaPermitida, type ContextoDePista } from '@/lib/pista'
import type { Question } from '@/lib/types'
import { PISTA, SESION_VENCIDA } from '@/lib/textos'
import { useEnvioUnico } from '@/hooks/use-envio-unico'

type Estado = { tipo: 'quieto' } | { tipo: 'pidiendo' } | { tipo: 'lista'; pista: string; general?: boolean } | { tipo: 'aviso'; texto: string; reintentable: boolean } | { tipo: 'oculta' }

/**
 * AS7a: en qué pregunta de cada tarea se mostró la leyenda («Podés pedir una pista…»): sólo ahí, no en todas.
 * El Map de módulo es a propósito y se reinicia al recargar la página. La primera pregunta que se ve la
 * reclama en el render (síncrono, sin useEffect), así que dos preguntas no pueden mostrarla a la vez.
 */
const leyendaVista = new Map<number, string>()

/**
 * Ronda X · X1 — "Pedir una pista", antes de responder. Sólo en la práctica
 * (lib/pista.ts) y con cuenta (el invitado no tiene). Una por pregunta: la
 * pista pedida queda a la vista hasta pasar a la siguiente.
 */
export function QuizPista({
  question,
  contexto,
  respondida,
  nivel,
  grado,
  materia,
  alSerOtraPersona,
}: {
  question: Question
  contexto: ContextoDePista | null | undefined
  respondida: boolean
  nivel?: string
  grado?: string
  materia?: string
  /** EQC7.3 · El servidor dijo que en este aparato ahora está otra persona. */
  alSerOtraPersona?: () => void
}) {
  const { status } = useSession()
  const sinMovimiento = useReducedMotion()
  const { enviar, ocupado } = useEnvioUnico(question.id)
  const [porPregunta, setPorPregunta] = useState<Record<string, Estado>>({})
  const estado = porPregunta[question.id] ?? { tipo: 'quieto' }

  // AS3: en una tarea también la pide el invitado (tiene sesión de invitado, no de NextAuth).
  const enTarea = Boolean(contexto?.assignmentId)
  const visible = !((status !== 'authenticated' && !enTarea) || !pistaPermitida(contexto) || question.type === 'essay' || (respondida && estado.tipo !== 'lista'))
  const tareaId = Number(contexto?.assignmentId)
  if (visible && enTarea && !leyendaVista.has(tareaId)) leyendaVista.set(tareaId, question.id)
  const mostrarLeyenda = enTarea && leyendaVista.get(tareaId) === question.id
  if (!visible || estado.tipo === 'oculta') return null

  const poner = (e: Estado) => setPorPregunta((prev) => ({ ...prev, [question.id]: e }))

  function pedir() {
    // LS454: la traba va en el mismo evento: el botón se apaga recién al volver a dibujar y el segundo clic llega antes.
    return enviar(async () => {
      poner({ tipo: 'pidiendo' })
      try {
        const res = await fetch('/api/quiz/pista', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            // Sólo lo que decide si hay pista, no toda la configuración del cuestionario.
            contexto: {
              assignmentId: contexto?.assignmentId,
              practicaExtraId: contexto?.practicaExtraId,
              practicaDeTarea: contexto?.practicaDeTarea,
              previewOnly: contexto?.previewOnly,
              devolucion: contexto?.devolucion,
              limiteMinutos: contexto?.limiteMinutos,
              autodidacta: contexto?.autodidacta ? { tipo: contexto.autodidacta.tipo } : undefined,
              tipo: contexto?.tipo,
              pistasEnTareas: contexto?.pistasEnTareas,
            },
            nivel,
            grado,
            materia,
            // EQC6.1 · De quién es la pantalla (solo cuenta en una tarea).
            duenio: contexto?.duenio ?? viewerIdConocido() ?? undefined,
          }),
        })
        const body = (await res.json().catch(() => ({}))) as { pista?: string; general?: boolean; error?: string; motivo?: string; codigo?: string }
        // BA3: la IA no responde (los dos proveedores): la pista simplemente no aparece, sin error ni botón.
        if (body.motivo === 'ia_no_disponible') return poner({ tipo: 'oculta' })
        if (res.ok && body.pista) return poner({ tipo: 'lista', pista: body.pista, general: body.general === true })
        // Sin botón sólo cuando insistir no sirve (401, 403, 409, 422, 429); lo demás se puede reintentar (el servidor devuelve el cupo).
        // EQD4.4: el `error` que deja el aviso global habla de «lo que escribiste»; acá no se escribió nada.
        if (body.codigo === CODIGO_SESION_VENCIDA) return poner({ tipo: 'aviso', texto: SESION_VENCIDA.titulo, reintentable: false })
        if (res.status === 429) return poner({ tipo: 'aviso', texto: body.error || PISTA.tope, reintentable: false })
        if (res.status === 422) return poner({ tipo: 'aviso', texto: PISTA.sinPista, reintentable: false })
        if (res.status === 409 && body.codigo === CODIGO_DE_OTRA_CUENTA && alSerOtraPersona) return alSerOtraPersona()
        if (res.status === 409 && body.codigo === CODIGO_DE_OTRA_CUENTA) return poner({ tipo: 'aviso', texto: body.error || PISTA.error, reintentable: false })
        if (res.status === 409) return poner({ tipo: 'aviso', texto: PISTA.yaPedida, reintentable: false })
        // 401 y 403: «no te toca», insistir no cambia nada.
        if (res.status === 401) return poner({ tipo: 'aviso', texto: PISTA.sinSesion, reintentable: false })
        // AS8: «no hay pistas» sólo si el servidor lo dice (diagnóstico o sin la 063); otro 403 muestra lo que mande.
        if (res.status === 403) return poner({ tipo: 'aviso', texto: body.motivo === 'sin_pistas' ? PISTA.sinPistasEnTareas : body.error || PISTA.error, reintentable: false })
        poner({ tipo: 'aviso', texto: PISTA.error, reintentable: true })
      } catch {
        poner({ tipo: 'aviso', texto: PISTA.error, reintentable: true })
      }
    })
  }

  return (
    <div className="flex flex-col gap-2" data-pista={estado.tipo}>
      {(estado.tipo === 'quieto' || estado.tipo === 'pidiendo' || (estado.tipo === 'aviso' && estado.reintentable)) && (
        <>
          <Boton variante="secundario" className="self-start" onClick={pedir} disabled={estado.tipo === 'pidiendo' || ocupado}>
            <Lightbulb className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {estado.tipo === 'pidiendo' ? PISTA.pensando : estado.tipo === 'aviso' ? PISTA.probarDeNuevo : PISTA.pedir}
          </Boton>
          {enTarea && mostrarLeyenda && estado.tipo !== 'aviso' && <p className="nota text-texto-suave">{PISTA.avisoEnTareas}</p>}
        </>
      )}
      {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el texto entra adentro: una región que nace con el texto no se anuncia. Una sola región para la pista y para el aviso (nunca están los dos); la animación va adentro. */}
      <div role="status" className="empty:sr-only">
      <AnimatePresence initial={false}>
        {estado.tipo === 'lista' && (
          <motion.div
            key="pista"
            initial={sinMovimiento ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: sinMovimiento ? 0 : 0.18 }}
            className="flex items-start gap-2 rounded-md border border-borde bg-superficie-suave p-3"
          >
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-texto" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            <div className="space-y-1">
              {estado.general && <p className="nota text-texto">{PISTA.general}</p>}
              <p className="cuerpo-s text-texto">
                <span className="font-semibold">{PISTA.titulo}: </span>
                {estado.pista}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {estado.tipo === 'aviso' && <p className="cuerpo-s text-texto">{estado.texto}</p>}
      </div>
    </div>
  )
}
