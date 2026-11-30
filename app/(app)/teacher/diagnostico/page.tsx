import { redirect } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { DiagnosticoDelDiezDeAgosto } from './vista'

export const dynamic = 'force-dynamic'

/**
 * El diagnóstico del 10/08 leído a nivel curso. AD1: SÓLO ADMIN. Lee los
 * intentos de ese día de todos los docentes (no filtra por dueño), así que a
 * cualquier otro docente lo manda a /teacher. La vista es `vista.tsx`.
 */
export default async function DiagnosticoPage() {
  if (!(await getAdminViewer())) redirect('/teacher')
  return <DiagnosticoDelDiezDeAgosto />
}
