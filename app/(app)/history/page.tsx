import Link from 'next/link'
import { redirect } from 'next/navigation'
import { IntentoDelInvitado } from '@/components/alumno/progreso/intento-del-invitado'
import { ProgresoPorTema } from '@/components/alumno/progreso/progreso-por-tema'
import { Boton } from '@/components/sistema/boton'
import { getViewer } from '@/lib/auth-session'
import { callbackDeHistory } from '@/lib/callback-history'
import { calcularContextoAlumno } from '@/lib/contexto-alumno-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { intentoDelAlumno } from '@/lib/intento-del-alumno-server'
import { captureRouteFailure } from '@/lib/observability'
import { MI_PROGRESO, PROGRESO_POR_TEMA as T } from '@/lib/textos'
import HistorialCliente from './historial-cliente'

export const dynamic = 'force-dynamic'

/**
 * BE2 · La única pantalla «Mi progreso» (había otra, la del invitado, que ahora
 * redirige acá con una redirección permanente en next.config.mjs). Quien tiene cuenta ve el historial completo; el invitado,
 * que no tiene sesión de cuenta, ve «Por tema» con los datos de su propia
 * cookie y, con `?intento=`, ese intento si es suyo (EQB33.1). Sin identidad, al ingreso (la ruta es pública para el middleware
 * justamente para que el invitado llegue).
 */
export default async function MiProgresoPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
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
  const pedido = (await searchParams)?.intento
  let intento: Awaited<ReturnType<typeof intentoDelAlumno>> = null
  if (typeof pedido === 'string' && esIdDeLaBase(Number(pedido))) {
    try {
      intento = await intentoDelAlumno(viewer.id, Number(pedido))
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/history', operation: 'intento' })
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="titulo-l text-texto">{T.pantalla.titulo}</h1>
        <Boton asChild variante="secundario">
          <Link href="/aulas">{T.pantalla.volver}</Link>
        </Boton>
      </div>
      {/* La misma forma que llega por la API (fechas como texto) para los componentes de la cuenta. */}
      {intento && <IntentoDelInvitado {...JSON.parse(JSON.stringify(intento))} />}
      {pedido !== undefined && !intento && (
        <p role="alert" className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">
          {MI_PROGRESO.noSePudoAbrirElIntento}
        </p>
      )}
      <ProgresoPorTema invitado />
    </div>
  )
}
