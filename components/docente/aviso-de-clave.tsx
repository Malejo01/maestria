'use client'

import { AlertTriangle, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { avisosDeClave } from '@/lib/avisos-de-clave'
import { normalizeQuestion } from '@/lib/normalize-questions'
import type { Question } from '@/lib/types'
import { AVISOS_DE_CLAVE, ETIQUETAS_ACCESIBLES } from '@/lib/textos'

const SIN_OPCIONES: readonly string[] = ['short_answer', 'numeric', 'true_false']

/** CL6a · Lleva el foco al primer campo del editor (o al contenedor, que tiene tabIndex -1). */
export function enfocarEditor(contenedor: HTMLElement | null) {
  if (!contenedor) return
  const campo = contenedor.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled), textarea:not(:disabled), select:not(:disabled)')
  ;(campo ?? contenedor).focus()
}

/**
 * CL4 + CM4 · El aviso de lo que se nota en la clave de una pregunta (reglas de CF1).
 * Lo comparten «Revisá y aprobá» y la revisión en vivo de Armar. Avisa, no bloquea y no
 * cambia lo que se guarda. Sin hallazgos no dibuja nada. «Editar» abre el editor de esa pregunta.
 */
export function AvisoDeClave({ pregunta, numero, onEditar }: { pregunta: unknown; numero: number; onEditar?: () => void }) {
  const avisos = avisosDeClave(pregunta)
  if (avisos.length === 0) return null
  // L13.3 (C358): sin opciones, el aviso no puede hablar de «las opciones». Con avisos, `pregunta` es un objeto.
  const sinOpciones = SIN_OPCIONES.includes(normalizeQuestion(pregunta as Question).type)
  const titulo = sinOpciones ? AVISOS_DE_CLAVE.tituloSinOpciones : AVISOS_DE_CLAVE.titulo
  return (
    <div
      role="note"
      aria-label={sinOpciones ? ETIQUETAS_ACCESIBLES.conContexto(titulo, ETIQUETAS_ACCESIBLES.deLaPregunta(numero)) : undefined}
      data-aviso-de-clave
      className="flex flex-col gap-2 rounded-md border border-flojo/40 bg-flojo-fondo p-3 sm:flex-row sm:items-center"
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 cuerpo-s font-semibold text-texto">
          <AlertTriangle className="h-4 w-4 shrink-0 text-flojo" aria-hidden="true" />
          {titulo}
        </p>
        {avisos.map((a) => (
          <p key={a.regla} className="nota text-texto">{a.texto}</p>
        ))}
        <p className="nota text-texto">{AVISOS_DE_CLAVE.podesGuardar}</p>
      </div>
      {onEditar && (
        <div className="flex shrink-0 flex-wrap gap-1">
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 h-auto"
            aria-label={sinOpciones
              ? ETIQUETAS_ACCESIBLES.conContexto(AVISOS_DE_CLAVE.editarEnAvisoSinOpciones, ETIQUETAS_ACCESIBLES.deLaPregunta(numero))
              : ETIQUETAS_ACCESIBLES.conContexto(AVISOS_DE_CLAVE.editarEnAviso, ETIQUETAS_ACCESIBLES.deLaPregunta(numero))}
            onClick={onEditar}
          >
            <Pencil className="mr-1 h-4 w-4" aria-hidden="true" />
            {AVISOS_DE_CLAVE.editar}
          </Button>
        </div>
      )}
    </div>
  )
}
