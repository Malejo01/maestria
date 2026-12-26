'use client'

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { AlertTriangle, Users } from 'lucide-react'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { DIAGNOSTICO, REGIONES } from '@/lib/textos'
import {
  CHANCE_FLOOR,
  CHANCE_VERDICT_LABEL,
  QUESTION_TYPE_LABEL,
  RELIABLE_QUESTION_TYPES,
  STRATEGY_LABEL,
  accuracy,
  chanceVerdict,
  type ChanceVerdict,
  type Dispersion,
  type ProgramLink,
  type ReliableQuestionType,
  type TeachingStrategy,
  type TypeTally,
} from '@/lib/diagnostic-report'

export interface CourseUnitReport {
  unit: string
  byType: Record<ReliableQuestionType, TypeTally>
  excludedShortAnswers: number
  programLink: ProgramLink
  students: number
  dispersion: Dispersion | null
  strategy: TeachingStrategy
}

export interface CourseDiagnostic {
  date: string
  /** O6: la materia del programa contra el que se leyó; null = el mapa del 10/08. */
  programa?: string | null
  students: number
  attempts: number
  units: CourseUnitReport[]
  unattributedAttempts: number
  shortAnswerTotal: number
  shortAnswerMarkedWrong: number
}

const T = DIAGNOSTICO.informeDelCurso

const VERDICT_CLASS: Record<ChanceVerdict, string> = {
  sobre_azar: 'text-logrado dark:text-logrado',
  azar: 'text-flojo dark:text-flojo',
  bajo_azar: 'text-flojo dark:text-flojo',
  sin_piso: 'text-texto',
  sin_datos: 'text-texto-suave',
}

const STRATEGY_CLASS: Record<TeachingStrategy, string> = {
  frontal: 'bg-flojo/10 text-texto border-flojo/30',
  pares: 'bg-flojo/10 text-texto border-flojo/30',
  repaso_puntual: 'bg-logrado/10 text-texto border-logrado/30',
  sin_datos: 'bg-superficie-base text-texto-suave border-borde',
}

function pct(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}

/**
 * El diagnóstico a nivel curso. Sin red y sin nombres: recibe el reporte ya
 * armado, para poder mirarlo con datos reales sin una sesión de docente.
 */
export function DiagnosticCourseReport({ report }: { report: CourseDiagnostic }) {
  const inProgram = report.units.filter((unit) => unit.programLink.programUnit !== null)
  const outOfProgram = report.units.filter((unit) => unit.programLink.programUnit === null)

  return (
    <div className="space-y-6">
      {/* Lo que NO se puede leer va antes que lo que sí. Un reporte que empieza
          por los números invita a usarlos sin saber qué les falta. */}
      <Card className="p-4 border-2 border-flojo/30 bg-flojo/5 rounded-lg">
        <div className="flex gap-3">
          <AlertTriangle className="w-5 h-5 text-flojo dark:text-flojo shrink-0 mt-0.5" />
          <div className="space-y-2 nota leading-relaxed">
            <p className="font-bold cuerpo-s text-texto">{T.noDice}</p>
            <p className="text-texto">
              <strong className="text-texto">{T.escritasAfuera(report.shortAnswerTotal)}</strong>{' '}
              {T.escritasMalGuardadas(report.shortAnswerMarkedWrong)}
            </p>
            <p className="text-texto">
              <strong className="text-texto">{T.noComparables}</strong>{' '}
              {T.pisos(pct(CHANCE_FLOOR.multiple_choice), pct(CHANCE_FLOOR.true_false))}
            </p>
            {/* O6: este renglón es del programa de Sistemas; leído contra otra materia no aplica. */}
            {!report.programa && (
              <p className="text-texto">
                <strong className="text-texto">{T.faltanUnidades}</strong>{' '}
                {T.faltanUnidadesDetalle}
              </p>
            )}
            {report.unattributedAttempts > 0 && (
              <p className="text-texto">{T.sinAsignar(report.unattributedAttempts, report.attempts)}</p>
            )}
          </div>
        </div>
      </Card>

      <UnitSection title={T.enElTemario} units={inProgram} highlight />
      <UnitSection title={T.fueraDelTemario} units={outOfProgram} />
    </div>
  )
}

