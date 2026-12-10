import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ProgresoPorTema } from '@/components/alumno/progreso/progreso-por-tema'
import { Boton } from '@/components/sistema/boton'
import { getViewer } from '@/lib/auth-session'
import { callbackDeHistory } from '@/lib/callback-history'
import { calcularContextoAlumno } from '@/lib/contexto-alumno-server'
import { captureRouteFailure } from '@/lib/observability'
import { PROGRESO_POR_TEMA as T } from '@/lib/textos'
import HistorialCliente from './historial-cliente'

export const dynamic = 'force-dynamic'

/**
 * BE2 · La única pantalla «Mi progreso» (había otra, la del invitado, que ahora
 * redirige acá con una redirección permanente en next.config.mjs). Quien tiene cuenta ve el historial completo; el invitado,
 * que no tiene sesión de cuenta, ve sólo «Por tema» con los datos de su propia
 * cookie. Sin identidad, al ingreso (la ruta es pública para el middleware
 * justamente para que el invitado llegue).
 */
export default async function MiProgresoPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const viewer = await getViewer()
  if (!viewer) redirect(`/sign-in?callbackUrl=${encodeURIComponent(callbackDeHistory((await searchParams) ?? {}))}`)
  if (!viewer.isGuest) {
    // BK7: quien solo tiene materias para el examen ve el estado vacío que habla de prácticas, no de notas.
    let soloMaterias = false
    try {
      soloMaterias = (await calcularContextoAlumno(viewer.id)) === 'materias'
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/history', operation: 'contexto' })
    }
    return <HistorialCliente soloMaterias={soloMaterias} />
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo-l text-texto">{T.pantalla.titulo}</h1>
        <Boton asChild variante="secundario">
          <Link href="/aulas">{T.pantalla.volver}</Link>
        </Boton>
      </div>
      <ProgresoPorTema invitado />
    </div>
  )
}
