'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Clock, Check, Lock } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { OpcionesDePago } from '@/components/docente/opciones-de-pago'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { DIAS_DE_AVISO } from '@/lib/planes'
import { PLAN } from '@/lib/textos'
import { fechaCompletaAR } from '@/lib/fecha-ar'

const T = PLAN.vencimiento

const fechaCorta = (iso: string) =>
  fechaCompletaAR(iso)

/** Qué mostrar arriba del panel según el plan: nada, el aviso de días o la pantalla de vencido. */
export function queMostrar(datos: PlanDelPanel | null): 'nada' | 'por-vencer' | 'vencido' {
  const plan = datos?.plan
  if (!plan || plan.estado === 'exento') return 'nada'
  if (plan.estado === 'vencido') return 'vencido'
  if (plan.diasRestantes !== null && plan.diasRestantes > 0 && plan.diasRestantes <= DIAS_DE_AVISO) return 'por-vencer'
  return 'nada'
}

/**
 * L52 (C625) · true en la visita en la que la cuenta vuelve de «vencido» a «gratis». La marca queda en este navegador hasta
 * que se avisa (o hasta que paga).
 */
function useVolvioAlGratis(estado: string | undefined, quien: string): boolean {
  const [volvio, setVolvio] = useState(false)
  useEffect(() => {
    // L53: sin saber de quién es (el perfil todavía no llegó) no se lee ni se guarda: la clave sería la de cualquiera.
    if (!estado || !quien) return
    const clave = `maestria:plan-vencido:${quien}`
    try {
      if (estado === 'vencido') return window.localStorage.setItem(clave, '1')
      if (window.localStorage.getItem(clave) === null) return
      window.localStorage.removeItem(clave)
      if (estado === 'gratis') void Promise.resolve().then(() => setVolvio(true))
    } catch {
      /* sin storage no hay aviso */
    }
  }, [estado, quien])
  return volvio
}

/**
 * G3, "al vencer": un banner persistente con los días que faltan cuando
 * quedan 7 o menos, y la pantalla de solo lectura cuando ya venció. Ninguna
 * de las dos tapa el panel: el docente sigue viendo todo lo suyo.
 */
export function EstadoDelPlan({ datos, resumido = false, quien = '' }: { datos: PlanDelPanel | null; /** L52 (C625): fuera de «Hoy», el vencido va en una línea. */ resumido?: boolean; /** L52 (C625): el id de la cuenta, para no avisarle a otra en la misma compu. */ quien?: string }) {
  const [planesAbiertos, setPlanesAbiertos] = useState(false)
  const volvio = useVolvioAlGratis(datos?.plan.estado, quien)
  const modo = queMostrar(datos)
  if (modo === 'nada' || !datos) {
    // La región va montada antes que su texto (llega un instante después): así se anuncia.
    return (
      <>
        <Anuncio texto={volvio && T.volviste} />
        {volvio && (
          <p aria-hidden="true" data-volviste className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">
            {T.volviste}
          </p>
        )}
      </>
    )
  }
  const { plan, renovar } = datos
  const esPrueba = plan.nivel === 0
  // H7: con el cupo gratis o menos, al terminar sigue gratis y no hace falta
  // vender nada; con más, necesita un plan.
  const entraEnGratis = plan.alumnos <= plan.cupoGratis

  if (modo === 'por-vencer') {
    const titulo = T.banner(plan.diasRestantes ?? 0, esPrueba)
    const despues = entraEnGratis ? T.despuesGratis(plan.cupoGratis) : T.despuesPlan(plan.alumnos, esPrueba)
    return (
      <section
        aria-label={titulo}
        className="flex flex-col gap-3 rounded-lg border border-flojo bg-flojo-fondo p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex gap-3">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-flojo" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          <div>
            <p className="cuerpo-s font-bold text-texto">{titulo}</p>
            <p className="nota text-texto">
              {despues}
              {!entraEnGratis && (
                <>
                  {' '}
                  <Link href="/precios" className="font-semibold text-texto underline underline-offset-2">
                    {T.mirarPrecios}
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
        {!entraEnGratis && (
          <>
            <Boton variante="secundario" onClick={() => setPlanesAbiertos(true)} className="shrink-0">
              {T.verPlanes}
            </Boton>
            <Dialog open={planesAbiertos} onOpenChange={setPlanesAbiertos}>
              <DialogContent className="rounded-lg border-borde sm:max-w-[560px]">
                <DialogTitle className="text-texto">{T.planesTitulo}</DialogTitle>
                <DialogDescription className="text-texto-suave">
                  {titulo} {despues}
                </DialogDescription>
                <OpcionesDePago opcion={renovar} />
              </DialogContent>
            </Dialog>
          </>
        )}
      </section>
    )
  }

  if (resumido) {
    return (
      <p className="flex flex-wrap items-center gap-x-3 rounded-lg border border-flojo bg-flojo-fondo px-4 cuerpo-s text-texto" data-plan-vencido="resumido">
        <span className="font-semibold">{T.lineaResumida}</span>
        <Link href="/precios" className="inline-flex min-h-11 items-center rounded-sm font-semibold text-texto underline underline-offset-2">
          {T.verPlanes}
        </Link>
      </p>
    )
  }

  return (
    <section
      aria-labelledby="plan-vencido-titulo"
      className="space-y-4 rounded-lg border border-flojo bg-superficie-tarjeta p-5"
    >
      <div className="space-y-1">
        <h2 id="plan-vencido-titulo" className="titulo-m text-texto">
          {esPrueba ? T.tituloPrueba : T.tituloPlan}
        </h2>
        {plan.venceEl && <p className="cuerpo-s text-texto-suave">{T.detalle(fechaCorta(plan.venceEl))}</p>}
        <p className="cuerpo-s text-texto">{T.detalleGratis(plan.alumnos, plan.cupoGratis)}</p>
        {/* L40-c (H4): lo de abajo no vale en sus cursos del instituto. */}
        {datos.sinPlan && <p className="cuerpo-s font-semibold text-texto">{T.cursosDelInstituto}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Lista titulo={T.podes} items={T.puede(plan.cupoGratis)} icono="si" />
        <Lista titulo={T.noPodes} items={T.noPuede} icono="no" />
      </div>
      <OpcionesDePago opcion={renovar} />
    </section>
  )
}

function Lista({ titulo, items, icono }: { titulo: string; items: readonly string[]; icono: 'si' | 'no' }) {
  const Icono = icono === 'si' ? Check : Lock
  return (
    <div>
      <p className="etiqueta mb-2 text-texto-suave">{titulo}</p>
      <ul role="list" className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2 cuerpo-s text-texto">
            <Icono
              className={`mt-0.5 h-4 w-4 shrink-0 ${icono === 'si' ? 'text-logrado' : 'text-texto-suave'}`}
              aria-hidden="true"
              strokeWidth={TRAZO_ICONO}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
