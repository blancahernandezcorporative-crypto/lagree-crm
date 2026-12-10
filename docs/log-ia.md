# Log de uso de IA

> **BORRADOR. Reescríbelo con tus palabras antes de entregar.** Los hechos son reales (pasaron en esta sesión), pero el log tiene que contar lo que tú viste y entendiste. Borra lo que no sepas explicar y añade lo que recuerdes. Este aviso también se borra.

**Herramienta:** Claude (Anthropic), en chat, como asistente de código, de SQL y de redacción. Escribió la mayor parte del código y de los documentos. Las decisiones de negocio y de identidad las tomé yo, y comprobé cada número contra la verdad de referencia.

## Lo que pedí y salió bien a la primera

- El esqueleto de la app (Next.js), el despliegue en Vercel y el esquema de tablas a partir del modelo del club de pádel del brief.
- Las funciones de normalización (email, móvil, nombre, fechas), con la condición de que devolvieran vacío en lugar de adivinar.
- El generador de datos inventados con defectos y la lista exacta de qué defectos metía y cuántos.

## Lo que hizo mal con total seguridad, y cómo se detectó

1. **La regla de "email igual → fusionar".** La guía proponía fusionar automáticamente cuando el email coincide, y el esquema de partida ponía el email como único. Cuando me preguntó si una pareja que reserva con el mismo email era una persona o dos, respondí que eran dos. Esa respuesta rompe la regla de la guía: habría juntado a las 8 parejas de mis datos. Cambiamos la regla (mismo email con móviles distintos va a revisión) y quitamos el `unique` del email.

2. **Los datos inventados no tenían el defecto que decían tener.** La IA dijo que había metido 10 personas con dos emails y el mismo móvil, pero al ejecutar la regla solo apareció 1. Se detectó al comparar el recuento con la lista de defectos:  casi todas dejaban de venir antes de cambiar de email, así que el defecto no llegaba a existir en los datos. Se corrigió el generador y ahora salen las 10.

3. **El esquema daba por hecho permisos que Supabase ya no da.** Al cargar los datos salió "permission denied for table source_bookings". Los proyectos nuevos de Supabase no dan permisos automáticos sobre las tablas creadas por SQL. Hubo que dárselos solo al rol del servidor (`supabase/grants.sql`) y a ningún rol público.

4. **La exportación sacaba más datos de los necesarios.** Al abrir el CSV vi que había filas con canal "email" que también llevaban el móvil. Ahora sale un solo canal por persona y solo su dirección.

5. **El nombre visible salía del primer sistema, no del más fiable.** En la lista de un segmento vi "Begona Sanchez Pastor", sin tildes: el CRM se quedaba con el nombre de la primera fila, que era el formulario de prueba, escrito en mayúsculas. Ahora manda el nombre de la app cuando existe. Si solo existe el del formulario, se queda como llegó: el CRM no se inventa tildes.

6. **Las métricas dependían del reloj.** La primera versión calculaba "bono en vigor" o "sin actividad" con la fecha real, así que, con datos fijos, cada día los bonos irían caducando solos y los segmentos se vaciarían antes de la corrección. Esto no lo vi yo: lo detectó la propia IA al revisar los segmentos. Ahora "hoy" es la fecha del último dato registrado (09/12/2026), y los números son reproducibles.

7. **El botón de reconstruir no tenía permiso para hacer lo que prometía.** Al pulsarlo salió "must be owner of sequence". Reiniciar los contadores de identificadores solo lo puede hacer el dueño de las tablas, y la web no lo es. La operación falló entera, así que no se perdió nada, y la función pasó a ejecutarse con los permisos de su creador, sin abrírsela a nadie más.

8. **El traductor de Chrome cambió el código.** Al copiar el SQL de una página que Chrome estaba traduciendo, se pegó "DEVUELVE texto" en lugar de "returns text" y la base de datos lo rechazó. Desde entonces copio siempre con el botón de GitHub, que copia el original.

## Lo que decidí o arreglé yo

- El negocio (estudio de Lagree con cafetería), quitar las suscripciones y dejar solo bonos, y cuáles son las tres fuentes.
- Que dar el móvil en la caja para sumar puntos **no** es consentimiento para recibir publicidad.
- Que una pareja con el mismo email son dos personas, y que dos móviles distintos sin ningún otro dato en común no se fusionan.
- La audiencia principal: quien probó una clase hace más de 14 días y no compró.
- Los casos de la cola de revisión: por ejemplo, fusioné a Eva Mora porque pidió la prueba 23 días antes de apuntarse en la app y la alumna no tenía prueba propia, y no fusioné a otros con el mismo nombre que ya tenían su propia prueba.
- (Error mío, no de la IA:) escribí mal el nombre de las dos variables en Vercel ("SUPBASE") y la web no conectaba. Lo encontramos leyendo el error.

## Algo que ahora entiendo y antes no

> Escríbelo tú. Ideas: por qué el email es un atributo y no un identificador; por qué la tabla de enlaces es lo que permite contestar "¿por qué son la misma persona?"; o que mi primera idea de audiencia (gente de renta alta en el barrio de Salamanca) era un público para anuncios, no una audiencia de CRM, porque un CRM solo puede hablar con quien ya está en su base y le ha dado permiso.
