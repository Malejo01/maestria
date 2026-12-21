import { notFound } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { guestDailyBudgetUsd, readAiUsageReport, readDailySpend, type GroupedSpendRow } from '@/lib/ai-usage'
import { resumenDeValoraciones } from '@/lib/valoraciones-server'
import { MOTIVOS } from '@/lib/valoraciones'
import { formatearUsd } from '@/lib/gasto-ia'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { ADMIN_EL_PILOTO, COSTO_DE_IA_TABLAS, VALORACIONES } from '@/lib/textos'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

/**
 * Vista interna de costo de IA, previa al lanzamiento.
 *
 * Vive fuera del grupo (app) a propósito: no necesita la navbar, ni los guards
 * de onboarding, ni el fondo animado. Es una herramienta para mirar un número
 * antes de invitar usuarios, no una pantalla del producto.
 *
 * Acceso por `ADMIN_EMAILS`. Quien no esté en la lista recibe un 404: si no es
 * para vos, la página no existe.
 *
 * La vuelta a la app y a las otras secciones la da el layout de /admin (P1),
 * no la navbar de (app): ésa arrastraría sus guards.
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.usoDeIA) }

export const dynamic = 'force-dynamic'

const money = (value: number) => formatearUsd(value)

const compact = (value: number) => value.toLocaleString('es-AR')

/**
 * `daysAgo` viene de Postgres, no de la posición en el array: un día sin
 * llamadas no genera fila, y contar por índice haría que la primera dijera
 * "Hoy" cuando en realidad es de anteayer.
 */
function dayLabel(day: string, daysAgo: number): string {
  if (daysAgo === 0) return 'Hoy'
  if (daysAgo === 1) return 'Ayer'
  return day.slice(5).split('-').reverse().join('/')
}

function Metric({
  label,
  value,
  hint,
  tone = 'normal',
}: {
  label: string
  value: string
  hint?: string
  tone?: 'normal' | 'warn' | 'danger'
}) {
  const toneClass =
    tone === 'danger' ? 'text-flojo' : tone === 'warn' ? 'text-flojo' : 'text-texto'

  return (
    <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <p className="etiqueta uppercase text-texto-suave">{label}</p>
      <p className={`mt-1 titulo-m tabular-nums ${toneClass}`}>{value}</p>
      {hint ? <p className="mt-1 nota text-texto-suave">{hint}</p> : null}
    </div>
  )
}

