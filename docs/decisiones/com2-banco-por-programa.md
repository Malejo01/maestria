# COM2 · Banco de preguntas por programa compartido

Fecha: 22/12/2026. Es de la tanda [COM](../tandas/tanda-com-2026-12-21.md), con las decisiones de Mauro del 21/12, y los ítems están en el [plan](../tandas/tanda-com-2026-12-22-plan.md) (COM2a a COM2h). Lo decidió el consejo (C262–C271). **Todo es reversible, todo queda apagado sin la 080 o sin `MAESTRIA_BANCO_DEL_PROGRAMA=1`, y Mauro puede dar vuelta cualquier punto.**

## Contexto
- Hoy cada práctica del portal genera y verifica: USD 0,0267 de mediana y 0,0447 de p90 (CX4, staging). Lo gratis no cierra si cada práctica cuesta eso.
- Un programa compartido (071) es de a lo sumo un instituto (074, `institucion_id`). Cada alumna practica una **copia** del temario, en su materia personal con `programa_compartido_id`.
- El temario renumera sus ids en cada edición (`lib/programas-compartidos.ts:83-110`).
- El «Banco» de la docente (`lib/banco-server.ts`) es otra cosa: una vista por docente derivada de sus tareas. No se usa ni se toca, porque lo recorre el equipo B.

## Decisión

### 1. El modelo de datos (la migración 080)
Es aditiva e idempotente: tres tablas nuevas, sin tocar ninguna existente. Se corre con `npx tsx scripts/run-migration-080.ts --env=staging`.

```sql
CREATE TABLE IF NOT EXISTS banco_programa_preguntas (
  id             SERIAL      PRIMARY KEY,
  programa_id    INTEGER     NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  unidad_clave   TEXT        NOT NULL,          -- nombre de la unidad, normalizado
  tema_clave     TEXT        NOT NULL,          -- normalizeQuestionText(nombre del tema): no el id (se renumera)
  tema_nombre    TEXT        NOT NULL,          -- como estaba al generarla, para el admin
  tipo           TEXT        NOT NULL,
  pregunta       JSONB       NOT NULL,          -- la pregunta como sale del generador; se baraja al servirla
  huella         TEXT        NOT NULL,          -- huellaDePregunta (lib/banco-huella.ts)
  firma_numerica TEXT        NULL,              -- numericSignature (lib/question-dedup.ts)
  verificacion   TEXT        NOT NULL CHECK (verificacion IN ('ok', 'no_aplica')),
  origen         TEXT        NOT NULL CHECK (origen IN ('lote', 'reposicion', 'pase')),
  modelo         TEXT        NOT NULL,
  estado         TEXT        NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'retirada')),
  retirada_motivo TEXT       NULL,
  creada_el      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (programa_id, huella)
);
CREATE INDEX IF NOT EXISTS idx_banco_programa_tema ON banco_programa_preguntas (programa_id, tema_clave) WHERE estado = 'activa';

CREATE TABLE IF NOT EXISTS banco_programa_servidas (
  user_id     TEXT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pregunta_id INTEGER     NOT NULL REFERENCES banco_programa_preguntas(id) ON DELETE CASCADE,
  servida_el  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, pregunta_id)
);

CREATE TABLE IF NOT EXISTS banco_programa_lotes (
  id               SERIAL        PRIMARY KEY,
  programa_id      INTEGER       NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  unidad_clave     TEXT          NULL,
  pedido_por       TEXT          NULL REFERENCES users(id) ON DELETE SET NULL,
  estimado_usd     NUMERIC(12,6) NOT NULL,
  tope_usd         NUMERIC(12,6) NOT NULL,
  gastado_usd      NUMERIC(12,6) NOT NULL DEFAULT 0,
  preguntas_nuevas INTEGER       NOT NULL DEFAULT 0,
  descartadas      INTEGER       NOT NULL DEFAULT 0,
  estado           TEXT          NOT NULL DEFAULT 'corriendo' CHECK (estado IN ('corriendo', 'terminado', 'cortado', 'fallido')),
  empezado_el      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  terminado_el     TIMESTAMPTZ   NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_banco_programa_lote_corriendo ON banco_programa_lotes (programa_id) WHERE estado = 'corriendo';
```

