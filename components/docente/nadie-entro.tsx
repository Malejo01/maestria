import { AccionesDelLink } from '@/components/docente/acciones-del-link'
import { ONBOARDING_DOCENTE as T } from '@/lib/textos'

/** L62 (ux71-2) · Ya mandó una tarea y no entró nadie: el link a mano, sin ir a Tareas. Se va solo cuando entra el primero. */
export function NadieEntro({ codigo, modalidad }: { codigo: string; modalidad: 'particular' | 'curso' | null }) {
  return (
    <section data-nadie-entro="" className="space-y-3 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4">
      <p className="cuerpo text-texto">{modalidad === 'curso' ? T.nadieEntro.curso : T.nadieEntro.particular}</p>
      <AccionesDelLink nombre="" codigo={codigo} soloCopiar={{ etiqueta: T.link.copiar }} />
    </section>
  )
}