function GroupTable({ title, rows, emptyLabel }: { title: string; rows: GroupedSpendRow[]; emptyLabel: string }) {
  return (
    <section className="rounded-lg border border-borde bg-superficie-tarjeta">
      <h2 className="border-b border-borde px-4 py-3 cuerpo-s font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="px-4 py-6 cuerpo-s text-texto-suave">{emptyLabel}</p>
      ) : (
        <TablaConScroll etiqueta={COSTO_DE_IA_TABLAS.region(title)}>
          <table className="w-full cuerpo-s">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-borde text-left etiqueta uppercase text-texto-suave">
                <th scope="col" className="px-4 py-2 font-medium">Nombre</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Llamadas</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Tokens de entrada</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Tokens de salida</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Errores</th>
                <th scope="col" className="px-4 py-2 text-right font-medium">Costo</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-borde last:border-0">
                  <th scope="row" className="px-4 py-2 text-left font-mono font-normal nota">{row.key}</th>
                  <td className="px-4 py-2 text-right tabular-nums">{compact(row.calls)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-texto-suave">
                    {compact(row.inputTokens)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums text-texto-suave">
                    {compact(row.outputTokens)}
                  </td>
                  <td
                    className={`px-4 py-2 text-right tabular-nums ${row.errors > 0 ? 'text-flojo' : 'text-texto-suave'}`}
                  >
                    {compact(row.errors)}
                  </td>
                  <td className="px-4 py-2 text-right font-medium tabular-nums">{money(row.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TablaConScroll>
      )}
    </section>
  )
}

export default async function AiUsagePage() {
  const admin = await getAdminViewer()
  if (!admin) notFound()

  const [report, valoraciones, gasto] = await Promise.all([
    readAiUsageReport(),
    resumenDeValoraciones().catch(() => null),
    readDailySpend().catch(() => null),
  ])

  const budgetPct = report.budgetUsd > 0 ? (report.spendTodayUsd / report.budgetUsd) * 100 : 0
  const budgetTone = budgetPct >= 100 ? 'danger' : budgetPct >= 70 ? 'warn' : 'normal'

  // CY2 · El pozo de invitados (sin lectura, la tarjeta y el aviso no se dibujan): la misma suma de 24 h que usa el corte (`readDailySpend`) y los mismos cortes de tono que el total.
  const guestBudgetUsd = guestDailyBudgetUsd()
  const guestPct = gasto === null ? 0 : (gasto.guestUsd / guestBudgetUsd) * 100
  const guestTone = guestPct >= 100 ? 'danger' : guestPct >= 70 ? 'warn' : 'normal'

  // Escala del gráfico: relativa al día más caro, no al presupuesto. Con gasto
  // bajo, escalar contra el presupuesto deja todas las barras invisibles.
  const maxDailyCost = Math.max(...report.daily.map((d) => d.costUsd), 0.000001)

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="mb-6">
        <h1 className="titulo-l">Costo de IA</h1>
        <p className="mt-1 cuerpo-s text-texto-suave">
          Gasto estimado de los últimos 30 días. Los importes salen de los tokens que reporta cada
          llamada por la tarifa de <code className="font-mono nota">lib/ai-usage.ts</code> — son una
          estimación, no la factura de Google. Los <em>thinking tokens</em> de los modelos 2.5 se
          facturan como salida y pueden no venir reportados, así que el real tiende a ser algo mayor.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Metric
          label="Hoy (24 h)"
          value={money(report.spendTodayUsd)}
          hint={`${budgetPct.toFixed(0)} % de ${money(report.budgetUsd)}`}
          tone={budgetTone}
        />
        {gasto !== null && (
          <Metric
            label={ADMIN_EL_PILOTO.invitados.etiqueta}
            value={money(gasto.guestUsd)}
            hint={ADMIN_EL_PILOTO.invitados.pista(Math.round(guestPct), money(guestBudgetUsd))}
            tone={guestTone}
          />
        )}
        <Metric label="Últimos 7 días" value={money(report.spendWeekUsd)} />
        <Metric label="Últimos 30 días" value={money(report.spendMonthUsd)} />
        <Metric
          label="Llamadas hoy"
          value={compact(report.callsToday)}
          hint={report.unpricedCalls > 0 ? `${compact(report.unpricedCalls)} sin costo medido` : undefined}
        />
      </div>

      {budgetPct >= 100 ? (
        <p className="mt-4 rounded-lg border border-flojo bg-flojo-fondo px-4 py-3 cuerpo-s text-flojo">
          Se alcanzó el presupuesto diario: los endpoints de IA están respondiendo 503 hasta que la
          ventana de 24 h se libere. Para levantarlo, subí <code className="font-mono">AI_DAILY_BUDGET_USD</code>.
        </p>
      ) : null}

      {guestPct >= 100 ? (
        <p className="mt-4 rounded-lg border border-flojo bg-flojo-fondo px-4 py-3 cuerpo-s text-flojo" data-pozo-de-invitados-alcanzado>
          {ADMIN_EL_PILOTO.invitados.alcanzado('AI_GUEST_DAILY_BUDGET_USD')}
        </p>
      ) : null}

      {/* O8: pulgares de los docentes, por motivo. Sin la 033 no se muestra. */}
      {valoraciones && (
        <section className="mt-6 rounded-lg border border-borde bg-superficie-tarjeta">
          <h2 className="border-b border-borde px-4 py-3 cuerpo-s font-semibold">{VALORACIONES.titulo}</h2>
          <p className="px-4 pt-3 nota text-texto-suave">{VALORACIONES.detalle}</p>
          <ul role="list" className="divide-y divide-borde">
            {MOTIVOS.map((m) => (
              <li key={m} className="flex items-center justify-between px-4 py-2 cuerpo-s">
                <span>{VALORACIONES.motivos[m]}</span>
                <span className="font-medium tabular-nums">{compact(valoraciones.porMotivo[m])}</span>
              </li>
            ))}
          </ul>
          <p className="border-t border-borde px-4 py-2 nota text-texto-suave">{VALORACIONES.arribaTotal(valoraciones.arriba)}</p>
        </section>
      )}

      <section className="mt-6 rounded-lg border border-borde bg-superficie-tarjeta">
        <h2 className="border-b border-borde px-4 py-3 cuerpo-s font-semibold">Por día</h2>
        {report.daily.length === 0 ? (
          <p className="px-4 py-6 cuerpo-s text-texto-suave">
            Todavía no hay llamadas registradas. Aparecen acá apenas alguien genere un cuestionario.
          </p>
        ) : (
          <ul role="list" className="divide-y divide-borde">
            {report.daily.map((day) => (
              <li key={day.day} className="flex items-center gap-3 px-4 py-2 cuerpo-s">
                <span className="w-14 shrink-0 nota text-texto-suave">
                  {dayLabel(day.day, day.daysAgo)}
                </span>
                <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-superficie-base">
                  <span
                    className="block h-full rounded-full bg-texto/70"
                    style={{ width: `${Math.max(1, (day.costUsd / maxDailyCost) * 100)}%` }}
                  />
                </span>
                <span className="w-16 shrink-0 text-right nota tabular-nums text-texto-suave">
                  {compact(day.calls)} ll.
                </span>
                <span className="w-20 shrink-0 text-right font-medium tabular-nums">
                  {money(day.costUsd)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6 space-y-6">
        <GroupTable
          title="Por endpoint"
          rows={report.byEndpoint}
          emptyLabel="Sin datos todavía."
        />
        <GroupTable
          title="Por modelo"
          rows={report.byModel}
          emptyLabel="Sin datos todavía."
        />
      </div>
    </div>
  )
}
