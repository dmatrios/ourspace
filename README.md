# Our Space

Aplicación privada para dos personas. La primera entrega integra cuentas, vinculación por invitación, tareas personales y compartidas y una habitación 3D. Las tareas incluyen prioridad, fecha límite y requisitos, y se pueden editar desde el backlog. La casa muestra el progreso de las tareas compartidas y permite personalizar el avatar.

Al entrar, **Inicio** resume las tareas de hoy y mañana, el avance de metas y el estado de la casa, con accesos a cada pantalla. El menú hamburguesa abre las secciones en móvil y escritorio. La casa, las tareas y las herramientas conservan pantallas propias.

## Desarrollo

Con Node.js 24 y npm:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Configura la URL y la clave **publicable** del proyecto Supabase en `.env.local`. Si no están configuradas, la app muestra el estado de configuración pendiente. En el entorno en la nube puede usarse `npm ci --cache /tmp/ourspace-npm` si el caché predeterminado de npm no es escribible.

En **Más → Apariencia** puedes elegir Lavanda, Océano o Rosa, o definir una paleta propia para fondo, superficies, texto, bordes, acento y estados de éxito, atención y alerta. La paleta se guarda en el navegador y ajusta el contraste del texto sobre el color de acento. Los componentes compartidos de campos, etiquetas y selectores consumen tokens `--os-*` para extender el estilo sin repetir colores en cada pantalla. Los estados de los selectores y sus opciones también usan la paleta elegida.

**Compras** permite planificar listas personales y de pareja por quincena o mes. El presupuesto es ajustable; la sugerencia usa ingresos y gastos ya registrados en el período. Confirmar una compra crea un gasto vinculado una sola vez. La migración `20261210000100_shopping_plans.sql` se aplicó al proyecto OurSpace vinculado mediante `supabase db query --linked --file` el 09/12/2026 y se comprobó RLS y el permiso de ejecución autenticado. Esa aplicación directa no registra la versión en `supabase_migrations.schema_migrations`: reconciliar el historial antes de ejecutar `supabase db push`, sin volver a aplicar las tablas.

Para usar cuentas y persistencia, aplica las migraciones en orden. La migración `20261126000100_open_email_registration.sql` desactiva el filtro de correos de la migración inicial y permite registrarse con cualquier correo. Mantén habilitados el registro por correo y **Confirm email** en Supabase Auth. Al registrarse, Our Space solicita un enlace de confirmación que vuelve al origen de la app; configura la URL de producción y `http://localhost:3000` en Site URL y Redirect URLs.

El SMTP predeterminado de Supabase solo entrega a miembros del equipo de la organización y limita los envíos. Para confirmar correos personales externos, configura un proveedor SMTP en Authentication. No desactives la confirmación para evitar este requisito: eso marcaría como verificados correos que no se han comprobado.

## Casa animada

Puedes tocar el suelo para mover al avatar. En escritorio también puedes usar las flechas del teclado y los botones de dirección; en móvil no se muestran las flechas. La apariencia del avatar se guarda por cuenta. La opción de movimiento reducido del teléfono también se aplica a la casa.

La decoración compartida (Bosque, Atardecer o Noche) se guarda en Supabase con una revisión para evitar sobrescribir cambios de la otra persona. Para habilitarla en una instalación con la primera migración aplicada, aplica `20261121000200_room_style.sql`. Mientras tanto, la casa funciona con la decoración Bosque.

En **Decora su casa**, ambos integrantes pueden colocar, mover o quitar muebles. Se puede seleccionar un objeto y tocar el suelo para situarlo, o usar las flechas de la pantalla. La disposición se guarda con revisión para avisar si la otra persona editó a la vez. Sofá, escritorio y plantas están disponibles desde el inicio; la silla, lámpara, estantería y flores se desbloquean por tareas compartidas completadas y días activos. Los desbloqueos obtenidos se conservan aunque una tarea se vuelva a abrir. Aplica `20261128000700_room_furniture.sql` para habilitar el catálogo compartido.

