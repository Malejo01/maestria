# Topes de IA por plan · BG1 (diciembre 2026)

Estado: **en observación**. Nada bloquea a nadie. Los topes son provisorios hasta completar la tabla de abajo con producción.

## Cómo se mide

- Lectura (solo agregados, solo lectura): `npx tsx scripts/qa/consumo-agregado.ts` (producción, lee `.env.local`; no pide confirmación porque corre en una transacción `READ ONLY`). Con `--env=staging` lee staging; `--json` imprime solo el JSON; `--dias=28` por defecto.
- Un grupo con menos de 5 docentes se junta en «otros»; si «otros» sigue con menos de 5, se suprime.
- Observación: `MAESTRIA_TOPES_POR_PLAN=observar` (o `1`) en Vercel. Sin definir no hace nada. Prendida, `/admin` muestra la tarjeta «Topes por plan (observación)» con cuántos docentes pasarían cada tope en 7 y 28 días, por plan y uso. Se calcula a demanda sobre `ai_usage_log`; no hay migración ni escritura en cada llamada.

## Consumo real (producción, 9/12/2026)

Lectura corrida el 9/12/2026 con `npx tsx scripts/qa/consumo-agregado.ts --dias=28` contra producción. Fue de solo lectura, en una transacción READ ONLY, y devolvió solo agregados.

**Resultado: en las últimas 4 semanas hubo menos de 5 docentes activos con consumo de IA.** Por la regla de privacidad del script, el total, los grupos por plan y los grupos por uso quedaron **suprimidos**. No hay percentiles que publicar.

```
entorno: production · ventana: 28 días · docentes activos: menos de 5 (suprimido)
porPlan: 1 grupo suprimido · porUso: 1 grupo suprimido
```

Qué significa:
- Con menos de 5 docentes, cualquier percentil describiría a una persona. Por eso no se calcula, ni siquiera para este informe.
- Los topes de abajo **siguen provisorios**. No salen de producción: salen del costo medido en staging en las mediciones de calidad. Un cuestionario de 10 con verificador cuesta ≈ US$ 0,06 a 0,09; una práctica del alumno de 10, ≈ US$ 0,06 (BE1).
- El tope gratis de US$ 0,25 por día equivale a unos 3 o 4 cuestionarios de 10 por día. El pago, de US$ 1 por día, a unos 12 o 15.
- **Volver a correr** la lectura cuando haya al menos 5 docentes activos en 28 días (la semana después de la prueba de anuncios), y ajustar `TOPES_PROVISORIOS` con el criterio de abajo.

## Topes propuestos (provisorios, en `lib/topes-por-plan.ts`)

| Plan | Total por día | Total por semana | Por uso, por día | Por uso, llamadas por día |
|---|---|---|---|---|
| Gratis | US$ 0,25 | US$ 1 | US$ 0,15 | 30 |
| Pago | US$ 1 | US$ 4 | US$ 0,60 | 100 |

Criterio sugerido al completar: el tope total cerca del p99 diario del grupo (que lo pase solo un uso fuera de lo común), el semanal de 3 a 4 veces el diario, y por uso el p99 de ese uso. Ajustar `TOPES_PROVISORIOS` y sacar la marca de provisorio.

## Cuántos pasarían (a completar con la tarjeta de /admin)

| Plan | Uso | Activos 7 d | Pasarían 7 d | Activos 28 d | Pasarían 28 d |
|---|---|---|---|---|---|
| | | | | | |

## Decisión pendiente (Mauro)

- Si los números cierran, pasar de observación a corte (otra tanda): qué se le dice al docente y qué pasa con lo ya generado.
- No se cambian planes, precios ni cupos con esto.
