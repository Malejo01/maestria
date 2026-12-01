# MaestrIA · Publicar la cadena AH → AL (30/11, noche)

## Estado verificado (23:40)
- **La cadena terminó a las 22:27:** AH, AJ, AI, AG, AK y AL. Todo está en **una sola PR, la #224**, contra `main`, con el CI en verde y mergeable sin conflictos (664 archivos).
- **Migraciones nuevas:** 054, 055, 056 y 057. Son aditivas: se corren **antes** de mergear.
- **Gasto en modelos:**
  - Claude: ≈ USD 12,4 de 15, del crédito promocional que vence el 4/12.
  - Gemini: ≈ USD 0,64. Se pasó por USD 0,14 del tope de 0,50 de AJ, por una corrida que no se anotó; el lead lo reportó.
- **Vercel:** desde el 30/11 a la madrugada hubo 37 deploys de MaestrIA, casi todos previews de las ramas de los agentes. A ≈ USD 0,015–0,03 cada uno, son **menos de USD 1**. Como los agentes ya terminaron, no hay más builds en curso.
- **PR #208** (Ignored Build Step): mergeable y sin conflicto con la #224. Con ella, las ramas de los agentes dejan de construir previews, salvo que el commit diga `[preview]`.

---

## Paso 1 · Mergear el ahorro de Vercel primero (2 min)
🔗 https://github.com/Malejo01/maestria/pull/208 → **Merge pull request** → **Confirm merge**

## Paso 2 · Migraciones en producción, en orden (5 min)
Cada una pide el id del proyecto: `noisy-smoke-23995229`. Si alguna falla, no sigas y pasame el error.
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
git fetch origin
git checkout cadena-ah-al/integracion
git pull
npx tsx scripts/run-migration-054.ts
```
```powershell
npx tsx scripts/run-migration-055.ts
```
```powershell
npx tsx scripts/run-migration-056.ts
```
```powershell
npx tsx scripts/run-migration-057.ts
```

## Paso 3 · Mergear la cadena (5 min)
🔗 https://github.com/Malejo01/maestria/pull/224 → **Merge pull request** → **Confirm merge**

Después cerrá las PR intermedias, que entraron con la #224:
```powershell
cd "C:\Programacion\Math Malejo\MalejoMath"
foreach ($n in 200..223) { if ($n -ne 208) { gh pr close $n --repo Malejo01/maestria --comment "Entró con #224" 2>$null } }
gh pr list --repo Malejo01/maestria --state open
git checkout main
git pull
git status -s
```

## Paso 4 · Verificar (5 min)
- 🔗 https://vercel.com/lizarraga-mauros-projects/v0-malejo-math-app/deployments → el deploy de la #224 en **Ready**.
- 🔗 https://maestria-edu.vercel.app/sign-in → aparece **«Entrar con mi email»** debajo de Google.
- 🔗 https://maestria-edu.vercel.app → **«Probá cómo es»** (la muestra para visitantes).
- Avisame y reviso migraciones y errores.

---

## Lo que queda apagado o pendiente de tu decisión (no bloquea)
| Qué | Estado | Qué decidir |
|---|---|---|
| **Mails al docente** (AI) | Apagados (`MAESTRIA_MAILS_ACTIVOS` sin cargar) | Aprobar los 5 textos en `docs/informes/tanda-ai-2026-11-30.md`. Después, `MAESTRIA_MAILS_ACTIVOS=1` en Vercel, probando primero con tu cuenta |
| **Respaldo con Claude** (AH3) | Se activa solo, porque `ANTHROPIC_API_KEY` ya está en Vercel | Si Gemini falla, responde Claude Haiku con el crédito promocional. Después del 4/12, sin crédito, vuelve al error de siempre. Para apagarlo: `MAESTRIA_MODELO_RESPALDO=ninguno` |
| **Muestra para visitantes** (AG8) | Prendida con las 15 preguntas que escribió el equipo | Revisarlas en `docs/informes/tanda-ag-2026-11-29.md` |
| **Pistas** (AJ4) | Mejoraron (las que mandaban a material inexistente pasaron de 26 a 0), pero las de verdadero/falso y recuerdo siguen regalando por rodeo | Elegir (a), (b) o (c) en el informe de AJ |
| **Devoluciones** (AJ4) | Con Gemini, el 18 % tiene contenido falso; con Claude Haiku, el 6 % | Decidir `MAESTRIA_MODELO_EXPLICAR_ERROR=anthropic/claude-haiku-5-5` (cuesta más; ver informe) |
| **`topic_mastery`** (AL5) | Propuesta escrita, nada ejecutado | El lead recomienda borrarla |
| **Prueba de humo en el CI** (AL4) | Bloqueada | Necesita una branch de Neon anonimizada como secreto `DATABASE_URL_STAGING_CI` |
| **Rendimiento con sesión** (AL3) | Las pantallas con sesión tardan 7–8 s en celular | Es lo primero de «Lo que sigue» en el roadmap |
