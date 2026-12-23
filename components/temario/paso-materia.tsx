'use client'

import { Campo, Etiqueta } from '@/components/sistema/campo'
import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { Opcion } from '@/components/sistema/opcion'
import { TOPES_DOCENTE } from '@/lib/topes-docente'
import { NOMBRE_DE_ICONO, SUBJECT_ICON_OPTIONS } from '@/lib/subject-appearance'
import { SUBJECT_ICON_COMPONENTS } from '@/lib/subject-icons'
import { WIZARD_TEMARIO } from '@/lib/textos'
import type { Nivel, SubjectIconName } from '@/lib/types'
import { normalizeTopicKey } from './clave-de-tema'

const T = WIZARD_TEMARIO.materia

/** Paso «Materia»: nombre, materias del plan oficial e ícono. */
export function PasoMateria({
  subjectName,
  nivel,
  grado,
  curriculumSubjects,
  iconName,
  onNombre,
  onElegirMateria,
  onIcono,
}: {
  subjectName: string
  nivel: Nivel | null
  grado: string
  curriculumSubjects: string[]
  iconName: SubjectIconName
  onNombre: (nombre: string) => void
  onElegirMateria: (materia: string) => void
  onIcono: (icono: SubjectIconName) => void
}) {
  const SelectedIcon = SUBJECT_ICON_COMPONENTS[iconName]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <Campo autoComplete="off"
          id="wizard-subject-name"
          etiqueta={T.nombre}
          placeholder={T.ejemplo}
          aria-required="true"
          value={subjectName}
          maxLength={TOPES_DOCENTE.nombreDeMateria}
          onChange={(event) => onNombre(event.target.value)}
        />
        <ContadorDeCaracteres largo={subjectName.length} max={TOPES_DOCENTE.nombreDeMateria} />

        {curriculumSubjects.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="nota text-texto-suave">{T.delPlan(nivel ?? '', grado)}</p>
            <div className="flex flex-wrap gap-2">
              {curriculumSubjects.map((materia) => (
                <Opcion
                  key={materia}
                  activa={normalizeTopicKey(subjectName) === normalizeTopicKey(materia)}
                  title={materia}
                  className="justify-start text-left"
                  onClick={() => onElegirMateria(materia)}
                >
                  {/* Nombres como «Espacio Institucional de Tutoría y Espacios de Definición
                      Institucional» son más largos que el botón: se leen enteros, en los renglones que
                      hagan falta (CU5, P2-1: revierte el line-clamp-2 de C154, que cortaba «… II» y
                      dejaba «… I» y «… II» iguales; esto es una columna de botones, no la grilla de LS398). */}
                  <span title={materia} className="min-w-0 text-left break-words [overflow-wrap:anywhere]">{materia}</span>
                </Opcion>
              ))}
            </div>
          </div>
        )}
      </div>

      <div role="group" aria-labelledby="wizard-icono" className="flex flex-col gap-2">
        <Etiqueta id="wizard-icono">{T.icono}</Etiqueta>
        <div className="flex items-center gap-2 rounded-md border border-borde bg-superficie-tarjeta px-3 py-2">
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-sm border border-borde bg-superficie-base"
          >
            <SelectedIcon className="size-4" />
          </span>
          <span className="cuerpo-s text-texto">{NOMBRE_DE_ICONO[iconName]}</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {SUBJECT_ICON_OPTIONS.map((icon) => {
            const Icon = SUBJECT_ICON_COMPONENTS[icon]
            return (
              <Opcion
                key={icon}
                activa={iconName === icon}
                onClick={() => onIcono(icon)}
                className="px-2"
                title={NOMBRE_DE_ICONO[icon]}
                aria-label={NOMBRE_DE_ICONO[icon]}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Opcion>
            )
          })}
        </div>
      </div>
      {/* El color por materia se fue: el sistema usa un solo azul. */}
    </div>
  )
}
