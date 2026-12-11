import { redirect } from 'next/navigation'
import { PestanasDeTareas } from '@/components/docente/pestanas-de-tareas'
import { Correcciones } from '@/components/docente/correcciones'
import { CortasParaRevisar } from '@/components/docente/cortas-para-revisar'
import { getTeacherViewer } from '@/lib/auth-session'
import { ensayosParaCorregir } from '@/lib/correcciones-server'
import { cortasParaRevisar, type CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { ENSAYO, TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.correcciones }

export const dynamic = 'force-dynamic'

/** Ronda W · W5 — Las respuestas largas que esperan la corrección del docente. */
export default async function CorreccionesPage() {
  const teacher = await getTeacherViewer()
  if (!teacher) redirect('/teacher')
  const { disponible, ensayos } = await ensayosParaCorregir(teacher.id)
  // BO3: las cortas que corrigió la IA. Si la lectura falla, esa sección lo dice y las largas siguen andando.
  let cortas: CortaParaRevisar[] = []
  let cortasDisponibles = true
  try {
    cortas = await cortasParaRevisar(teacher.id)
  } catch {
    cortasDisponibles = false
  }
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 py-6">
      <PestanasDeTareas activa="corregir" />
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{ENSAYO.correcciones.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.detalle}</p>
      </header>
      {disponible ? <Correcciones inicial={ensayos} /> : <p className="cuerpo-s text-texto-suave">{ENSAYO.correcciones.noDisponible}</p>}
      <CortasParaRevisar inicial={cortas} disponible={cortasDisponibles} />
    </div>
  )
}
