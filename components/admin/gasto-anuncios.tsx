'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { parsearMonto } from '@/lib/embudo-hitos'
import { pedirJson } from '@/lib/pedir-json'
import { CANALES, NOMBRE_DEL_CANAL } from '@/lib/origen'
import { EMBUDO_HITOS } from '@/lib/textos'

const T = EMBUDO_HITOS.gasto
const CAMPO = 'h-10 rounded-md border border-borde-fuerte bg-superficie-tarjeta px-2 cuerpo-s text-texto'

/** AW2 · Cargar el gasto en anuncios de una semana. Al guardar, la página se relee. */
export function CargarGasto({ hoy }: { hoy: string }) {
  const router = useRouter()
  const [semana, setSemana] = useState(hoy)
  const [canal, setCanal] = useState<string>('meta')
  const [campana, setCampana] = useState('')
  const [monto, setMonto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setEnviando(true)
    setEstado(null)
    const montoArs = parsearMonto(monto)
    if (montoArs === null) {
      setEnviando(false)
      setEstado({ tipo: 'error', texto: T.errores.pedido })
      return
    }
    let res: Awaited<ReturnType<typeof pedirJson>>
    try {
      res = await pedirJson('/api/admin/gasto-anuncios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana, canal, campana: campana.trim() || null, montoArs }),
      })
    } catch {
      res = { error: T.errores.fallo }
    }
    setEnviando(false)
    if ('error' in res) {
      setEstado({ tipo: 'error', texto: res.error })
      return
    }
    setEstado({ tipo: 'ok', texto: T.guardado })
    setMonto('')
    router.refresh()
  }

  return (
    <form onSubmit={guardar} className="space-y-3" aria-labelledby="gasto-titulo">
      <div>
        <h3 id="gasto-titulo" className="cuerpo font-bold text-texto">{T.titulo}</h3>
        <p className="nota text-texto-suave">{T.detalle}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="nota text-texto-suave">{T.campos.semana}</span>
          <input type="date" className={CAMPO} value={semana} onChange={(e) => setSemana(e.target.value)} required />
        </label>
        <label className="flex flex-col gap-1">
          <span className="nota text-texto-suave">{T.campos.canal}</span>
          <select className={CAMPO} value={canal} onChange={(e) => setCanal(e.target.value)}>
            {CANALES.map((c) => (
              <option key={c} value={c}>
                {NOMBRE_DEL_CANAL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="nota text-texto-suave">{T.campos.campana}</span>
          <input className={`${CAMPO} uppercase`} value={campana} onChange={(e) => setCampana(e.target.value)} placeholder={T.campanaAyuda} maxLength={60} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="nota text-texto-suave">{T.campos.monto}</span>
          <input type="text" inputMode="decimal" className={`${CAMPO} w-36 text-right tabular-nums`} value={monto} onChange={(e) => setMonto(e.target.value)} required />
        </label>
        <Boton type="submit" disabled={enviando}>
          {enviando ? T.guardando : T.guardar}
        </Boton>
      </div>
      {estado && (
        <p role={estado.tipo === 'error' ? 'alert' : 'status'} className={`nota ${estado.tipo === 'error' ? 'text-flojo' : 'text-logrado'}`}>
          {estado.texto}
        </p>
      )}
    </form>
  )
}
