'use client'

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui/card'
import { pedirJson } from '@/lib/pedir-json'
import { cn } from '@/lib/utils'
import { CALENDARIO_DE_EXAMENES, DIAGNOSTICO } from '@/lib/textos'
import { AlertTriangle, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react'
import {
  CHANCE_FLOOR,
  QUESTION_TYPE_LABEL,
  RELIABLE_QUESTION_TYPES,
  type ReliableQuestionType,
  type TypeTally,
} from '@/lib/diagnostic-report'

interface ProgramLink {
  programUnit: string | null
  rationale: string
}

interface UnitReport {
  unit: string
  byType: Record<ReliableQuestionType, TypeTally>
  excludedShortAnswers: number
  programLink: ProgramLink
}

export interface StudentDiagnostic {
  date: string
  attempts: number
  units: UnitReport[]
  unattributedAnswers: number
  shortAnswerTotal: number
}

const T = DIAGNOSTICO.informeDelAlumno

function formatDate(iso: string): string {
  // Se parte a mano en vez de `new Date(iso)`: un 'YYYY-MM-DD' se interpreta
  // como UTC y en Argentina (UTC-3) se mostraría el día anterior.
  const [year, month, day] = iso.split('-').map(Number)
  return T.fecha(day, CALENDARIO_DE_EXAMENES.mes.nombres[month - 1], year)
}

/**
 * Fila de un tipo de pregunta.
 *
 * Muestra el conteo crudo ("4 de 6") y no sólo un porcentaje, y al lado cuántas
 * habría acertado el azar. Con seis preguntas un "67%" suena a nota; "4 de 6, y
 * tirando la moneda salían 3" es lo que ese número realmente significa.
 *
 * Deliberadamente NO usa `chanceVerdict`: el test de significancia necesita un
 * n que un alumno individual no tiene. Ahí el piso se muestra como referencia
 * para que lo lea la persona, no como veredicto del sistema.
 */
function TypeRow({ type, tally }: { type: ReliableQuestionType; tally: TypeTally }) {
  if (tally.total === 0) return null

  const floor = CHANCE_FLOOR[type]
  const byChance = Math.round(floor * tally.total)

  return (
    <div className="flex items-baseline justify-between gap-3 cuerpo-s py-1">
      <span className="text-texto-suave">{QUESTION_TYPE_LABEL[type]}</span>
      <span className="flex items-baseline gap-2 shrink-0">
        <span className="font-bold text-texto tabular-nums">
          {T.aciertos(tally.correct, tally.total)}
        </span>
        <span className="nota text-texto-suave tabular-nums">
          {floor > 0 ? T.porAzar(byChance) : T.sinAzar}
        </span>
      </span>
    </div>
  )
}

/**
 * Resultado del alumno en el diagnóstico del 10/08.
 *
 * `defaultOpen` en false cuando el alumno ya rindió cosas más nuevas: el
 * diagnóstico importa mucho la semana que viene y nada en noviembre, y no tiene
 * por qué seguir siendo lo primero que ve para siempre.
 */
export function DiagnosticReportCard({ defaultOpen = true }: { defaultOpen?: boolean }) {
  const [report, setReport] = useState<StudentDiagnostic | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [open, setOpen] = useState(defaultOpen)

  useEffect(() => {
    let alive = true

    // "No rendiste el diagnóstico" (report null, el bloque no se dibuja) y
    // "falló la consulta" son estados distintos: el primero es silencio
    // legítimo, el segundo tiene que verse (§6a de deuda-tecnica.md).
    pedirJson<{ report?: StudentDiagnostic | null }>('/api/student/diagnostic-report')
      .then((res) => {
        if (!alive) return
        if ('error' in res) setLoadError(res.error)
        else setReport(res.data.report ?? null)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [])

  // Mientras carga no se reserva lugar ni se muestra un spinner: la mayoría de los alumnos no tiene
  // diagnóstico, y un recuadro que aparece y desaparece mueve toda la página. Aparece sólo si hay algo.
  if (loading) return null

  if (loadError) {
    return (
      <Card className="p-4 border-2 border-flojo/30 rounded-lg cuerpo-s text-texto-suave">
        {T.noSePudoCargar(loadError)}
      </Card>
    )
  }

  // El alumno no rindió ese día: no hay nada que contarle.
  if (!report) return null

  return <DiagnosticReportView report={report} open={open} onToggle={() => setOpen((v) => !v)} />
}

/**
 * La vista, sin acceso a red. Separada del contenedor para poder mirarla con
 * datos reales sin depender de una sesión iniciada — el reporte lo ven alumnos
 * concretos y no hay forma de autenticarse como uno de ellos para revisarlo.
 */
export function DiagnosticReportView({
  report,
  open,
  onToggle,
}: {
  report: StudentDiagnostic
  open: boolean
  onToggle: () => void
}) {
  const inProgram = report.units.filter((unit) => unit.programLink.programUnit !== null)
  const outOfProgram = report.units.filter((unit) => unit.programLink.programUnit === null)

  return (
    <Card className="border-2 border-accion bg-superficie-tarjeta rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full p-4 flex items-center gap-3 text-left hover:bg-superficie-base/40 transition-colors"
      >
        <div className="w-10 h-10 rounded-lg bg-accion-tenue flex items-center justify-center text-accion shrink-0">
          <ClipboardList className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-texto cuerpo-s">
            {T.titulo(formatDate(report.date))}
          </h3>
          <p className="nota text-texto-suave font-medium">{T.resumen(report.units.length, report.attempts)}</p>
        </div>
        {open ? (
          <ChevronUp className="w-5 h-5 text-texto-suave shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-texto-suave shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4">
          {/* No se esconde: quince alumnos respondieron bien y el sistema los
              reprobó. Merecen leerlo antes que cualquier número. */}
          {report.shortAnswerTotal > 0 && (
            <div className="flex gap-3 p-3 rounded-lg bg-flojo/10 border border-flojo/30">
              <AlertTriangle className="w-4 h-4 text-flojo dark:text-flojo shrink-0 mt-0.5" />
              <div className="nota leading-relaxed">
                <p className="font-bold text-texto">{T.problema}</p>
                <p className="text-texto mt-1">
                  {T.problemaAntes(report.shortAnswerTotal)}{' '}
                  <strong>{T.noContadas(report.shortAnswerTotal)}</strong>
                  {T.problemaDespues}
                </p>
              </div>
            </div>
          )}

          <UnitList
            title={T.enElTemario}
            subtitle={T.enElTemarioDetalle}
            units={inProgram}
            highlight
          />

          <UnitList
            title={T.fueraDelTemario}
            subtitle={T.fueraDelTemarioDetalle}
            units={outOfProgram}
          />

          {report.unattributedAnswers > 0 && (
            <p className="nota text-texto-suave leading-relaxed">
              {T.sinAsignar(report.unattributedAnswers)}
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

function UnitList({
  title,
  subtitle,
  units,
  highlight = false,
}: {
  title: string
  subtitle: string
  units: UnitReport[]
  highlight?: boolean
}) {
  if (units.length === 0) return null

  return (
    <div className="space-y-2">
      <div>
        <h4
          className={cn(
            'nota font-bold uppercase tracking-wide',
            highlight ? 'text-accion' : 'text-texto-suave',
          )}
        >
          {title}
        </h4>
        <p className="nota text-texto-suave">{subtitle}</p>
      </div>

      {units.map((unit) => (
        <div
          key={unit.unit}
          className={cn(
            'p-3 rounded-lg border',
            highlight ? 'border-accion bg-accion-tenue' : 'border-borde bg-superficie-base/30',
          )}
        >
          <p className="font-bold cuerpo-s text-texto">{unit.unit}</p>
          <p className="nota text-texto-suave mt-0.5 leading-relaxed">
            {unit.programLink.programUnit
              ? T.prepara(unit.programLink.programUnit)
              : unit.programLink.rationale}
          </p>

          <div className="mt-2 divide-y divide-border/60">
            {RELIABLE_QUESTION_TYPES.map((type) => (
              <TypeRow key={type} type={type} tally={unit.byType[type]} />
            ))}
          </div>

          {unit.excludedShortAnswers > 0 && (
            <p className="nota text-texto-suave mt-2">{T.escritasSinContar(unit.excludedShortAnswers)}</p>
          )}
        </div>
      ))}
    </div>
  )
}
