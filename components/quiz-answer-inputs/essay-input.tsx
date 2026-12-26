'use client'

import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import type { EssayQuestion } from '@/lib/types'
import { LARGO_MAXIMO_RESPUESTA } from '@/lib/ensayo'
import { ENSAYO, ETIQUETAS_ACCESIBLES } from '@/lib/textos'

interface EssayInputProps {
  question: EssayQuestion
  value: string
  submitted: boolean
  onChange: (value: string) => void
  disabled?: boolean
  /** Nombre accesible del campo cuando hay varios en pantalla (por defecto «Tu respuesta»). */
  etiqueta?: string
  /** LS466: avisar al recargar o cerrar con texto sin enviar. Solo el cuestionario lo pide; donde se guarda en cada tecla no hace falta. */
  avisarAlSalir?: boolean
  /** EQC7.1: enviada y sin corregir: se ve elegida y nada más. */
  sinCorregir?: boolean
}

/**
 * Ronda W · W5 — La respuesta larga: un campo grande y los criterios con los
 * que la va a corregir el docente (así el alumno sabe qué se espera). Nunca se
 * marca bien o mal acá: queda "En corrección".
 */
export function EssayInput({ question, value, submitted, onChange, disabled = false, etiqueta, avisarAlSalir = false, sinCorregir = false }: EssayInputProps) {
  // LS466: texto escrito y sin enviar → el navegador avisa al recargar o cerrar la pestaña.
  useCambiosSinGuardar(avisarAlSalir && !submitted && !disabled && value.trim() !== '')
  const palabras = value.trim() ? value.trim().split(/\s+/).length : 0
  return (
    <div className="space-y-3" data-ensayo>
      {question.rubrica.length > 0 && (
        <div className="rounded-md border border-borde bg-superficie-suave p-3">
          <p className="nota font-semibold text-texto">{ENSAYO.loQueSeEspera}</p>
          <ul className="nota mt-1 list-disc space-y-0.5 pl-5 text-texto">
            {question.rubrica.map((c) => (
              <li key={c.criterio}>{c.criterio}</li>
            ))}
          </ul>
        </div>
      )}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value.slice(0, LARGO_MAXIMO_RESPUESTA))}
        disabled={submitted || disabled}
        placeholder={ENSAYO.placeholder}
        aria-label={`${etiqueta ?? ENSAYO.tuRespuesta}${sinCorregir ? ` ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : ''}`}
        autoComplete="off"
        rows={9}
        maxLength={LARGO_MAXIMO_RESPUESTA}
        className="cuerpo w-full resize-y rounded-lg border-2 border-borde-control bg-superficie-tarjeta p-4 text-texto focus:border-accion"
      />
      <p className="nota text-right text-texto-suave">{ENSAYO.palabras(palabras)}</p>
      <ContadorDeCaracteres largo={value.length} max={LARGO_MAXIMO_RESPUESTA} />
    </div>
  )
}
