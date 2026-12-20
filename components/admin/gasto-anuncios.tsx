'use client'

import { formatearPesosConCentavos } from '@/lib/numeros'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { CAMPANA_MAX, parsearMonto, semanaCorta, type GastoListado } from '@/lib/embudo-hitos'
import { pedirJson } from '@/lib/pedir-json'
import { CANALES, NOMBRE_DEL_CANAL } from '@/lib/origen'
import { EMBUDO_HITOS, etiquetaDeTabla } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { fechaCortaAR } from '@/lib/fecha-ar'

const T = EMBUDO_HITOS.gasto
const CAMPO = 'h-10 rounded-md border border-borde-control bg-superficie-tarjeta px-2 cuerpo-s text-texto'

/** AW2 · Cargar el gasto en anuncios de una semana. Al guardar, la página se relee. */
export function CargarGasto({ hoy, cargados = [] }: { hoy: string; cargados?: GastoListado[] }) {
  const router = useRouter()
  const [semana, setSemana] = useState(hoy)
  const [canal, setCanal] = useState<string>('meta')
  const [campana, setCampana] = useState('')
  const [monto, setMonto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  // LS434 · El monto se valida en el navegador antes de mandar: si no se entiende, el campo queda marcado.
  const [montoMalo, setMontoMalo] = useState(false)

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    setEnviando(true)
    setEstado(null)
    const montoArs = parsearMonto(monto)
    setMontoMalo(montoArs === null)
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
      setEstado(errorParaMostrar(res) === null ? null : { tipo: 'error', texto: res.error })
      return
    }
    const lunes = 'semana' in res && typeof res.semana === 'string' ? res.semana : semana
    setEstado({ tipo: 'ok', texto: T.guardado(formatearPesosConCentavos(montoArs), NOMBRE_DEL_CANAL[canal as keyof typeof NOMBRE_DEL_CANAL] ?? canal, semanaCorta(lunes), 'campana' in res && typeof res.campana === 'string' ? res.campana : '') })
    setMonto('')
    router.refresh()
  }

  return (
    <div className="space-y-4">
    <form onSubmit={guardar} className="space-y-3" aria-labelledby="gasto-titulo">
      <div>
        <h3 id="gasto-titulo" className="cuerpo font-bold text-texto">{T.titulo}</h3>
        <p className="nota text-texto-suave">{T.detalle}</p>
        <p className="nota text-texto-suave">
          <strong className="font-bold text-texto">{T.regla}</strong> {T.reglaDetalle}
        </p>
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
          <input className={`${CAMPO} uppercase`} value={campana} onChange={(e) => setCampana(e.target.value)} placeholder={T.campanaAyuda} maxLength={CAMPANA_MAX} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="next" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="nota text-texto-suave">{T.campos.monto}</span>
          <input autoComplete="off" type="text" inputMode="decimal" className={`${CAMPO} w-36 text-right tabular-nums`} value={monto} onChange={(e) => { setMonto(e.target.value); setMontoMalo(false) }} enterKeyHint="done" required aria-invalid={montoMalo} aria-describedby={montoMalo ? 'gasto-estado' : undefined} />
        </label>
        <Boton type="submit" disabled={enviando}>
          {enviando ? T.guardando : T.guardar}
        </Boton>
      </div>
      {estado && (
        <p id="gasto-estado" role={estado.tipo === 'error' ? 'alert' : 'status'} className={`nota ${estado.tipo === 'error' ? 'text-flojo' : 'text-logrado'}`}>
          {estado.texto}
        </p>
      )}
    </form>
    <GastosCargados cargados={cargados} />
    </div>
  )
}

