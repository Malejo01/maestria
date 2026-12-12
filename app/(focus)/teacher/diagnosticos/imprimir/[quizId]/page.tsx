import { notFound } from 'next/navigation'
import { consultaDeDestino, idPositivoDeRuta } from '@/lib/id-valido'
import { ImprimirDiagnostico } from '@/components/docente/diagnostico-impreso'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.imprimirDiagnostico }

/** J7: la versión para imprimir de un cuestionario del diagnóstico. Va en (focus): sin la barra de la app, que no tiene que salir en el papel. */
export default async function Pagina({
  params,
  searchParams,
}: {
  params: Promise<{ quizId: string }>
  searchParams: Promise<{ alumno?: string; invitacion?: string; grupo?: string }>
}) {
  const { quizId: crudo } = await params
  const quizId = idPositivoDeRuta(crudo)
  if (quizId === null) notFound()
  const destino = await searchParams
  // L4: `grupo=…` imprime la hoja para todo el grupo, sin nombre.
  // LS360: sin un alumno, grupo o invitación válidos, 404 (antes viajaba `invitacion=NaN`).
  const consulta = consultaDeDestino(destino, { conGrupo: true })
  if (consulta === null) notFound()
  return <ImprimirDiagnostico quizId={quizId} consulta={consulta} />
}
