'use client'

import { useId } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { rutaDeVuelta } from '@/components/autodidacta/guardar-progreso'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import { formatearPesos } from '@/lib/numeros'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { guardarRolElegido } from '@/lib/rol-elegido'
import type { OfertaDelPase } from '@/lib/pases-del-instituto'
import { INGRESO, PAGAR, PASES_DEL_INSTITUTO, PORTAL } from '@/lib/textos'

/**
 * COM4d · Los pases del instituto en la pantalla de la materia: el nombre, el precio (la lista tachada si hay beneficio), hasta cuándo
 * vale y el botón al resumen del pago con el alcance. Reemplazan a la caja del pase de siempre. Los montos y las fechas vienen del
 * servidor (`ofertasDelInstituto`): acá no se calcula ningún precio.
 *
 * El invitado (del portal) ve lo mismo, pero no hay enlace de pago: tiene que entrar con Google, y lo que practicó viene con él.
 */
export function PasesDelInstituto({ materiaId, ofertas, invitado = false, volverA }: { materiaId: number; ofertas: readonly OfertaDelPase[]; invitado?: boolean; volverA?: string }) {
  const idDelTitulo = useId()
  const google = useEntrarConGoogle(rutaDeVuelta(volverA), () => guardarRolElegido('alumno'))
  if (ofertas.length === 0) return null
  const C = PASES_DEL_INSTITUTO.caja
  return (
    <section aria-labelledby={idDelTitulo} className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4" data-pases-del-instituto="">
      <h2 id={idDelTitulo} className="titulo-m text-texto">
        {C.titulo}
      </h2>
      <ul role="list" className="space-y-3">
        {ofertas.map((o) => {
          const nombre = PASES_DEL_INSTITUTO.nombres[o.alcance]
          const conBeneficio = o.descuentoInstituto !== null && o.monto < o.montoLista
          return (
            <li key={o.alcance} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-3" data-pase-oferta={o.alcance}>
              <h3 className="cuerpo font-semibold text-texto">{nombre}</h3>
              <p className="cuerpo-s text-texto-suave">{PASES_DEL_INSTITUTO.descripciones[o.alcance]}</p>
              <p className="flex flex-wrap items-baseline gap-x-2">
                {conBeneficio && (
                  <>
                    <span className="sr-only">{C.precioDeLista}</span>
                    <s className="cuerpo-s text-texto-suave">{formatearPesos(o.montoLista)}</s>
                    <span className="sr-only">{C.precioConBeneficio}</span>
                  </>
                )}
                <span className="titulo-m text-texto" data-monto={o.monto}>
                  {formatearPesos(o.monto)}
                </span>
              </p>
              {conBeneficio && <p className="nota font-semibold text-logrado">{PAGAR.beneficioDelInstituto(o.descuentoInstituto as number)}</p>}
              <p className="cuerpo-s text-texto">{C.vale(fechaCompletaDeDiaAR(o.hasta))}</p>
              {!invitado && (
                <Boton asChild variante="secundario" className="w-full sm:w-auto">
                  <Link href={`/precios/pagar?plan=pase_alumno&forma=pase&materia=${materiaId}&alcance=${o.alcance}`} aria-label={C.sacarAria(nombre)}>
                    {C.sacar}
                  </Link>
                </Boton>
              )}
            </li>
          )
        })}
      </ul>
      {invitado ? (
        <div className="space-y-2">
          <p className="cuerpo-s text-texto">{C.invitado}</p>
          <Boton disabled={google.abriendo} onClick={google.entrar}>
            {google.abriendo ? INGRESO.abriendoGoogle : C.entrar}
          </Boton>
          {google.sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
        </div>
      ) : (
        <p className="nota text-texto" data-pase-efectivo="">
          {C.efectivo}
        </p>
      )}
    </section>
  )
}
