# BA2 · Propuesta de topes de gasto de IA por plan

Los números salen de staging, que tiene **datos de prueba**: sirven para el orden de magnitud, no para decidir. Producción no se consultó. Los topes los decide Mauro; hoy nada bloquea a nadie (solo se observa, en `/admin`).

Cómo se midió: `npx tsx scripts/qa/gasto-por-plan.ts --env=staging` (solo lecturas agregadas de `ai_usage_log` por el plan del docente, últimos 30 días; la salida no lleva ids, nombres ni emails).

## Lo que midió staging (30 días)

| Plan | Docentes | Docente-días | p50 por día | p90 por día | Máximo por día | Máx. llamadas en un día | Días sobre US$ 0,50 |
|---|---|---|---|---|---|---|---|
| Gratis / sin plan (nivel 0) | 9 | 17 | US$ 0,0092 | US$ 0,0282 | US$ 0,0859 | 45 | 0 |

- Total de todos los usuarios en 30 días: US$ 0,29 en 152 llamadas.
- Los niveles 1 a 5 no tienen filas en staging: no hay base para proponer sus topes con datos.

## Propuesta (a confirmar con producción)

- **Alerta global:** dejar US$ 2 por día (BA1). Es unas 7 veces el gasto de 30 días de staging, así que solo salta por algo raro.
- **Tope de observación por docente:** hoy US$ 0,50 por día. En staging el máximo es US$ 0,086, seis veces menos: no marcaría a nadie con uso normal.
- **Si se pasa a topes por plan** (sugerencia, sin datos de pago): gratis US$ 0,25 por día; niveles 1 y 2, US$ 0,50; niveles 3 a 5, US$ 1,00. La regla: unas 3 veces el p90 observado del plan, para marcar solo lo atípico.
- **Primero observar:** dejar la lista de `/admin` corriendo una o dos semanas con docentes reales y recién ahí fijar topes. Si se bloquea, que sea con aviso al docente y no con corte seco.

## Lo que falta

- Los mismos números de **producción**, agregados y sin datos personales (con el OK de Mauro).
- Datos de los niveles pagos: staging no los tiene.
- El costo es una estimación con nuestras tarifas (`lib/ai-usage.ts`); manda la factura real de los proveedores.
