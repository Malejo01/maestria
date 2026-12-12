'use client'

import { Campo, Etiqueta } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Opcion } from '@/components/sistema/opcion'
import { Sparkles } from 'lucide-react'
import { WIZARD_TEMARIO, contar } from '@/lib/textos'
import type { Nivel, PedagogyProfile } from '@/lib/types'
import { Superficie } from './temario-ui'

const T = WIZARD_TEMARIO.comoDas

const ASSESSMENT_OPTIONS: { value: PedagogyProfile['assessmentStyle']; label: string }[] = [
  { value: 'teorico', label: T.enfoques.teorico },
  { value: 'practico', label: T.enfoques.practico },
  { value: 'mixto', label: T.enfoques.mixto },
]

/** Un ejemplo no pisa lo que el docente ya escribió: se suma en otra línea (y si ya está, no se repite). */
function agregarEjemplo(actual: string, ejemplo: string): string {
  if (!actual.trim()) return ejemplo
  if (actual.includes(ejemplo)) return actual
  return `${actual.trimEnd()}
${ejemplo}`
}

/** Paso «Cómo das la materia»: carrera, complejidad, enfoque, metodología y el resumen. */
export function PasoComoDas({
  nivel,
  grado,
  subjectName,
  pedagogy,
  unitCount,
  topicCount,
  onPedagogy,
}: {
  nivel: Nivel | null
  grado: string
  subjectName: string
  pedagogy: PedagogyProfile
  unitCount: number
  topicCount: number
  onPedagogy: (cambio: Partial<PedagogyProfile>) => void
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="cuerpo-s text-texto-suave">{T.aviso}</p>

      {nivel === 'Superior' && (
        <Campo autoComplete="off"
          id="wizard-carrera"
          etiqueta={T.carrera}
          placeholder={T.ejemploCarrera}
          value={pedagogy.degree}
          onChange={(event) => onPedagogy({ degree: event.target.value })}
        />
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div role="group" aria-labelledby="wizard-complejidad" className="flex flex-col gap-2">
          <Etiqueta id="wizard-complejidad">{T.complejidad}</Etiqueta>
          <div className="grid grid-cols-3 gap-2">
            {T.complejidades.map((option) => (
              <Opcion
                key={option}
                activa={pedagogy.complexity === option}
                onClick={() => onPedagogy({ complexity: option })}
                className="px-2"
              >
                {option}
              </Opcion>
            ))}
          </div>
        </div>

        <div role="group" aria-labelledby="wizard-enfoque" className="flex flex-col gap-2">
          <Etiqueta id="wizard-enfoque">{T.enfoque}</Etiqueta>
          <div className="grid grid-cols-3 gap-2">
            {ASSESSMENT_OPTIONS.map((option) => (
              <Opcion
                key={option.value}
                activa={pedagogy.assessmentStyle === option.value}
                onClick={() => onPedagogy({ assessmentStyle: option.value })}
                className="px-2"
              >
                {option.label}
              </Opcion>
            ))}
          </div>
        </div>
      </div>

      <Campo autoComplete="off"
        id="wizard-methodology"
        multilinea
        rows={5}
        etiqueta={T.metodologia}
        ayuda={T.metodologiaAyuda}
        placeholder={T.ejemploMetodologia}
        value={pedagogy.methodology}
        onChange={(event) => onPedagogy({ methodology: event.target.value })}
      />

      <div role="group" aria-labelledby="wizard-ejemplos-metodologia" className="flex flex-col gap-2">
        <p id="wizard-ejemplos-metodologia" className="nota text-texto-suave">{T.ejemplosTitulo}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {T.ejemplos.map((ejemplo) => (
            <Opcion
              key={ejemplo}
              activa={pedagogy.methodology.includes(ejemplo)}
              onClick={() => onPedagogy({ methodology: agregarEjemplo(pedagogy.methodology, ejemplo) })}
              className="w-full justify-start text-left sm:w-auto"
            >
              {ejemplo}
            </Opcion>
          ))}
        </div>
      </div>

      <Superficie className="gap-1 bg-superficie-base">
        <p className="cuerpo flex items-center gap-2 text-texto">
          <Sparkles aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
          {T.resumen}
        </p>
        <p className="cuerpo-s text-texto-suave">
          <strong className="text-texto">{subjectName}</strong> · {nivel} · {grado}
        </p>
        <p className="cuerpo-s text-texto-suave">
          {contar(unitCount, 'unidad', 'unidades')} y {contar(topicCount, 'tema', 'temas')}.
        </p>
      </Superficie>
    </div>
  )
}