**La válvula** es `tieneLa080()` en `lib/programas-compartidos-banco-server.ts`, con `esFaltaDeMigracion`. Sin la 080, el banco «no existe» y la app genera como hoy. La variable `MAESTRIA_BANCO_DEL_PROGRAMA=1` es la segunda llave.

**Ningún dato personal en el banco.**
- Las preguntas no llevan nada de una alumna.
- `servidas` tiene solo el `user_id`, con cascada.
- `pedido_por` es el id del admin.
- `scripts/anonymize-staging.ts` no tiene nada que tapar.

### 2. Cómo se arma: por lotes y con el costo antes de confirmar
- **Un lote es una unidad** de un programa, con 15 preguntas por tema (`PREGUNTAS_POR_TEMA_DEL_BANCO`).
  - Se genera con `generateQuiz` tema por tema, con la mezcla de tipos de la materia (`lib/areas.ts`, modo práctico) y el verificador en `soloVerificadas`.
  - Las `previousQuestions` llevan lo que ya hay en el banco de ese tema.
- **La estimación va antes de confirmar.** `estimarCostoDelBanco` da generaciones = ⌈⌈temas × 15 ÷ 10⌉ × 1,5⌉, por el costo de generación más el del verificador, con la mediana y el p90 de `ai_usage_log` (la misma lectura de solo lectura de CX4). Sin filas, sale de la tarifa y queda marcada «sin medir».
- **Dos puertas, ninguna automática:**
  - `scripts/armar-banco-del-programa.ts`:
    - va a staging por defecto;
    - `--estimar` no gasta ni escribe;
    - para llamar a la IA pide `--real` y `--max-usd` a la vez;
    - se niega si algún uso resuelve a Gemini;
  - el botón «Armar banco» de `/admin/programas/[clave]`, solo para el admin:
    - muestra el estimado y nada se gasta hasta «Confirmar»;
    - el tope por lote es `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`, y sin la variable no hay botón;
    - un solo lote `corriendo` por programa, con el índice único;
    - plazo interno de 240 s con `maxDuration` 300.
- **El tope se cuenta por los tokens** y `MODEL_PRICING_USD_PER_MTOK`. Al llegar, el lote queda `cortado` con lo que ya entró, que está verificado.
- **El gasto se anota** en `ai_usage_log` con el cubo nuevo `banco_programa`. Va al pozo global y no al de invitados, y no se mezcla con la razón de verificaciones de la práctica (CX4).

### 3. Cómo lo consume la práctica gratis
- **Quién** (C265):
  - el invitado del portal, o una cuenta sin pase vigente en esa materia;
  - en una materia personal cuyo programa tiene instituto;
  - en una práctica o un diagnóstico.

  El simulacro, el TP y el pase siguen generando.
- **Dónde.** En `/api/generate-quiz`, antes de `guardAiCall`. Si el banco alcanza, no se llama a la IA. El contrato es el mismo:
  - el stream con `inicio` (y el `cobro` del diagnóstico), `pregunta` y `fin`, o `{ questions }`;
  - `registrarUso` como hoy;
  - ningún texto nuevo para la alumna.
- **El no repetir es por alumna.**
  - Se saca lo que ya le salió (`banco_programa_servidas`) y lo que se repite con las `previousQuestions` del navegador (firma léxica, firma numérica del tema y plantilla, `lib/question-dedup.ts`).
  - Cada pregunta se ancla al tema de **su** copia por nombre normalizado, y se baraja y numera como la generación.
  - Al entrar con Google, o al unirse (BS0b), lo servido pasa a la cuenta (COM2e).