Cuando ambos integrantes abren la casa, ven los dos avatares y sus movimientos en vivo. La migración `20261127000500_live_room_presence.sql` autoriza un canal privado de Supabase Realtime únicamente para integrantes de una casa vinculada. Cada persona debe iniciar sesión y abrir la casa en su navegador para aparecer en ella; el movimiento no queda guardado como historial. Si el canal falla, el botón **Reconectar** crea una sesión nueva. Los gestos de abrazo, beso, tomarse de la mano y chipotle chillón se transmiten por el mismo canal y son temporales.

## Bienvenida de pareja

Después de vincularse, cada integrante puede compartir su nombre, sus intereses y sus metas a corto y largo plazo. La fecha de inicio es compartida. Los campos se pueden editar desde **Su historia**. Aplica `20261121000300_couple_onboarding.sql` después de las migraciones anteriores para habilitar este flujo.

## Desvinculación

Cualquiera de las dos personas puede abandonar la casa. Conserva sus tareas privadas y pierde acceso a la casa y sus tareas compartidas. Quien permanece puede conservar la casa con su historial o descargar un archivo JSON y confirmar el borrado de la casa y de sus datos compartidos, incluida la bienvenida. La casa conservada queda para uso individual.

La interfaz actualiza los datos periódicamente mientras la página está visible y también al recuperar el foco. El chat mantiene su actualización en vivo y su consulta de respaldo. Las operaciones de acceso se autorizan directamente en PostgreSQL.

## Gastos

En **Gastos** se pueden registrar y editar importes en PEN. El formulario pide concepto, importe y tipo; fecha y categoría quedan en opciones. Los gastos personales sólo los ve su titular; los compartidos se ven en la casa y permiten indicar cuál cuenta pagó. El historial se muestra como tabla con una columna **Pagó**. La migración `20261127000400_expenses.sql` añade estas tablas y permisos. Los totales personales y compartidos se calculan por separado.

## Metas compartidas

En **Metas**, los dos integrantes pueden crear objetivos con una cantidad y una unidad (por ejemplo, soles ahorrados o paseos hechos), fecha deseada y pasos acordados. Cada persona puede anotar avances de uno en uno o editar el valor exacto. Cada meta muestra su porcentaje y la casa muestra el promedio: el jardín de metas crece conforme avanzan. Completar una meta desbloquea la lámpara; completar tres también puede desbloquear las flores. Los desbloqueos obtenidos se conservan. Las ideas personales escritas en la bienvenida permanecen en **Su historia** y no se convierten automáticamente en metas compartidas.

La migración `20261129000200_shared_goals.sql` guarda las metas con permisos para los miembros de la casa y revisión para evitar sobrescrituras. Las metas se incluyen en la copia de la casa al separarse y se eliminan junto con la casa si se confirma su borrado.

## Trabajo de reparto

En **Reparto**, cada integrante puede activar su propio rol de repartidor. Al activarlo se crean la plataforma PedidosYa y categorías iniciales, y se desbloquea la skin original **Repartidor Peya** en la casa. El rol, las jornadas y las finanzas de trabajo pertenecen a esa cuenta; la pareja ve el avatar elegido en la casa compartida y sólo puede anotar movimientos si se le concede permiso. Desactivar el rol conserva los registros y devuelve la ropa del avatar a la opción básica.

El módulo guía los primeros pasos y permite registrar plataformas y límite de efectivo, bicicleta/moto/carro y odómetro, jornadas con pausas y corrección de horarios, cobros por efectivo/Yape/Plin/tarjeta, ingresos diarios o por jornada con historial de ediciones, gastos, categorías, recurrencias confirmadas, combustible y arqueo. Los accesos rápidos de ingreso y gasto permiten elegir Personal, Pareja o Reparto; una jornada real activa o pausada se preselecciona, y los gastos de Reparto también pueden quedar sin jornada. Cobros de clientes siguen separados de la ganancia informada por la plataforma. Al finalizar una jornada se puede registrar su ganancia, asociar cobros de ese horario y revisar sus movimientos. El RUC personal de 11 dígitos se configura en Ajustes y se puede aplicar a cada gasto; el gasto conserva el número usado. Los reportes por día, semana y mes separan cobros de ingresos, muestran meta semanal, productividad, resultado operativo y saldo tras todos los gastos, y descargan un PDF. El cierre semanal va de lunes a domingo en Lima: cada total confirmado reemplaza el registro previo de ese día y deja un historial del ajuste. Una diferencia sin explicación queda por verificar; el cierre no descuenta pagos ni adelantos. Los borradores de cobros y gastos se guardan sólo al pulsar **Guardar borrador** en ese navegador y caducan a los siete días.

