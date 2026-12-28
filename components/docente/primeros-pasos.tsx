'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Check } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { ProbarConEjemplo } from '@/components/docente/materia-de-ejemplo'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { almacenDelNavegador } from '@/lib/almacen-local'
import {
  EVENTO_PRIMEROS_PASOS,
  guardarMarcas,
  leerMarcas,
  PASOS,
  pasoDelRecorrido,
  queMostrar,
  type MarcasDeLaLista,
  type Paso,
  textosDelPaso,
} from '@/lib/onboarding-docente'
import type { OnboardingDocente } from '@/lib/onboarding-docente-server'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { declararPasosHechos, iniciarRecorrido } from '@/lib/recorrido'
import { PRIMEROS_PASOS as T } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { sigueVigente, useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'

interface Props {
  /** Cambia cuando el docente creó o borró algo: se relee. */
  refrescarCon: unknown
  /** Avisa qué muestra la lista ahora (el inicio no repite lo que ella ya pide). */
  alMostrar?: (mostrar: 'lista' | 'listo' | null) => void
  /** AN3: cuántos pasos lleva hechos, para el botón plegado del inicio. */
  alContar?: (conteo: { hechos: number; total: number; mandada: boolean }) => void
  /** AT6b · Con modalidad particular, «Mandáselo a tu alumno». */
  modalidad?: 'particular' | 'curso' | null
  /** C495 · Sin materia el principal de «Hoy» está arriba: acá «Mostrame dónde» va como secundario. */
  sinMateria?: boolean
}

/**
 * AM7 · «Tus primeros pasos»: cinco pasos que se tildan solos según los datos
 * reales (lib/onboarding-docente.ts), cada uno con «Mostrame dónde», que lleva
 * a la pantalla y ilumina el botón exacto (components/sistema/recorrido.tsx).
 *
 * Reemplaza a los hitos de siempre y al arranque de la tanda AB: una sola lista.
 * Se puede cerrar y retomar desde el menú de la cuenta. Al completar los cinco
 * se felicita una vez y desaparece.
 */
export function PrimerosPasos({ refrescarCon, alMostrar, alContar, modalidad = null, sinMateria = false }: Props) {
  const router = useRouter()
  const [estado, setEstado] = useState<OnboardingDocente | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Lectura perezosa y no un efecto: no se dibuja nada hasta que llega el fetch,
  // así que ni el servidor ni la hidratación ven este valor.
  const [marcas, setMarcas] = useState<MarcasDeLaLista>(() => leerMarcas(almacenDelNavegador()))
  const [felicitando, setFelicitando] = useState(false)
  const [recienCerrada, setRecienCerrada] = useState(false)

  const leer = useCallback(async (v?: Vigencia) => {
    const res = await pedirJson<{ onboarding: OnboardingDocente }>('/api/teacher/onboarding')
    if (!sigueVigente(v)) return
    if ('error' in res) {
      setError(errorParaMostrar(res))
      return
    }
    setError(null)
    setEstado(res.data.onboarding)
  }, [])

  useCargaInicial(leer, { repetirCon: refrescarCon })

  // El último paso se completa en OTRO dispositivo (el del alumno): al volver a esta pestaña se relee.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') void leer()
    }
    const alMandar = () => void leer()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener(EVENTO_TAREA_MANDADA, alMandar)
    return () => {
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener(EVENTO_TAREA_MANDADA, alMandar)
    }
  }, [leer])

  // El menú de la cuenta la reabre («Tus primeros pasos»).
  useEffect(() => {
    const alRetomar = () => {
      setMarcas(leerMarcas(almacenDelNavegador()))
      setRecienCerrada(false)
    }
    window.addEventListener(EVENTO_PRIMEROS_PASOS, alRetomar)
    return () => window.removeEventListener(EVENTO_PRIMEROS_PASOS, alRetomar)
  }, [])

  const queToca = estado ? queMostrar(estado, marcas) : null
  const completo = estado?.completo ?? false

  // Sólo se felicita a quien vio la lista con pasos por hacer: se anota acá, y la felicitación, una sola vez.
  useEffect(() => {
    if (!estado || completo || marcas.vistaIncompleta) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- espejo en estado de lo que se escribe en localStorage (un sistema externo) al ver la lista con pasos por hacer; es una marca que se anota una vez
    setMarcas(guardarMarcas(almacenDelNavegador(), { vistaIncompleta: true }))
  }, [estado, completo, marcas.vistaIncompleta])

  useEffect(() => {
    if (queToca !== 'felicitacion') return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la felicitación se recuerda aunque `queToca` cambie enseguida (al anotar `felicitado` deja de ser «felicitacion»): no se puede derivar del render, es un disparo único
    setFelicitando(true)
    setMarcas(guardarMarcas(almacenDelNavegador(), { felicitado: true }))
  }, [queToca])

  const mostrar = felicitando ? 'felicitacion' : queToca
  const queEstaViendo = error && !estado ? null : !estado ? undefined : mostrar === 'lista' ? 'lista' : mostrar === 'felicitacion' ? 'listo' : null
  useEffect(() => {
    if (queEstaViendo !== undefined) alMostrar?.(queEstaViendo)
  }, [queEstaViendo, alMostrar])

  // AT5: «Mostrame dónde» no vuelve a aparecer si el paso ya está hecho: se avisa al recorrido, que se cierra si lo señalaba.
  const hechos = estado?.hechos
  useEffect(() => {
    if (hechos) declararPasosHechos(PASOS.filter((p) => hechos[p]))
  }, [hechos])

  const hechosAhora = estado?.cantidadHechos
  const mandadaAhora = estado?.hechos.asignar || estado?.esperandoAlumnos
  useEffect(() => {
    if (hechosAhora !== undefined) alContar?.({ hechos: hechosAhora, total: PASOS.length, mandada: mandadaAhora === true })
  }, [hechosAhora, mandadaAhora, alContar])

  if (error && !estado) return <CargaFallida que={T.queCargamos} detalle={error} onReintentar={leer} />
  if (!estado) return null

  if (mostrar === 'felicitacion') {
    return (
      <Aparecer>
        <section
          aria-label={T.etiqueta}
          className="flex flex-col gap-3 rounded-lg border border-accion-tenue-borde bg-accion-tenue p-4 sm:flex-row sm:items-center"
          data-arranque="listo"
        >
          <div className="flex-1">
            <h2 className="cuerpo text-texto">{T.felicitacion.titulo}</h2>
            <p className="cuerpo-s text-texto-suave">{T.felicitacion.detalle}</p>
          </div>
          <Boton variante="secundario" className="shrink-0" onClick={() => setFelicitando(false)}>
            {T.felicitacion.boton}
          </Boton>
        </section>
      </Aparecer>
    )
  }

  if (!recienCerrada && mostrar !== 'lista') return null

  function mostrarDonde(paso: Paso) {
    const recorrido = pasoDelRecorrido(paso, true, modalidad)
    // `completaCon`: cuando el paso se completa, este globo se cierra y no vuelve (AT5).
    iniciarRecorrido([{ ...recorrido, completaCon: paso }])
    router.push(recorrido.ruta)
  }

  function cerrarLista() {
    setMarcas(guardarMarcas(almacenDelNavegador(), { cerrado: true }))
    setRecienCerrada(true)
  }

  // LS118c · La región viva del «cerrada» está montada desde que se ve la lista y el cartel entra adentro al cerrarla: una región que nace con su texto no se anuncia.
  // `empty:sr-only` la saca del flujo mientras no tiene texto: en un `space-y` un hijo vacío sumaría su margen y correría lo de abajo.
  return (
    <>
      <div role="status" className="empty:sr-only" data-aviso-cerrada>
        {recienCerrada && (
          <p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-4 text-texto">{T.cerrada}</p>
        )}
      </div>
      {!recienCerrada && (
        <section
          aria-labelledby="primeros-pasos-titulo"
          className="rounded-lg border border-borde bg-superficie-tarjeta p-4 sm:p-6"
          data-arranque="lista"
        >
          {/* BM2h: el botón plegado del Hoy ya dice «Tus primeros pasos · N de 5»; acá va sólo el título, sin repetirlo (LS103: tampoco el «N de 5»; la barra lo dice con `aria-valuetext`). */}
          <h2 id="primeros-pasos-titulo" className="titulo-m mb-3 text-texto">
            {T.titulo}
          </h2>
          <BarraDeProgreso hechos={estado.cantidadHechos} total={PASOS.length} />

          <ol role="list" className="mt-4 space-y-3">
            {PASOS.map((paso, i) => {
              const hecho = estado.hechos[paso]
              const actual = paso === estado.siguiente
              // EQD7.2 · La tarea ya salió: no falta mandarla, falta que entre alguien.
              const esperando = paso === 'asignar' && !hecho && estado.esperandoAlumnos === true
              const textos = esperando ? T.esperandoAlumnos : textosDelPaso(paso, modalidad)
              return (
                <li
                  key={paso}
                  aria-current={actual ? 'step' : undefined}
                  data-paso={paso}
                  data-hecho={hecho ? 'si' : 'no'}
                  className={cn('rounded-lg border p-3', actual ? 'border-accion bg-superficie-base' : 'border-borde')}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'etiqueta flex size-7 shrink-0 items-center justify-center rounded-full',
                        hecho
                          ? 'bg-logrado text-texto-sobre-accion'
                          : actual
                            ? 'bg-accion text-texto-sobre-accion'
                            : 'border border-accion-tenue-borde bg-superficie-suave text-texto',
                      )}
                    >
                      {hecho ? <Check className="size-4" strokeWidth={TRAZO_ICONO} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn('cuerpo font-semibold', hecho ? 'text-texto-suave' : 'text-texto')}>
                        {textos.titulo}
                        {/* El estado no puede depender sólo del color ni del ícono. */}
                        <span className="sr-only">: {hecho ? T.hecho : T.pendiente}</span>
                      </p>
                      {actual && <p className="cuerpo-s mt-1 text-texto-suave">{textos.detalle}</p>}
                      {esperando && (
                        <Boton
                          variante={actual ? 'principal' : 'secundario'}
                          className="mt-2"
                          onClick={() => router.push(modalidad === 'particular' ? '/teacher?seccion=alumnos' : '/teacher?seccion=alumnos&vista=grupos')}
                        >
                          {T.esperandoAlumnos.boton}
                        </Boton>
                      )}
                      {!hecho && !esperando && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <Boton
                            variante={actual && !sinMateria ? 'principal' : 'secundario'}
                            aria-label={`${T.mostrarDonde}: ${textosDelPaso(paso, modalidad).titulo}`}
                            onClick={() => mostrarDonde(paso)}
                          >
                            {T.mostrarDonde}
                          </Boton>
                          {/* AG9 · El atajo del paso 1: ver cómo queda antes de cargar nada. */}
                          {paso === 'temario' && actual && <ProbarConEjemplo />}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={cerrarLista}
              className="cuerpo-s inline-flex min-h-11 items-center rounded-sm font-semibold text-accion hover:text-accion-hover"
            >
              {T.cerrarLista}
            </button>
          </div>
        </section>
      )}
    </>
  )
}

function BarraDeProgreso({ hechos, total }: { hechos: number; total: number }) {
  const sinMovimiento = useReducedMotion()
  return (
    <div
      role="progressbar"
      aria-label={T.etiqueta}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={hechos}
      aria-valuetext={T.progresoAria(hechos, total)}
      className="h-1.5 overflow-hidden rounded-full bg-borde"
    >
      <motion.div
        className="h-full rounded-full bg-accion"
        initial={false}
        animate={{ width: `${(hechos / total) * 100}%` }}
        transition={sinMovimiento ? { duration: 0 } : { duration: 0.5, ease: 'easeOut' }}
      />
    </div>
  )
}
