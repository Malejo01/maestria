'use client'

import dynamic from 'next/dynamic'
import * as Sentry from '@sentry/nextjs'
import { useEffect, useRef, useState } from 'react'
import { OnboardingGate } from './onboarding-gate'
import { useAppStore } from '@/lib/store'
import { CAPA_QUE_NO_ABRIO, CARGANDO } from '@/lib/textos'
import { Boton } from '@/components/sistema/boton'
import { Toaster } from '@/components/ui/toaster'
import { FocoTrasQuitar } from '@/components/sistema/foco-tras-quitar'
// Import por efecto secundario: instala el registro del último foco desde el arranque. NO se borra como «no usado».
import { useDevolverElFoco } from '@/hooks/use-devolver-el-foco'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { useAtras, useEntradaDeAtras } from '@/hooks/use-atras-de-la-capa'
import { REPORTE_FUERA_DEL_FONDO } from '@/lib/reserva-del-reporte'
import { usePendientesDeGuardado } from '@/hooks/use-pendientes-de-guardado'
import { useSession } from 'next-auth/react'
import { hayPendientesEnElDispositivo } from '@/lib/guardado-pendiente'

// AL3: el motor del cuestionario y el botón de reportar no hacen falta para pintar
// la pantalla; se bajan aparte, después de hidratar.
type PropsDeLaCapa = { alReintentar: () => void; alSalir: () => void }

/** EQC1.6 · El código de la capa no llegó: se dice y se puede volver a pedir o salir. */
function CapaQueNoAbrio({ alReintentar, alSalir }: PropsDeLaCapa) {
  const activeView = useAppStore((state) => state.activeView)
  const setActiveView = useAppStore((state) => state.setActiveView)
  const abierta = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  // Tapa la pantalla entera: el fondo queda inerte (menos «Algo no anduvo») y el foco entra en ella.
  const capa = useRef<HTMLDivElement>(null)
  const reintentar = useRef<HTMLButtonElement>(null)
  useFondoInerte(capa, abierta, REPORTE_FUERA_DEL_FONDO)
  useEffect(() => {
    if (abierta && !document.activeElement?.closest(REPORTE_FUERA_DEL_FONDO)) reintentar.current?.focus({ preventScroll: true })
  }, [abierta])
  const salir = () => {
    setActiveView('dashboard')
    alSalir()
  }
  // EQC5.1: acá «atrás» es «Salir».
  useEntradaDeAtras(abierta)
  useAtras(salir, abierta)
  if (!abierta) return null
  return (
    <div ref={capa} role="alert" className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <p className="cuerpo text-texto">{CAPA_QUE_NO_ABRIO.mensaje}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Boton ref={reintentar} onClick={alReintentar}>
          {CAPA_QUE_NO_ABRIO.reintentar}
        </Boton>
        {/* Tras publicar una versión nueva el código viejo ya no está: solo recargando aparece. */}
        <Boton variante="secundario" onClick={() => window.location.reload()}>
          {CAPA_QUE_NO_ABRIO.recargar}
        </Boton>
        <Boton variante="secundario" onClick={salir}>
          {CAPA_QUE_NO_ABRIO.salir}
        </Boton>
      </div>
    </div>
  )
}

/**
 * EQC1.6 · Mientras baja el código de la capa. También tapa la pantalla: toma el foco y deja inerte el fondo (si no, al volver a
 * pedirlo el foco caía en el contenido de abajo y la capa lo recordaba como «quien abrió»).
 */
function Abriendo() {
  const activeView = useAppStore((state) => state.activeView)
  const abierta = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  const aviso = useRef<HTMLParagraphElement>(null)
  useFondoInerte(aviso, abierta, REPORTE_FUERA_DEL_FONDO)
  useEffect(() => {
    if (abierta && !document.activeElement?.closest(REPORTE_FUERA_DEL_FONDO)) aviso.current?.focus({ preventScroll: true })
  }, [abierta])
  // EQC5.1: es «cargando»: «atrás» no sale.
  useEntradaDeAtras(abierta)
  if (!abierta) return null
  return (
    <p ref={aviso} role="status" tabIndex={-1} className="cuerpo-s fixed inset-0 z-40 flex items-center justify-center bg-background text-texto-suave outline-none">
      {CARGANDO.cuestionario}
    </p>
  )
}

/** Cada llamada arma un componente nuevo: el `lazy` de adentro se queda con su primer resultado, también si falló. */
const crearOverlay = () =>
  dynamic<PropsDeLaCapa>(
    () =>
      import('./quiz-overlay')
        .then((m) => m.QuizOverlay as React.ComponentType<PropsDeLaCapa>)
        .catch((error) => {
          Sentry.captureException(error, { tags: { seccion: 'cuestionario', origen: 'app-guards' } })
          return CapaQueNoAbrio
        }),
    {
      ssr: false,
      loading: () => <Abriendo />,
    },
  )
const FeedbackButton = dynamic(() => import('./feedback-button').then((m) => m.FeedbackButton), { ssr: false })

/**
 * AL3: monta el overlay recién cuando hay un cuestionario en curso, y una vez
 * montado lo deja (guarda el estado con el que evita contar dos veces las
 * estadísticas de un mismo resultado).
 */
function OverlayDelCuestionario() {
  const activeView = useAppStore((state) => state.activeView)
  const [montado, setMontado] = useState(false)
  const [capa, setCapa] = useState(() => ({ Overlay: crearOverlay() }))
  const hayCuestionario = activeView === 'loading' || activeView === 'quiz' || activeView === 'results'
  if (hayCuestionario && !montado) setMontado(true)
  // Acá, que está siempre: si la capa llegó después de «Probar de nuevo», ella ya no sabe quién la había abierto.
  useDevolverElFoco(hayCuestionario)

  // Con la pantalla ya quieta se baja el motor, para que el primer cuestionario no espere.
  useEffect(() => {
    // Si falla acá no pasa nada: se vuelve a pedir al abrir el cuestionario.
    const precargar = () => void import('./quiz-overlay').catch(() => {})
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(precargar)
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(precargar, 2000)
    return () => window.clearTimeout(id)
  }, [])

  const otraCapa = () => setCapa({ Overlay: crearOverlay() })
  // «Salir» desmonta y deja otra sin usar: el próximo cuestionario vuelve a pedir el código.
  const salir = () => {
    setMontado(false)
    otraCapa()
  }
  return montado ? <capa.Overlay alReintentar={otraCapa} alSalir={salir} /> : null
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
