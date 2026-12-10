import { notFound } from 'next/navigation'
import { idPositivoDeRuta } from '@/lib/id-valido'
import { CargarImpreso } from '@/components/docente/diagnostico-impreso'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.cargarDiagnostico }

/** J7: cargar a mano los resultados del impreso. */
export default async function Pagina({
  params,
  searchParams,
}: {
  params: Promise<{ quizId: string }>
  searchParams: Promise<{ alumno?: string; invitacion?: string }>
}) {
  const { quizId: crudo } = await params
  const quizId = idPositivoDeRuta(crudo)
  if (quizId === null) notFound()
  const { alumno, invitacion } = await searchParams
  const consulta = alumno ? `alumno=${encodeURIComponent(alumno)}` : `invitacion=${Number(invitacion)}`
  return <CargarImpreso quizId={quizId} consulta={consulta} />
}
