# Modelo de datos

## Qué es un cliente aquí

**Una persona.** La misma persona puede ser alumna, clienta de la cafetería o alguien que pidió una clase de prueba; las tres cosas viven en la misma tabla y se distinguen por su **etapa**, no por estar en tablas separadas:

| Etapa | Cuándo |
|---|---|
| `lead` | Pidió la clase de prueba y no ha comprado ningún bono |
| `cafe_only` | Solo consume en la cafetería |
| `active_pack` | Tiene un bono en vigor con clases |
| `lapsed` | Compró bonos, pero ninguno sigue en vigor |

La etapa se **calcula** a partir de lo que hizo la persona; nadie la escribe a mano.

## Diagrama

```mermaid
erDiagram
  source_bookings ||--o| contact_source_link : "se resuelve en"
  source_packs    ||--o| contact_source_link : "se resuelve en"
  source_cafe     ||--o| contact_source_link : "se resuelve en"
  source_trial    ||--o| contact_source_link : "se resuelve en"
  contact ||--o{ contact_source_link : "tiene"
  contact ||--o{ interaction : "hizo"
  contact ||--o{ pack : "compró"
  contact |o--o{ contact : "merged_into (identificador muerto -> superviviente)"
  contact ||--o{ review_queue : "posible duplicado"
  segment }o..o{ contact : "regla que se evalúa en vivo"

  contact {
    bigint contact_id PK "lo genera el CRM, nunca cambia"
    text email_norm "atributo para encontrar, NO clave"
    text phone_norm "atributo para encontrar, NO clave"
    text lifecycle_stage "calculada"
    bool consent_email
    bool consent_whatsapp
    text consent_source
    date consent_date
    bigint merged_into FK
  }
  contact_source_link {
    bigint link_id PK
    bigint contact_id FK
    text source_name "UNIQUE con source_row_id"
    text source_row_id
    text match_method "qué pasada lo unió"
    numeric match_score
    bool flagged
  }
  interaction {
    bigint interaction_id PK
    bigint contact_id FK
    timestamptz occurred_at
    text type
    numeric amount_eur
    text source_name
    text source_row_id
  }
  pack {
    bigint pack_id PK
    bigint contact_id FK
    text source_purchase_id UK
    int classes_included
    date expires_at
  }
  source_bookings { text booking_id PK }
  source_packs { text purchase_id PK }
  source_cafe { text ticket_id PK }
  source_trial { text request_id PK }
```

## Las tablas

**Fuentes en bruto (una por sistema, tal como llegan, nunca se limpian):**

| Tabla | Una fila es | Cómo identifica a la persona |
|---|---|---|
| `source_bookings` | Una reserva de clase (app) | email + móvil |
| `source_packs` | Una compra de bono (app) | email + móvil, y la casilla de consentimiento |
| `source_cafe` | Un ticket de caja | **solo el móvil, y a veces ninguno** |
| `source_trial` | Una solicitud de clase de prueba | email + Instagram (móvil a veces), y la casilla de consentimiento |

Todo se guarda como texto, con sus formatos mezclados (cuatro formatos de fecha, seis de móvil). La limpieza se hace **al leer**, en funciones que devuelven vacío si un valor no se puede usar en lugar de adivinarlo. Así siempre se puede enseñar lo que llegó.

**Núcleo:**

| Tabla | Una fila es |
|---|---|
| `contact` | Una persona, con su identificador propio |
| `contact_source_link` | Una fila de origen asignada a una persona, con la pasada que lo decidió |
| `interaction` | Algo que hizo: clase, no-show, cancelación, bono, café, prueba |
| `review_queue` | Un posible duplicado que **no** se fusionó |
| `segment` | Una audiencia guardada como **regla** (JSON), no como lista |

**Capa del negocio:** `pack`, cada bono con su caducidad. Las clases que quedan **no se guardan**: se calculan (incluidas − asistidas o no-show).

## Cómo se relacionan (en voz alta)

- Una persona tiene muchas interacciones; cada interacción es de una sola persona.
- Una persona tiene muchos enlaces de origen; cada fila de origen se asigna **como mucho a una** persona (`UNIQUE (source_name, source_row_id)`, que además impide duplicar si la resolución se ejecuta dos veces).
- Las tablas de origen **nunca apuntan directamente a una persona**: pasan siempre por `contact_source_link`, porque decidir que dos filas son la misma persona es una decisión, y las decisiones se registran.
- Una fila de origen sin email, sin móvil y sin nombre (un ticket de café anónimo) no se asigna a nadie y se cuenta.

## El identificador

`contact_id` lo genera el CRM al ver a la persona por primera vez. No pertenece a ningún sistema de origen y no cambia nunca. **El email no es la clave** porque la gente lo cambia, dos personas lo comparten (en estos datos hay 8 parejas con el mismo email) y la caja de la cafetería ni siquiera lo tiene. El email y el móvil son **atributos para encontrar** a alguien; por eso `email_norm` no es único.

Cuando una persona revisa un caso y decide fusionar, sobrevive el contacto más antiguo y el otro **no se borra**: queda con `merged_into` apuntando al superviviente, y los enlaces movidos guardan en `merged_from` de dónde venían. Cualquier enlace al número viejo sigue funcionando (prueba: `/contacts/72` lleva al superviviente después de fusionar 69 y 72).

## La regla de identidad y sus recuentos

Las filas se recorren por fecha y cada una se procesa una sola vez, de la señal más fuerte a la más débil:

| Pasada | Regla | Decisión | Filas | Contactos |
|---|---|---|---|---|
| P1 | Mismo email y móvil compatible | Fusiona | 3.262 | 76 |
| P2 | Mismo móvil, a uno le falta el email | Fusiona | 903 | 94 |
| P3 | Mismo móvil, emails distintos | Fusiona y marca | 1.019 | 10 |
| P4 | Mismo email, móviles distintos | **No fusiona** → revisión | 8 | 8 |
| P5 | Solo coincide el nombre | **No fusiona** → revisión | 10 | 10 |
| P6 | Nada coincide | Persona nueva | 187 | 187 |
| — | Sin email, sin móvil y sin nombre | Sin resolver | 260 | — |

**Comprobación contra la verdad de referencia** (`scripts/verify_resolution.sql`): 191 personas reales → 205 contactos.

- **0 fusiones erróneas:** ningún contacto mezcla a dos personas reales.
- **12 personas quedan partidas, todas por decisión de diseño:** 7 pidieron la prueba con otro email y sin móvil (solo coincide el nombre: están en la cola de revisión, no se fusionan solas) y 5 dan otro móvil en la cafetería (no hay ningún dato que lo demuestre).
- Las 260 sin resolver son exactamente los 254 tickets anónimos y los 6 móviles mal tecleados que se inyectaron.

**Por qué P4 y P5 no fusionan:** entre los 10 casos de "solo coincide el nombre", 3 son personas distintas que se llaman igual. Una regla que fusionara por nombre habría juntado a desconocidos, y una fusión mal hecha destruye datos.

## Consentimiento

Solo cuenta la casilla marcada en la app o en el formulario. **El móvil que se da en la caja para sumar puntos no es consentimiento** para recibir publicidad (Ley 34/2002, LSSI, art. 21: las comunicaciones comerciales electrónicas exigen consentimiento previo y la AEPD no admite el tácito). El consentimiento desconocido cuenta como "no". Se aplica dentro de la base de datos, al final de cada segmento y de cada exportación, y no hay forma de quitarlo desde la interfaz.
