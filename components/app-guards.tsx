'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { OnboardingGate } from './onboarding-gate'
import { useAppStore } from '@/lib/store'
import { CARGANDO } from '@/lib/textos'
import { Toaster } from '@/components/ui/toaster'
import { FocoTrasQuitar } from '@/components/sistema/foco-tras-quitar'
// Import por efecto secundario: instala el registro del último foco desde el arranque. NO se borra como «no usado».
import '@/hooks/use-devolver-el-foco'
import { usePendientesDeGuardado } from '@/hooks/use-pendientes-de-guardado'
import { useSession } from 'next-auth/react'
import { hayPendientesEnElDispositivo } from '@/lib/guardado-pendiente'

// AL3: el motor del cuestionario y el botón de reportar no hacen falta para pintar
// la pantalla; se bajan aparte, después de hidratar.
const cargarOverlay = () => import('./quiz-overlay').then((m) => m.QuizOverlay)
const QuizOverlay = dynamic(cargarOverlay, {
  ssr: false,
  loading: () => (
    <p role="status" className="cuerpo-s fixed inset-0 z-40 flex items-center justify-center bg-background text-texto-suave">
      {CARGANDO.cuestionario}
    </p>
  ),
})
const FeedbackButton = dynamic(() => import('./feedback-button').then((m) => m.FeedbackButton), { ssr: false })

/**
 * AL3: monta el overlay recién cuando hay un cuestionario en curso, y una vez
 * montado lo deja (guarda el estado con el que evita contar dos veces las
 * estadísticas de un mismo resultado).
 */
function OverlayDelCuestionario() {
  const activeView = useAppStore((state) => state.activeView)
  const [montado, setMontado] = useState(false)
  const hayCuestionario = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  if (hayCuestionario && !montado) setMontado(true)

  // Con la pantalla ya quieta se baja el motor, para que el primer cuestionario no espere.
  useEffect(() => {
    const precargar = () => void cargarOverlay()
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(precargar)
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(precargar, 2000)
    return () => window.clearTimeout(id)
  }, [])

  return montado ? <QuizOverlay /> : null
}

/**
 * M1: cualquier pantalla reintenta, al cargar, los resultados que quedaron sin
 * llegar al servidor (un alumno que terminó sin conexión y cerró la pestaña).
 */
function ReintentoActivo() {
  usePendientesDeGuardado()
  return null
}

/**
 * EQB7.1 · El reintento le pide al servidor «quién soy» (`/api/student/viewer`): en el panel del docente, que no
 * rinde cuestionarios, es un pedido de más. Un docente sin nada pendiente en el dispositivo no lo hace; el alumno
 * (y cualquiera con pendientes) lo hace como siempre. Un pendiente que se crea después de montar (un docente que rinde una vista previa
 * sin conexión) se reintenta en la próxima carga.
 */
function ReintentoDePendientes() {
  const { data: session } = useSession()
  const [hayPendientes] = useState(() => {
    try {
      return typeof window === 'undefined' ? false : hayPendientesEnElDispositivo(window.localStorage)
    } catch {
      return true
    }
  })
  if (session?.user?.role === 'DOCENTE' && !hayPendientes) return null
  return <ReintentoActivo />
}

export function AppGuards({ children }: { children: React.ReactNode }) {
  return (
    <OnboardingGate>
      {children}
      <OverlayDelCuestionario />
      <ReintentoDePendientes />
      {/*
        Acá y no en el Navbar: este componente envuelve los dos grupos de rutas
        ((app) y (focus)), así que un solo montaje cubre docente, alumno e
        invitado, y sobre todo sigue estando durante el quiz — que es cuando
        aparece la mayoría de los problemas que vale la pena reportar. El
        Navbar, en cambio, no existe en (focus) y queda tapado por QuizOverlay.
      */}
      <FeedbackButton />
      <Toaster />
      {/* LS468: cuando se va el control que tenía el foco, el foco no cae en <body>. */}
      <FocoTrasQuitar />
    </OnboardingGate>
  )
}