- **Si se agota un tema para esa alumna** (C264), aunque sea uno solo de los pedidos:
  - la práctica **se genera entera** por el camino de siempre, con el guard, el tope por invitado y el pozo;
  - las `previousQuestions` suman lo que ya le salió del banco en esos temas;
  - cada pregunta verificada que sale **se suma al banco** como `reposicion`.

  La alumna siguiente la encuentra. Nunca se mezclan en una práctica las del banco y las generadas.
- **Si el banco falla** (una lectura, la 080), se genera como hoy. Nunca da 500 por el banco.

### 4. Cómo suma el pase
- La práctica con pase sigue personalizada, con los temas flojos, y cuesta lo mismo.
- Con la variable prendida, lo que sale verificado se suma como `pase`, solo si se cumplen las dos cosas:
  - el pedido no trajo texto libre del navegador (`pedagogyContext` vacío y `subject` igual al de la base);
  - y el tema está en el temario del programa en el servidor.
- Así una cuenta no puede meter un tema o un texto inventado en un banco que ven otras.

### 5. Cómo se verifica
- **El mismo verificador de hoy, una sola vez por pregunta.** Es `verificarPregunta` con `soloVerificadas` (BE1). Entran `ok` y, en los tipos sin clave única, `no_aplica`. **Nunca** entra una `mal` ni una `sin_verificar`.
- **Al entrar** (`aptaParaElBanco`), además:
  - BW0 (`problemaDeFormato`), nada de «subrayado» ni formato invisible;
  - los validadores de tipo de hoy;
  - `avisosDeClave` (CO4) vacío;
  - y la dedup del tema: huella única y firma numérica.
- **Al servir**, se vuelve a pasar `aptaParaElBanco`, que es barato y sin IA. Una pregunta que entró antes de que cambiara una regla deja de salir.
- **El admin retira a mano** desde la lista del tema (`estado = 'retirada'`, con el motivo).
- **COM2h revisa a mano** 20 claves al azar del banco armado en staging.

## Riesgos y cómo se cubren

| Riesgo | Qué se hace |
|---|---|
| Una pregunta mala la ven muchas alumnas | Solo lo verificado, con BW0 y sin aviso de clave. Se revalida al servir. El admin la retira. Que un reporte la retire sola queda fuera de COM2 (C271) |
| Gastar de más armando | Nada automático. Hay estimado antes de confirmar, tope por lote (variable o `--max-usd`), un lote por programa y corte por tokens. Gemini se niega. En staging, COM2h tiene USD 3,5 |
| El temario se edita y los ids cambian | La clave es el nombre normalizado, y el anclaje es a la copia de la alumna. Un tema renombrado deja preguntas sin tema: el admin lo ve y se reponen |
| La práctica sin IA ya no cuenta para el tope por invitado (8 por día) | No cuesta IA. Lo que cuesta, la reposición, sí pasa por el guard y el pozo. Las escrituras siguen con `escrituras-sin-cuenta`. El tope del mes es de COM5 |
| Dos alumnas agotan el mismo tema a la vez | Las dos generan y suman. `UNIQUE (programa_id, huella)` evita las repetidas |
| Lote largo en Vercel | Una unidad por lote, plazo de 240 s y estado `cortado` con lo que entró. Se retoma con otro clic |
| Una tabla nueva con `user_id` | Solo ids, con `ON DELETE CASCADE`, y traspaso al entrar con Google o unirse. Sin texto |
| Producción sin la 080 o sin la variable | La válvula: genera como hoy y el botón no aparece |
| El banco envejece (el mismo stock para todo el cuatrimestre) | Las reposiciones y el pase lo hacen crecer. El admin ve el stock por tema y puede armar otro lote |

## Cómo se vuelve atrás
- Sacar `MAESTRIA_BANCO_DEL_PROGRAMA`: la práctica vuelve a generar y el botón desaparece.
- `git revert` de cada ítem.
- Las tablas de la 080 pueden quedar sin uso, porque nada las lee sin la variable. No se borran sin el OK de Mauro.
