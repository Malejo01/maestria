# F8 · Volver a medir después de los cambios (L31, C468)

Sirve para saber si las reglas nuevas de respuesta corta y de verdadero/falso (C465, C466 y C467) mejoraron el banco. Se mide **solo lo armado después del cambio**: lo viejo no se mezcla con lo nuevo.

## La corrida anterior (producción, antes del cambio)

| Qué | Resultado | Meta |
|---|---|---|
| Juzgadas | 80 (juez Opus) | |
| Error de clave, ponderado por el banco | 4,4 % | 2 % |
| Error de consigna, ponderado por el banco | 8,2 % | 5 % |
| Opción múltiple, clave y consigna | 0/20 y 0/20 | |
| Verdadero o falso, clave | 2/20 | |
| Respuesta corta | 5/20 de consigna y 5 con aceptadas incompletas | |
| Numéricas, consigna | 2/20 | |
| Gasto | USD 0,71 | |

Antes de empezar, buscá el JSON de esa corrida (`muestra-banco-produccion-<fecha>.json`). Por defecto queda en la carpeta temporal de la máquina donde se corrió, en `maestria-muestra-banco`. Guardalo en un lugar que no se borre y **fuera del repo**: trae preguntas. Si ya no está, medí sin `--comparar` y compará a mano con la tabla de arriba.

## Cómo se lee (escrito antes de medir)

Con 20 preguntas por tipo, **la meta de clave del 2 % no se puede probar**: aun con 0 errores de 20, el intervalo de Wilson llega hasta 16,1 %. Entonces se mira esto:

1. **Verdadero o falso:** que no aparezca ningún error de clave (antes, 2/20).
2. **Respuesta corta:** que bajen los errores de consigna (antes, 5/20) y las aceptadas incompletas (antes, 5).
3. **Opción múltiple y numéricas:** no cambiaron las reglas para ellas. Se miran para ver que no empeoren.

Sobre la comparación:

- Que diga «los intervalos se pisan» **no quiere decir que no mejoró**. Con esta muestra, pasar de 5/20 a 0/20 todavía se pisa. «Se separan» solo aparece con cambios muy grandes.
- El ponderado no tiene intervalo, y cada corrida se pesa con la composición de su propio banco.
- Con `--creadas-desde`, el ponderado de la corrida nueva pesa con la composición de **lo nuevo**, no la del banco entero. Las metas (clave 2 %, consigna 5 %) están definidas sobre el banco: ese número no dice por sí solo si el banco las cumple, y compararlo con el 4,4 % y el 8,2 % de antes mezcla dos composiciones. Para comparar, mirá las filas por tipo.
- Un tipo con menos de 15 juzgadas queda «sin datos»: no saques conclusiones de él.
- La muestra nueva sale de lotes distintos. La diferencia orienta, no prueba que la causa sean las reglas.

## Pasos, en orden

1. **Publicar** el cambio. Anotá el día.
2. **Retirar las 15 en producción** (lo hace la persona que administra). Primero en seco y después con `--aplicar`:

   ```bash
   npx tsx scripts/retirar-del-banco.ts --archivo=docs/calidad/f8-retiros-2026-12-28.json --env=production
   npx tsx scripts/retirar-del-banco.ts --archivo=docs/calidad/f8-retiros-2026-12-28.json --env=production --aplicar
   ```

3. **Armar lotes nuevos** desde el admin, en cada programa, con «Armar banco» (lo hace la persona que administra). Hacen falta al menos 20 preguntas nuevas de cada tipo.
4. **Contar lo que hay**, sin IA. La fecha es la del paso 1; si ese día se armaron lotes antes de publicar, poné el día siguiente.

   ```bash
   npx tsx scripts/medir-banco-del-programa.ts --env=production --estimar --creadas-desde=AAAA-MM-DD --comparar="<ruta al JSON anterior>"
   ```

   - La fecha es en hora de Argentina y ese día entra.
   - Si avisa que algún tipo no llega a 20, volvé al paso 3. Si medís igual, se usa lo que haya.
   - Con `--comparar` también revisa que el JSON anterior sirva.

5. **Medir** (lo hace Claude), con un tope de USD 2:

   ```bash
   npx tsx scripts/medir-banco-del-programa.ts --env=production --correr --tope-usd=2 --creadas-desde=AAAA-MM-DD --comparar="<ruta al JSON anterior>"
   ```

   No cambies la semilla, el modelo ni el esfuerzo: si el juez es otro, las dos corridas no se comparan parejo (el script lo avisa).

La corrida solo lee la base. El JSON nuevo queda fuera del repo, con la comparación adentro. El informe que se suba al repo lleva solo agregados e ids, sin enunciados.