Aplica `20261209142502_courier_weekly_close.sql` para guardar confirmaciones diarias, estados de revisión e historial de ajustes. La migración crea políticas de lectura por titular y limita la confirmación a una función autenticada. `20261209180000_courier_screenshot_close_imports.sql` agrega la importación de Actividad y Balance con RLS, huella anti duplicados y operaciones autenticadas. La captura se procesa en el navegador y nunca se guarda; sólo se persisten los importes que confirmas. El motor OCR y el modelo de español se descargan cuando se inicia una lectura; después Tesseract procesa la imagen en el dispositivo. Si no logra leer un importe, puedes escribirlo manualmente. El balance semanal queda pendiente hasta que confirmes que ya aparece el ajuste del domingo.

Con la pareja vinculada, quien reparte puede activar **Registro asistido por mi pareja** en Reparto → Ajustes. La otra persona podrá anotar cobros y gastos de trabajo durante una jornada activa desde **Registrar para mi pareja**. El permiso se puede retirar en cualquier momento; la otra persona no obtiene acceso a los reportes, la configuración ni el cierre de jornada. Cada movimiento conserva quién lo registró.

Aplica las migraciones de `supabase/migrations/` en orden, incluida `20261129000100_rinde_ruc.sql` para el RUC de reparto. La cuenta se puede borrar desde **Mi cuenta** después de resolver las dependencias de una casa o gastos compartidos. El enlace de recuperación de contraseña usa el origen de la app como destino; comprueba que ese origen esté autorizado en Supabase Auth.

## Te extraño

Con la pareja vinculada, el botón **Te extraño** deja un aviso privado en la bandeja de la otra persona. Se pueden marcar los avisos como leídos. El servidor admite un envío por persona cada quince minutos para evitar repeticiones accidentales. La migración `20261128000600_miss_you_signals.sql` guarda los avisos y cierra el acceso al desvincularse.

Si la otra persona activa **Avisos del navegador**, la app muestra una notificación del sistema al recibir un mensaje nuevo mientras la página sigue abierta. Si cierra completamente la app, el aviso permanece en la bandeja para su próxima visita; esta versión aún no envía push en segundo plano.

## Calendario privado, listas y recordatorios

**Mi calendario** permite registrar fechas del ciclo, duración habitual y notas. Muestra los días anotados y una fecha aproximada del siguiente inicio. Es opcional, privado de la cuenta y no sustituye consejo médico. La pareja no tiene permiso de lectura ni escritura. **Antojos y wishlist** son listas compartidas de la casa; la wishlist acepta enlaces HTTPS y fotos JPG, PNG o WebP de hasta 5 MB, guardadas en un bucket privado. Al exportar una casa separada, la copia JSON incorpora las listas y los datos de las fotos.

**Recordatorios** guarda hábitos personales por hora y días de la semana en horario de Lima. Tiene un acceso rápido para Duolingo a las 20:00. Los avisos aparecen dentro de la app y opcionalmente en el navegador mientras Our Space está abierto. Todavía no hay entrega push cuando la app está cerrada. Aplica `20261130000100_life_lists.sql` y `20261130000200_personal_reminders.sql` para habilitar estas pantallas.

## Chat de pareja

En **Chat**, los integrantes vinculados pueden conversar desde sus cuentas. Los mensajes quedan guardados en la casa y aparecen en vivo cuando ambas pantallas están conectadas; si el canal en vivo falla, la app consulta el historial cada pocos segundos. Se pueden cargar mensajes anteriores en bloques de 100. Al desvincularse, quien sale pierde acceso al chat; quien conserva la casa mantiene el historial y puede incluirlo en su copia. La migración `20261129000300_couple_chat.sql` añade los mensajes, permisos y canal privado. Esta versión no envía notificaciones push de chat cuando la app está cerrada.

## Agenda nativa

