'use client'

import { CargandoConNombre } from '@/components/sistema/cargando'
import { CargaFallida } from '@/components/carga-fallida'


import { useCallback, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { useCargaInicial } from '@/lib/use-carga-inicial'
import { CARGANDO, contar, DIAGNOSTICO_DEL_CURSO } from '@/lib/textos'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { ArrowLeft } from 'lucide-react'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import {
  DiagnosticCourseReport,
  type CourseDiagnostic,
} from '@/components/diagnostic-course-report'

/**
 * El diagnóstico del 10/08 leído a nivel curso.
 *
 * Página propia y no una pestaña del seguimiento de un aula: el diagnóstico no
 * se tomó dentro de ninguna (los 84 intentos tienen `classroom_id` en NULL), y
 * colgarlo de un aula obligaría a inventar una pertenencia que no existió.
 */
export function DiagnosticoDelDiezDeAgosto() {
  const [report, setReport] = useState<CourseDiagnostic | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  // LS76b: «Reintentar» vuelve a pedir el mismo reporte.
  const [reintento, setReintento] = useState(0)
  // O6: contra qué programa se lee ('' = el mapa del 10/08, como siempre).
  const [programa, setPrograma] = useState('')
  const [programas, setProgramas] = useState<{ id: number; nombre: string }[]>([])

  // LS76: lecturas con `pedirJson` (comparten el pedido con otras partes de la pantalla) y con `useCargaInicial`:
  // una respuesta vieja, de otro programa, no pisa la de ahora.
  const leerProgramas = useCallback(async ({ vigente }: { vigente: () => boolean }) => {
    const res = await pedirJson<{ programs?: Parameters<typeof opcionesDeMaterias>[0] }>('/api/teacher/programs')
    if (!vigente()) return
    setProgramas('error' in res ? [] : opcionesDeMaterias(Array.isArray(res.data?.programs) ? res.data.programs : []))
  }, [])
  useCargaInicial(leerProgramas)

  const leerReporte = useCallback(async ({ vigente }: { vigente: () => boolean }) => {
    const res = await pedirJson<{ report: CourseDiagnostic }>(`/api/teacher/diagnostic-report${programa ? `?programa=${programa}` : ''}`)
    if (!vigente()) return
    if ('error' in res) {
      // Un error no convive con el reporte de antes: se ve uno u otro.
      setReport(null)
      setError(res.error || DIAGNOSTICO_DEL_CURSO.noSePudoCargar)
    } else setReport(res.data.report)
    setLoading(false)
  }, [programa])
  useCargaInicial(leerReporte, { repetirCon: reintento })

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/teacher"
          className="nota font-bold text-accion inline-flex items-center gap-1 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Volver al panel
        </Link>
        <h1 className="text-2xl font-black text-texto mt-2">
          Diagnóstico del 10 de agosto de 2026
        </h1>
        {report && (
          <p className="cuerpo-s text-texto-suave mt-1">
            {contar(report.students, 'alumno', 'alumnos')} · {contar(report.attempts, 'cuestionario', 'cuestionarios')}. Sin nombres: esto es para
            planificar el curso.
          </p>
        )}
      </div>

      {loading && (
        <CargandoConNombre etiqueta={CARGANDO.diagnosticos} className="py-24" />
      )}

      {programas.length > 0 && (
        <label className="flex max-w-md flex-col gap-1">
          <span className="nota font-semibold text-texto-suave">{DIAGNOSTICO_DEL_CURSO.leerContra}</span>
          <select
            value={programa}
            onChange={(e) => {
              setLoading(true)
              setError(null)
              setReport(null)
              setPrograma(e.target.value)
            }}
            className="cuerpo-s min-h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto"
          >
            <option value="">{DIAGNOSTICO_DEL_CURSO.mapaOriginal}</option>
            {programas.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
      )}

      {!loading && error && (
        <CargaFallida
          que={DIAGNOSTICO_DEL_CURSO.queReporte}
          detalle={error}
          onReintentar={() => {
            setLoading(true)
            setError(null)
            setReintento((n) => n + 1)
          }}
        />
      )}

      {!loading && !error && !report && (
        <Card className="p-8 text-center border-2 rounded-lg">
          <p className="cuerpo-s text-texto-suave">{DIAGNOSTICO_DEL_CURSO.sinDatos}</p>
        </Card>
      )}

      {!loading && report && <DiagnosticCourseReport report={report} />}
    </div>
  )
}
