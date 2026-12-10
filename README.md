# Lagree CRM

**CRM en vivo:** https://lagree-crm.vercel.app · sin login · **todos los datos son inventados**

## El negocio y el problema

Un estudio de Lagree con seis máquinas vende clases con bonos (5, 10 o 20 clases) y, en el mismo local, café de especialidad. Sus datos nacen en tres sitios que no se hablan: la **app de reservas** conoce a cada alumna por su email y su móvil, la **caja de la cafetería** solo por el móvil que da para sumar puntos, y el **formulario de clase de prueba** por un email y un usuario de Instagram. Hoy el estudio no sabe que quien pide un matcha cada mañana es la misma persona que reserva la clase de las 8, así que la cuenta dos o tres veces y cree tener más clientes de los que tiene. No puede saber quién probó una clase y no volvió, qué clientes de la cafetería nunca han subido a una máquina, a quién se le acaba el bono o cuánto vale de verdad una alumna sumando clases y café. Sin esas respuestas, cada acción comercial es un descuento a ciegas.

Este CRM junta las tres fuentes en **una ficha por persona**, con su consentimiento, y permite construir audiencias que se recalculan solas.

## Cómo está hecho, en una imagen

```mermaid
flowchart LR
  A[App de reservas<br/>email + móvil] --> R
  B[Caja cafetería<br/>solo móvil] --> R
  C[Formulario de prueba<br/>email + Instagram] --> R
  R{{Regla de identidad<br/>6 pasadas}} --> P[(Una ficha por persona<br/>contact_id propio)]
  P --> I[Todo lo que hizo<br/>clases · bonos · cafés · prueba]
  P --> S[Segmentos como reglas<br/>siempre con consentimiento]
```

Modelo completo: [docs/modelo-de-datos.md](docs/modelo-de-datos.md)

## La regla de identidad, en cinco líneas

1. **Mismo email y mismo móvil** (o a una de las dos filas le falta el móvil) → es la misma persona.
2. **Mismo móvil** y a una de las dos le falta el email (la caja no lo recoge) → misma persona.
3. **Mismo móvil con emails distintos** → misma persona, pero queda marcada: un móvil casi nunca se comparte.
4. **Mismo email con móviles distintos** → **no se fusiona**, va a revisión: las parejas y las familias comparten email.
5. **Solo coincide el nombre** → **no se fusiona**, va a revisión: los nombres se repiten. Si no coincide nada, es una persona nueva.

Resultado sobre los datos: de 5.649 filas de origen, **3.262** se unieron por email, **903** por móvil, **1.019** por móvil con otro email (10 personas), **8** fueron a revisión por email compartido, **10** por nombre, **187** crearon una persona nueva y **260** no se pueden atribuir a nadie (tickets de café sin móvil).

Comparado con la verdad de referencia de los datos inventados: **0 fusiones erróneas** (nunca junta a dos personas distintas).

## Los seis números de calidad (en vivo en la portada)

| Número | Valor | Qué significa para el negocio |
|---|---|---|
| Contactos con email utilizable | 145 de 205 (70,7 %) | Techo de cualquier campaña por email |
| Contactos con consentimiento | 110 de 205 (53,7 %) | El techo legal real |
| Duplicados unificados | 74 de 279 (26,5 %) | Sumando lo que cada sistema cree que son sus clientes salen 279; son 205 personas |
| Filas de origen sin resolver | 260 de 5.649 (4,6 %) | Compras de café que no se pueden atribuir a nadie |
| Sin actividad en 24 meses | 12 de 205 (5,9 %) | Base caducada |
| Sin ningún canal utilizable | 95 de 205 (46,3 %) | Se guardan, pero no se puede hablar con ellos |

**La decisión que sale de aquí:** casi la mitad de la base no es contactable, y son sobre todo clientes de la cafetería que dan el móvil para sumar puntos pero nunca han dado permiso para recibir mensajes. Pedir el consentimiento en la caja a cambio de algo concreto (por ejemplo, el quinto café gratis) es la acción con más retorno.

## Qué hace el CRM (pantallas)

- **Contactos:** buscar, filtrar por etapa y ver el consentimiento de cada persona.
- **Ficha de contacto:** sus datos, sus bonos, todo lo que hizo en las tres fuentes en una sola línea de tiempo y, sobre todo, **cómo la conocía cada sistema y qué regla la unió**.
- **Segmentos:** audiencias definidas como reglas, con recuento en vivo; se guardan como definición, no como lista, y se exportan en CSV con lo mínimo.
- **Revisión:** los casos dudosos de las pasadas 4 y 5, para que decida una persona.
- **Calidad de datos** y **Carga de datos.**

Plan de activación (dos segmentos y un disparador con grupo de control): [docs/plan-de-activacion.md](docs/plan-de-activacion.md)

## Qué construiría después

1. Pedir el consentimiento en la caja y medir cuántos clientes de cafetería pasan a ser contactables.
2. Conectar la herramienta de envío para cerrar el circuito: enviar, registrar quién abrió y suprimir a quien no responde.
3. Un registro de cambios de consentimiento (quién lo dio, cuándo y cómo), además del estado actual.

## Para reproducirlo

1. En Supabase, ejecutar `supabase/schema.sql`, `supabase/functions.sql` y `supabase/grants.sql`.
2. En Vercel, definir `SUPABASE_URL` y `SUPABASE_SECRET_KEY` (nunca se suben al repositorio).
3. En la web, **Carga de datos** → *Cargar datos* → *Ejecutar resolución*. Ambos pasos se pueden repetir sin duplicar nada.

Los datos se generan con `scripts/generate_data.py` (semilla fija, siempre los mismos). La lista exacta de defectos inyectados está en [data/ground_truth/GROUND_TRUTH.md](data/ground_truth/GROUND_TRUTH.md) y `scripts/verify_resolution.sql` comprueba la regla contra ella.

**Stack:** Next.js + TypeScript + Tailwind en Vercel; Postgres en Supabase. La lógica de identidad, métricas y segmentos vive en SQL para que cada número tenga su consulta.

**Uso de IA:** construido con Claude (Anthropic) como asistente de código y de redacción. Qué hizo, qué hizo mal y qué decidí yo: [docs/log-ia.md](docs/log-ia.md).
