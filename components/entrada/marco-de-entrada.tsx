import { BotonModo } from '@/components/sistema/boton-modo'
import { IngresarArriba } from '@/components/entrada/ingresar-arriba'
import { EnlacesLegales } from '@/components/legal-notice'
import { FocoAlNavegar } from '@/components/caparazon/foco-al-navegar'
import { SaltarAlContenido } from '@/components/sistema/saltar-al-contenido'

/**
 * Marco de las pantallas de entrada: la raíz, el ingreso y el link de grupo.
 *
 * Sin barra de navegación y sin nada que distraiga: cada una de estas pantallas
 * pide una sola decisión. Lo único fijo es el botón de modo arriba y los links
 * legales al pie.
 *
 * LS43: es sólo el marco, sin proveedor de sesión. Lo pone quien lo usa: `app/(entrada)/layout.tsx` (sin sesión
 * inicial) o `app/(aula)/layout.tsx` (con la del servidor).
 */
export function MarcoDeEntrada({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-superficie-base print:bg-white has-[[data-aviso-legal]]:[&>footer]:hidden">
      <SaltarAlContenido />
      <div className="flex items-center justify-end gap-1 px-4 pt-4 print:hidden">
        <IngresarArriba />
        <BotonModo />
      </div>
      <FocoAlNavegar />
      {/* LS406 · `id` y `tabIndex`: adonde va el foco si se pierde al cambiar de pantalla (no cambia nada visible). */}
      <main id="contenido" tabIndex={-1} className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-6 outline-none">{children}</main>
      <footer className="flex justify-center pb-4 pl-4 pr-20 print:hidden">
        <EnlacesLegales />
      </footer>
    </div>
  )
}