/** AW5 · Lo cargado en las últimas 12 semanas, con «Quitar». */
function GastosCargados({ cargados }: { cargados: GastoListado[] }) {
  const router = useRouter()
  const L = T.cargados
  const [quitando, setQuitando] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  async function quitar(g: GastoListado) {
    // LS371: un segundo clic en «Sí, quitar» no manda otro DELETE.
    if (quitando !== null) return
    const clave = `${g.semana}|${g.canal}|${g.campana}`
    setConfirmando(null)
    setQuitando(clave)
    setEstado(null)
    let res: Awaited<ReturnType<typeof pedirJson<{ quitado?: boolean }>>>
    try {
      res = await pedirJson<{ quitado?: boolean }>('/api/admin/gasto-anuncios', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ semana: g.semana, canal: g.canal, campana: g.campana || null }),
      })
    } catch {
      res = { error: T.errores.falloQuitar }
    }
    setQuitando(null)
    if ('error' in res) {
      setEstado(errorParaMostrar(res) === null ? null : { tipo: 'error', texto: res.error })
      return
    }
    setEstado({ tipo: 'ok', texto: res.data.quitado === false ? L.noEstaba : L.quitado })
    router.refresh()
  }

  const porQuitar = cargados.find((g) => `${g.semana}|${g.canal}|${g.campana}` === confirmando)
  const canalPorQuitar = porQuitar ? (NOMBRE_DEL_CANAL[porQuitar.canal as keyof typeof NOMBRE_DEL_CANAL] ?? porQuitar.canal) : ''

  return (
    <section aria-labelledby="gasto-cargado-titulo" className="space-y-2" data-gastos-cargados>
      <h3 id="gasto-cargado-titulo" className="cuerpo font-bold text-texto">{L.titulo}</h3>
      {cargados.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{L.vacio}</p>
      ) : (
        <TablaConScroll etiqueta={etiquetaDeTabla(L.titulo)}>
          <table className="w-full min-w-[40rem] text-left">
            <caption className="sr-only">{L.titulo}</caption>
            <thead>
              <tr className="nota text-texto-suave">
                <th scope="col" className="py-2 pr-3 font-semibold">{L.columnas.semana}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{L.columnas.canal}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{L.columnas.campana}</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">{L.columnas.monto}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{L.columnas.quien}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{L.columnas.cuando}</th>
                <th scope="col" className="py-2 text-right font-semibold"><span className="sr-only">{L.columnas.accion}</span></th>
              </tr>
            </thead>
            <tbody>
              {cargados.map((g) => {
                const clave = `${g.semana}|${g.canal}|${g.campana}`
                const canalNombre = NOMBRE_DEL_CANAL[g.canal as keyof typeof NOMBRE_DEL_CANAL] ?? g.canal
                return (
                  <tr key={clave} className="cuerpo-s border-t border-borde text-texto" data-gasto={clave}>
                    <td className="py-2 pr-3 tabular-nums"><time dateTime={g.semana}>{semanaCorta(g.semana)}</time></td>
                    <td className="py-2 pr-3">{canalNombre}</td>
                    <td className="py-2 pr-3">{g.campana || <span className="text-texto-suave">{L.sinCampana}</span>}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(g.montoArs)}</td>
                    <td className="py-2 pr-3 break-all">{g.cargadoPor ?? '—'}</td>
                    <td className="py-2 pr-3 tabular-nums"><time dateTime={g.cargadoEl}>{fechaCortaAR(g.cargadoEl)}</time></td>
                    <td className="py-2 text-right">
                      <Boton type="button" variante="secundario" aria-disabled={quitando !== null} aria-label={quitando === clave ? undefined : L.quitarEtiqueta(semanaCorta(g.semana), canalNombre)} onClick={() => { if (quitando === null) setConfirmando(clave) }}>
                        {quitando === clave ? L.quitando : L.quitar}
                      </Boton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TablaConScroll>
      )}
      {/* LS444 · Quitar un gasto no se deshace: pide confirmación con el canal y la semana; el foco empieza en «Cancelar». */}
      <ConfirmarAccion
        abierto={confirmando !== null}
        titulo={L.confirmarDialogo.titulo(canalPorQuitar, porQuitar ? semanaCorta(porQuitar.semana) : '')}
        detalle={L.confirmarDialogo.detalle}
        textoConfirmar={L.confirmar}
        textoCancelar={L.cancelar}
        alCancelar={() => setConfirmando(null)}
        alConfirmar={() => porQuitar && void quitar(porQuitar)}
      />
      {estado && (
        <p role={estado.tipo === 'error' ? 'alert' : 'status'} className={`nota ${estado.tipo === 'error' ? 'text-flojo' : 'text-logrado'}`}>
          {estado.texto}
        </p>
      )}
    </section>
  )
}