En **Más → Mi planificador** puedes organizar bloques personales o compartidos en vistas de mes, semana y día. Semana y día tienen una cuadrícula por horas: tocar una franja abre la creación de un bloque en ese horario; los eventos simultáneos aparecen lado a lado y las actividades sin hora quedan aparte. En móvil, la semana se desplaza horizontalmente. Cada bloque tiene inicio, fin, categoría opcional y repetición diaria, semanal o mensual. Las categorías admiten nombres y colores propios; las plantillas permiten reutilizar horarios sin crear una actividad hasta elegir una fecha. Antes de guardar, la app avisa si el bloque se cruza con otro durante los próximos doce meses. Al editar una repetición se modifica toda la serie. Los bloques no cambian automáticamente el estado de tareas ni inician jornadas de reparto.

El selector **Personal / Pareja / Reparto** muestra tareas y turnos de sus registros originales, sin copiarlos a `planner_entries`. Al tocar una tarea se abre su detalle; un turno previsto lleva al calendario de Reparto y una jornada real a su panel. Los turnos agendados y los intervalos reales aparecen como elementos distintos, incluso cuando cruzan la medianoche de Lima. Un turno previsto por sí solo sigue sin contar tiempo trabajado.

La migración incremental `20261211064623_planner_base.sql` se aplicó al proyecto OurSpace el 11/12/2026 con `supabase db query --remote --file`. Se verificaron las dos tablas, RLS, cuatro políticas por tabla, ausencia de lectura anónima y bloqueo de actualización del propietario. La aplicación directa no registra esta versión en `supabase_migrations.schema_migrations`; reconciliar el historial antes de usar `db push`, sin repetir el SQL.

## Planificación financiera

En **Más → Mis finanzas** puedes preparar ingresos fijos o variables y gastos u obligaciones de una vez, semanales o mensuales. El resumen compara lo previsto con los movimientos reales sin convertir una previsión en dinero disponible. El selector Personal, Pareja y Reparto mantiene los importes separados; en Reparto se usan las ganancias confirmadas por día cuando existen, y los cobros no se suman como ingreso extra. Los límites diarios, semanales y mensuales muestran el gasto registrado y un aviso al porcentaje elegido.

La migración incremental `20261211154914_financial_planning.sql` se aplicó al proyecto OurSpace el 11/12/2026 mediante `supabase db query --remote --file`. Se verificaron `finance_plans` y `finance_budgets` con RLS, cuatro políticas cada una, sin lectura anónima ni edición de `owner_id`. La aplicación directa no registra la versión en `supabase_migrations.schema_migrations`; reconciliar el historial antes de usar `db push`, sin repetir el SQL. Un pago previsto permanece pendiente de confirmación: los pagos reales se registran en Movimientos o Reparto. La vinculación explícita de un pago a una obligación queda para la gestión de cuotas.

## Deudas y fondos

En **Más → Deudas y fondos** puedes registrar cuotas personales o compartidas, ver cuánto queda pendiente, consultar vencimientos y vincular pagos a gastos ya registrados. Un vínculo de pago no crea otro gasto, y quitar el vínculo conserva el movimiento original. Un gasto sólo puede vincularse a una deuda y debe pertenecer al mismo ámbito. Los pagos parciales reducen el saldo pendiente sin marcar una cuota incompleta como cubierta.

Los fondos son apartados virtuales con meta e historial de aportes y liberaciones. No modifican el balance real ni comprueban el saldo bancario. El servidor impide liberar más de lo apartado. La migración `20261211160530_debts_and_funds.sql` se aplicó al proyecto OurSpace el 11/12/2026 mediante `supabase db query --remote --file`, después de la migración financiera. Se verificaron RLS y políticas en las cuatro tablas, ausencia de lectura anónima, protección de `owner_id` y el trigger del saldo. Esta aplicación directa tampoco registra la versión en `supabase_migrations.schema_migrations`; reconciliar el historial antes de usar `db push`, sin repetir el SQL.

