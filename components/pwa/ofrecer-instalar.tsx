'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Download } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { debeOfrecerInstalar } from '@/lib/pwa'
import { contarTerminado, esCelularActual, esIOS, estaInstalada, marcarOfrecido, pedirInstalacion, sePuedeInstalar, yaSeOfrecio } from '@/lib/instalar-cliente'
import { PWA } from '@/lib/textos'

const T = PWA.instalar

/**
 * Ronda X · X4 / AZ3 — «Agregala a tu pantalla de inicio», en los resultados:
 * una sola vez, al terminar el primer cuestionario, sólo en el celular y sólo
 * si el navegador permite instalar (en el iPhone, con los pasos).
 */
export function OfrecerInstalar({ intento, invitadoDelPortal = false }: { intento: string; invitadoDelPortal?: boolean }) {
  const sinMovimiento = useReducedMotion()
  // Se decide al montar (esta pantalla sólo existe en el navegador). Contar es
  // idempotente por intento; marcarlo como ofrecido va en el efecto, para que
  // el doble render de StrictMode no lo marque antes de mostrarlo.
  const [visible, setVisible] = useState(
    () =>
      typeof window !== 'undefined' &&
      debeOfrecerInstalar({ terminados: contarTerminado(intento), yaOfrecido: yaSeOfrecio(), instalable: sePuedeInstalar(), instalada: estaInstalada(), celular: esCelularActual(), perderiaLaSesion: invitadoDelPortal && esIOS() }),
  )

  // DB3 · La sesión puede llegar después de montar (`loading` → `unauthenticated`): se deriva en cada render, no se decide una sola vez.
  const perderiaLaSesion = invitadoDelPortal && esIOS()

  useEffect(() => {
    if (visible && !perderiaLaSesion) marcarOfrecido()
  }, [visible, perderiaLaSesion])

  if (!visible || perderiaLaSesion) return null
  const ios = esIOS()
  return (
    <motion.section
      role="status"
      initial={sinMovimiento ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: sinMovimiento ? 0 : 0.2 }}
      className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4"
      aria-labelledby="instalar-maestria"
      data-instalar
    >
      <div className="space-y-1">
        <h2 id="instalar-maestria" className="cuerpo-l text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto">{ios ? T.ios : T.detalle}</p>
        {ios && <p className="cuerpo-s text-texto">{T.iosSesion}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {!ios && (
          <Boton
            variante="secundario"
            onClick={async () => {
              await pedirInstalacion()
              setVisible(false)
            }}
          >
            <Download className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.boton}
          </Boton>
        )}
        <Boton variante="secundario" onClick={() => setVisible(false)}>
          {T.ahoraNo}
        </Boton>
      </div>
    </motion.section>
  )
}
