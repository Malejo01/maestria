import { CalendarioDeExamenes } from '@/components/docente/calendario-de-examenes'

/** AP4 — El calendario de exámenes del docente (cuelga de Alumnos/Cursos en la barra). */
export default function CalendarioPage() {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 py-6">
      <CalendarioDeExamenes />
    </div>
  )
}