En **Más → Cuánto necesito generar**, el plan mensual combina gastos previstos, cuotas pendientes, reserva y ahorro; descuenta ingresos previstos y el saldo que la persona asigna manualmente. Los planes de gasto vinculados a una deuda se cuentan una sola vez. Para Reparto muestra lo generado neto, la meta restante y una estimación de horas basada en el historial efectivo o en un valor configurable. La migración `20261212062852_monthly_income_targets.sql` se aplicó al proyecto OurSpace el 12/12/2026 con `supabase db query --remote --file`. Se verificaron RLS, cuatro políticas, lectura autenticada y ausencia de lectura anónima. La aplicación directa no registra esta versión en `supabase_migrations.schema_migrations`; reconciliar el historial antes de usar `db push`, sin repetir el SQL.

En **Más → Mi agenda** puedes recorrer los días o abrir el mes, tocar una hora para crear una actividad y asignarle inicio y fin. Las actividades sin hora aparecen por separado; las personales y las de pareja conservan sus permisos actuales. Esta agenda funciona dentro de OurSpace aunque no conectes Google. La migración `20261211013212_scheduled_task_time_range.sql` se aplicó al proyecto vinculado el 10/12/2026 mediante `supabase db query --linked --file`. Se verificaron columna, permisos autenticados y regla de intervalo. Esa aplicación no registra la versión en el historial de migraciones; reconciliarlo antes de usar `db push` y no volver a aplicar el SQL.

## Google Calendar

La conexión de Calendar es individual. En Google Cloud, habilita **Google Calendar API**, configura la pantalla de consentimiento OAuth y crea un cliente OAuth de tipo **Aplicación web**. Añade `http://localhost:3000` y `https://ourspace-amber.vercel.app` como orígenes JavaScript autorizados. Si la app OAuth está en modo de prueba, añade las dos cuentas como usuarios de prueba. Copia el ID público del cliente a `NEXT_PUBLIC_GOOGLE_CLIENT_ID` en `.env.local` y en las variables de entorno de Vercel; reinicia el servidor local y redespliega producción.

Cada persona pulsa **Conectar mi Google Calendar** en la pantalla Google Calendar. Our Space solicita permiso para los eventos de calendarios propios y sincroniza las tareas pendientes que tienen fecha en el calendario principal de esa persona: usa la hora indicada al agendar o las 9:00 a. m. de Lima si no se indicó una, con recordatorio emergente 30 minutos antes. Los cambios se sincronizan mientras la app está abierta y conectada. El acceso temporal vive solo en la memoria del navegador; al volver en otra sesión hay que reconectar. **Revocar acceso** elimina la autorización de Google, pero conserva los eventos que ya se crearon.

En **Reparto → Calendario**, cada turno también puede sincronizarse de forma opcional, con una anticipación elegida para su aviso. Our Space guarda el ID del evento asociado a cada turno; al reprogramar o cancelar, modifica únicamente ese evento. La conexión de Google se comparte entre tareas y turnos mientras la sesión de la app permanece abierta. Si falta o caduca, conserva el turno y muestra **Pendiente de sincronizar** hasta volver a conectar. Un evento agendado nunca inicia ni finaliza la jornada real.

Mientras falta configurar OAuth, Tareas ofrece un archivo `.ics` con las tareas pendientes fechadas para importarlo manualmente en Google Calendar. El archivo incluye una alarma de 30 minutos; revisa los avisos después de importarlo. Una nueva descarga no actualiza automáticamente eventos importados antes.

Consulta la [configuración oficial de OAuth web](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid) y la [API de eventos de Calendar](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert).

## Verificación

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Las pruebas con PostgreSQL embebido (PGlite) usan identidades Auth simuladas. Cubren la expiración y consumo de invitaciones, la aprobación del propietario, el aislamiento de tareas y las dos salidas tras desvincularse. La confirmación por correo y la instalación en Android y iPhone requieren una prueba con Supabase y dispositivos reales.

## Correcciones UX antes de conectar Calendar (09/12/2026)

Ver [correcciones y validación](docs/correcciones-ux-google-2026-12-09.md). `/preview/ui` permite revisar los controles comunes sin consultar ni guardar datos privados. La agenda de tareas por día está en Tareas → Agenda por día; Mi calendario privado mantiene sus datos separados.

Las migraciones `20261209184958_expense_category_management.sql` y `20261209230553_task_insert_status_permission.sql` se aplicaron y verificaron en OurSpace mediante SQL de Management API. No repetirlas: reconciliar el historial de migraciones antes de usar `db push`.
