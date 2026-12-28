'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { esLinkDeInvitacionDeInstituto } from '@/lib/ruta-de-invitacion'
import { olvidarModalidadElegida } from '@/lib/modalidad'
import { olvidarRolElegido } from '@/lib/rol-elegido'
import { useAppStore } from '@/lib/store'
import dynamic from 'next/dynamic'
import { CARGANDO } from '@/lib/textos'

// AL3: la bienvenida sólo la ve quien no terminó el alta; no viaja con el resto.
const Bienvenida = dynamic(() => import('@/components/entrada/bienvenida').then((m) => m.Bienvenida), {
  ssr: false,
  loading: () => (
    <p role="status" className="cuerpo-s text-texto-suave">
      {CARGANDO.cuenta}
    </p>
  ),
})

/**
 * Tapa la app mientras una cuenta no terminó la bienvenida (rol, y para el
 * alumno qué cursa). Envuelve los grupos (app) y (focus); la raíz del sitio
 * hace lo mismo por su cuenta desde el servidor.
 */
export function OnboardingGate({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const [forceOnboarded, setForceOnboarded] = useState(false)
  const pathname = usePathname()
  const resetQuiz = useAppStore((state) => state.resetQuiz)

  useEffect(() => {
    resetQuiz()
  }, [resetQuiz])

  // EQC4.4: el rol y la modalidad de la entrada son para una cuenta sin rol. Quien ya lo tiene no pasa por la bienvenida, que es la que
  // los olvida: si quedaran guardados, la próxima cuenta nueva de este aparato los heredaría sin que se le pregunte.
  const yaTieneRol = status === 'authenticated' && Boolean(session?.user?.isOnboarded)
  useEffect(() => {
    if (!yaTieneRol) return
    olvidarRolElegido()
    olvidarModalidadElegida()
  }, [yaTieneRol])

  // AM8: mientras la sesión carga (ya no pasa en (app) ni (focus): la sesión inicial baja del
  // servidor) se dibuja el contenido igual; un caparazón en blanco es peor que un parpadeo.
  // EQD9.2: `update()` también pone `loading`, con la sesión todavía a mano. Ahí sigue la bienvenida: montar la app dispara
  // pedidos con la cookie vieja que, al responder después, la vuelven a poner, y al recargar preguntaba otra vez «¿Cómo entrás?».
  if (status === 'loading' && !session) return <>{children}</>

  // CW2: la docente nueva llega con el link de un instituto antes de elegir rol: esa pantalla pasa sin la bienvenida.
  if (esLinkDeInvitacionDeInstituto(pathname ?? '')) return <>{children}</>

  if (session && !session.user?.isOnboarded && !forceOnboarded) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-superficie-base px-4 py-6">
        <Bienvenida onComplete={() => setForceOnboarded(true)} />
      </main>
    )
  }

  return <>{children}</>
}
