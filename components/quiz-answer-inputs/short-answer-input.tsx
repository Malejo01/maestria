'use client'

import { useRef, useState } from 'react'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { CAMPO_DE_RESPUESTA, ETIQUETAS_ACCESIBLES, TECLADO_MATEMATICO } from '@/lib/textos'
import { llevaBarra, ofreceBotonDeSimbolos } from '@/lib/notacion-matematica'
import { cn } from '@/lib/utils'
import { BarraMatematica } from './barra-matematica'
import type { ShortAnswerQuestion } from '@/lib/types'

interface ShortAnswerInputProps {
  question: ShortAnswerQuestion
  value: string
  submitted: boolean
  onChange: (value: string) => void
  isCorrect?: boolean | null
  disabled?: boolean
  /** BX4: el nombre de la materia; en una que no hace cuentas el botón de símbolos no se ofrece. */
  materia?: string
  /** LS466: avisar al recargar o cerrar con texto sin enviar. Lo pide el cuestionario. */
  avisarAlSalir?: boolean
}

/**
 * L3: con la barra de símbolos; lo que se guarda y corrige es el texto.
 * LS17: si la pregunta no tiene cuentas (una de didáctica o de historia), la
 * barra queda detrás de un botón.
 */
export function ShortAnswerInput({ question, value, submitted, onChange, isCorrect, disabled = false, materia, avisarAlSalir = false }: ShortAnswerInputProps) {
  // LS466: texto escrito y sin enviar → el navegador avisa al recargar o cerrar la pestaña.
  useCambiosSinGuardar(avisarAlSalir && !submitted && !disabled && value.trim() !== '')
  const campo = useRef<HTMLTextAreaElement>(null)
  const [abierta, setAbierta] = useState(false)
  const conBarra = abierta || llevaBarra(question)
  return (
    <div className="space-y-3">
      <textarea
        ref={campo}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={submitted || disabled}
        placeholder={CAMPO_DE_RESPUESTA.corta.placeholder}
        aria-label={submitted && isCorrect === null ? `${CAMPO_DE_RESPUESTA.corta.nombre} ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` : CAMPO_DE_RESPUESTA.corta.nombre}
        aria-required="true"
        autoComplete="off"
        rows={3}
        className={cn(
          'w-full p-4 rounded-lg border-2 bg-superficie-tarjeta/80 cuerpo-l font-medium transition-all resize-none',
          !submitted && 'border-borde-control focus:border-accion',
          submitted && isCorrect === null && 'border-accion border-4',
          submitted && isCorrect && 'border-logrado bg-logrado-fondo border-4',
          submitted && isCorrect === false && 'border-flojo bg-flojo/10 border-4'
        )}
      />
      {conBarra ? (
        <BarraMatematica campo={campo} valor={value} alCambiar={onChange} deshabilitada={submitted || disabled} />
      ) : (
        !submitted &&
        !disabled &&
        ofreceBotonDeSimbolos(materia) && (
          <button type="button" className="min-h-11 cuerpo-s font-medium text-texto-suave underline underline-offset-4 hover:text-texto" onClick={() => setAbierta(true)}>
            {TECLADO_MATEMATICO.mostrar}
          </button>
        )
      )}
    </div>
  )
}
