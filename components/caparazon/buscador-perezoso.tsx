'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Search } from 'lucide-react'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { CLASES_DE_CAMPO } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { importarBuscador } from '@/components/caparazon/cargar-buscador'
import { toast } from '@/hooks/use-toast'
import { atajoBloqueado, escribiendoEnUnCampo, esAtajoDeBusqueda } from '@/lib/atajo-de-busqueda'
import { crearCarga } from '@/lib/carga-perezosa'
import type { Modalidad } from '@/lib/modalidad'
import { BUSCADOR_DE_LA_BARRA as T, CARGA_FALLIDA, CARGANDO, PIEZA_QUE_NO_LLEGO } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * EQC14.1 · El buscador sólo es del docente: su código (con la ayuda y «¿Cómo hago…?») no viaja en el de todos.
 * Mientras llega, acá quedan el campo y la lupa con su mismo tamaño, y «/» ya se escucha: lo pedido se cumple al llegar.
 */
const carga = crearCarga(importarBuscador)

/** Qué se le pidió al buscador antes de que llegara. */
let pedido: 'barra' | 'pantalla' | 'foco-lupa' | null = null

let enPantalla = 0

/** Para los tests. */
export function olvidarBuscadorPerezoso() {
  carga.olvidar()
  pedido = null
}

function traer(que?: 'barra' | 'pantalla', alFallar?: () => void) {
  if (que) pedido = que
  carga.pedir().catch(() => {
    alFallar?.()
    // Sólo se avisa si alguien lo estaba esperando.
    if (!pedido) return
    pedido = null
    toast({ description: CARGA_FALLIDA.titulo(PIEZA_QUE_NO_LLEGO.buscador) })
  })
}

function useBuscador() {
  const modulo = useSyncExternalStore(
    carga.suscribir,
    carga.leer,
    () => null,
  )
  useEffect(() => {
    if (modulo) pedido = null
    else traer()
  }, [modulo])
  // Lo pedido vale mientras haya un buscador en pantalla: si no, se abriría solo más tarde, en otra.
  useEffect(() => {
    enPantalla += 1
    return () => {
      enPantalla -= 1
      if (enPantalla === 0) pedido = null
    }
  }, [])
  return modulo
}

/** Lo que tenía el foco en la espera lo conserva al cambiar por el de verdad. */
function anotarElFoco() {
  const conFoco = document.activeElement?.getAttribute('data-buscador-espera')
  if (conFoco && !pedido) pedido = conFoco === 'barra' ? 'barra' : 'foco-lupa'
}
carga.suscribir(anotarElFoco)

export function BuscadorEnLaBarra({ modalidad = null }: { modalidad?: Modalidad | null }) {
  const modulo = useBuscador()
  const espera = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (modulo) return
    function alTeclear(evento: KeyboardEvent) {
      if (evento.defaultPrevented || !esAtajoDeBusqueda(evento, escribiendoEnUnCampo(evento.target))) return
      const campo = espera.current
      if (atajoBloqueado(campo)) return
      evento.preventDefault()
      traer(campo && campo.offsetParent !== null ? 'barra' : 'pantalla')
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [modulo])

  if (modulo) return <ConLoPedido modulo={modulo} donde="barra" modalidad={modalidad} />
  return (
    <div className="hidden min-w-0 flex-1 lg:block lg:max-w-xs xl:max-w-sm" data-buscador-barra="">
      <div className="relative">
        <Search aria-hidden="true" strokeWidth={TRAZO_ICONO} className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-texto-suave" />
        <button ref={espera} type="button" data-buscador-espera="barra" className={cn(CLASES_DE_CAMPO, 'pl-10 text-left text-texto-suave')} onClick={() => traer('barra')}>
          {T.placeholder}
        </button>
      </div>
    </div>
  )
}

export function LupaDelBuscador({ modalidad = null }: { modalidad?: Modalidad | null }) {
  const modulo = useBuscador()
  const [esperando, setEsperando] = useState(false)
  if (modulo) return <ConLoPedido modulo={modulo} donde="pantalla" modalidad={modalidad} />
  return (
    <>
      <Anuncio texto={esperando && CARGANDO.pantalla} />
      <Boton
        variante="icono"
        aria-label={T.abrir}
        className="lg:hidden"
        data-lupa-del-buscador=""
        data-buscador-espera="lupa"
        onClick={() => {
          setEsperando(true)
          traer('pantalla', () => setEsperando(false))
        }}
      >
        <Search aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      </Boton>
    </>
  )
}

/** El de verdad, con lo que se había pedido: se lee una sola vez, al montar. */
function ConLoPedido({ modulo, donde, modalidad }: { modulo: typeof import('@/components/caparazon/buscador-de-la-barra'); donde: 'barra' | 'pantalla'; modalidad: Modalidad | null }) {
  const [alMontar] = useState(() => pedido)
  return donde === 'barra' ? (
    <modulo.BuscadorEnLaBarra modalidad={modalidad} enfocarDeEntrada={alMontar === 'barra'} />
  ) : (
    <modulo.LupaDelBuscador modalidad={modalidad} abrirDeEntrada={alMontar === 'pantalla'} enfocarDeEntrada={alMontar === 'foco-lupa'} />
  )
}