function UnitSection({
  title,
  units,
  highlight = false,
}: {
  title: string
  units: CourseUnitReport[]
  highlight?: boolean
}) {
  if (units.length === 0) return null

  return (
    <div className="space-y-3">
      <h2
        className={cn(
          'nota font-bold uppercase tracking-wide',
          highlight ? 'text-accion' : 'text-texto-suave',
        )}
      >
        {title}
      </h2>

      {units.map((unit) => (
        <Card
          key={unit.unit}
          className={cn(
            'p-4 border-2 rounded-lg space-y-3',
            highlight ? 'border-accion' : 'border-borde',
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-texto">{unit.unit}</h3>
              <p className="nota text-texto-suave mt-0.5 leading-relaxed">
                {unit.programLink.programUnit
                  ? T.prerrequisito(unit.programLink.programUnit, unit.programLink.rationale)
                  : unit.programLink.rationale}
              </p>
            </div>
            <span className="nota text-texto-suave shrink-0 inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" /> {unit.students}
            </span>
          </div>

          {/* Por tipo, con el piso al lado. Un 28% junto a "azar 25%" se lee
              solo; un 28% suelto se lee como "flojo pero algo saben". */}
          {/* El piso va dentro de la celda del tipo y no en su propia columna:
              la columna "Lectura" es la que carga el sentido, y en un teléfono
              era justo la que se cortaba. */}
          <TablaConScroll etiqueta={REGIONES.aciertosPorTipo(unit.unit)}>
          <table className="w-full cuerpo-s border-collapse">
            <caption className="sr-only">{REGIONES.aciertosPorTipo(unit.unit)}</caption>
            <thead>
              <tr className="nota uppercase tracking-wide text-texto-suave">
                <th scope="col" className="text-left font-semibold pb-1">{T.columnas.tipo}</th>
                <th scope="col" className="text-right font-semibold pb-1 pr-2">{T.columnas.respuestas}</th>
                <th scope="col" className="text-right font-semibold pb-1 pr-2">{T.columnas.acierto}</th>
                <th scope="col" className="text-right font-semibold pb-1">{T.columnas.lectura}</th>
              </tr>
            </thead>
            <tbody>
              {RELIABLE_QUESTION_TYPES.map((type) => {
                const tally = unit.byType[type]
                const verdict = chanceVerdict(type, tally)
                return (
                  <tr key={type} className="border-t border-borde/60 align-baseline">
                    <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                      <span className="text-texto-suave">{QUESTION_TYPE_LABEL[type]}</span>{' '}
                      <span className="nota text-texto-suave tabular-nums whitespace-nowrap">
                        {CHANCE_FLOOR[type] > 0 ? T.piso(pct(CHANCE_FLOOR[type])) : T.sinPiso}
                      </span>
                    </th>
                    <td className="py-1.5 text-right tabular-nums text-texto-suave pr-2">
                      {tally.total}
                    </td>
                    <td className="py-1.5 text-right tabular-nums font-bold text-texto pr-2">
                      {pct(accuracy(tally))}
                    </td>
                    <td
                      className={cn(
                        'py-1.5 text-right nota font-semibold leading-tight',
                        VERDICT_CLASS[verdict],
                      )}
                    >
                      {CHANCE_VERDICT_LABEL[verdict]}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </TablaConScroll>

          {unit.dispersion && (
            <div className="rounded-lg bg-superficie-base/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="etiqueta uppercase text-texto-suave">{T.reparto}</p>
                <span
                  className={cn(
                    'nota font-bold px-2 py-0.5 rounded-full border',
                    STRATEGY_CLASS[unit.strategy],
                  )}
                >
                  {STRATEGY_LABEL[unit.strategy]}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                <Stat label={T.alumnos} value={String(unit.dispersion.students)} />
                <Stat label={T.promedio} value={pct(unit.dispersion.mean)} />
                <Stat label={T.desvio} value={pct(unit.dispersion.stdDev)} />
                <Stat label={T.mediana} value={pct(unit.dispersion.median)} />
                <Stat label="≥ 60%" value={String(unit.dispersion.atOrAbove60)} />
                <Stat label="< 35%" value={String(unit.dispersion.below35)} />
              </div>

              <p className="nota text-texto-suave leading-relaxed">
                {T.rango(pct(unit.dispersion.min), pct(unit.dispersion.max))}
              </p>
            </div>
          )}

          {unit.excludedShortAnswers > 0 && (
            <p className="nota text-texto-suave">{T.escritasExcluidas(unit.excludedShortAnswers)}</p>
          )}
        </Card>
      ))}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="cuerpo font-black text-texto tabular-nums leading-none">{value}</div>
      <div className="nota text-texto-suave font-semibold uppercase tracking-wide mt-0.5">
        {label}
      </div>
    </div>
  )
}
