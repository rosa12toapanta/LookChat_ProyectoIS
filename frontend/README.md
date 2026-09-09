# LookChat — frontend interactivo

Aplicación social en React + Vite con Supabase Auth y un adaptador para las 15 tablas sociales existentes. **La migración `supabase/migrations/20260908_social.sql` fue aplicada al proyecto Supabase el 8 de septiembre de 2026 con autorización del propietario.** Se verificaron las funciones de lectura/escritura, datos privados, bucket privado y permisos. El envío y la verificación de SMS reales aún requieren una prueba de extremo a extremo.

## Ejecutar en VS Code

```bash
npm install
npm run dev
```

Abre la dirección que indique Vite (normalmente http://localhost:5173). Inicia sesión con tu cuenta de Supabase o usa **Entrar a la demostración** para explorar los perfiles ficticios. El registro presenta primero **Número de celular o correo electrónico**, seguido de contraseña, fecha de nacimiento, nombre completo, nombre de usuario y confirmación de contraseña. Para cuentas nuevas exige 8 caracteres y al menos 13 años; el login conserva compatibilidad con las contraseñas de cuentas anteriores.

```bash
npm run build   # genera dist para producción
npm run preview # revisa esa compilación
npm run lint    # revisión estática del frontend activo
npm test        # reglas de edad, privacidad y bloqueos
```

## Las 20 funciones del requerimiento

| Nº  | Requerimiento                        | Dónde probarlo                                                                                    |
| --- | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 1   | Registro de usuario                  | Registro con fecha de nacimiento y validaciones                                                   |
| 2   | Inicio de sesión                     | Correo o celular y contraseña de una cuenta de Supabase                                           |
| 3   | Edición de perfil                    | Configuración: nombre, usuario, biografía y avatar                                                |
| 4   | Publicaciones de foto, video y texto | Crear publicación: archivo opcional, texto, autor, ubicación y descripción accesible              |
| 5   | Comentarios                          | Cada publicación: agregar, ver y eliminar comentarios propios; el autor también puede moderarlos  |
| 6   | Reacciones                           | Corazón para dar/quitar Me gusta y actualizar contador                                            |
| 7   | Guardar publicaciones                | Marcador y sección Guardados, individual por cuenta                                               |
| 8   | Compartir publicaciones              | Enviar a una conversación o copiar enlace interno                                                 |
| 9   | Seguir usuarios                      | Perfiles y resultados; cuentas privadas generan solicitudes                                       |
| 10  | Dejar de seguir                      | Botón Siguiendo; una solicitud pendiente también se puede cancelar                                |
| 11  | Chats                                | Mensajes: destinatario, historial y envío persistente                                             |
| 12  | Notificaciones                       | Reacciones, comentarios, menciones, mensajes, seguimiento y solicitudes; marcar leídas            |
| 13  | Etiquetar usuarios                   | Escribir @usuario en una publicación; enlace al perfil y aviso                                    |
| 14  | Clasificar por hashtags              | Escribir #etiqueta; etiquetas enlazadas a resultados                                              |
| 15  | Bloquear usuarios                    | Perfil → Bloquear; desbloquear desde Configuración o perfil                                       |
| 16  | Reportar publicaciones               | Opciones de publicación → Reportar; evita duplicar reportes pendientes                            |
| 17  | Perfil privado/público               | Configuración → Cuenta privada; aceptar/rechazar solicitudes en Notificaciones                    |
| 18  | Búsqueda de usuario                  | Buscar por nombre o usuario                                                                       |
| 19  | Búsqueda por hashtag                 | Buscar #etiqueta o pulsarla desde una publicación                                                 |
| 20  | Panel de administración              | Perfil de prueba Administración: reportes, suspensión/reactivación y eliminación de publicaciones |

## Probar varias personas

En escritorio, pulsa tu usuario al pie de la barra lateral. En móvil, pulsa tu avatar superior. El selector, disponible solamente en la demostración, permite entrar como Santiago, Valentina, Mateo, Sofía, Nicolás o Administración. Una sesión real no permite cambiar a una identidad ficticia: primero hay que cerrar sesión.

- **Mensajes:** Santiago envía un mensaje a Valentina; cambia a Valentina y abre la conversación con Santiago.
- **Privacidad:** desde Santiago, pide seguir a Nicolás (cuenta privada); cambia a Nicolás y acepta en Notificaciones.
- **Reportes:** reporta contenido ajeno; cambia a Administración y abre Administración → Reportes para revisar y resolver.
- **Bloqueos:** bloquea a un perfil; su contenido y conversación dejan de aparecer, y se cancelan los seguimientos y solicitudes entre ambos.
- **Persistencia:** recarga y comprueba que permanecen las acciones. Cerrar sesión conserva los datos.

## Organización del código activo

- `src/App.jsx`: rutas protegidas, navegación y selector de perfiles de demostración.
- `src/frontend/Auth.jsx`: formulario de acceso y registro.
- `src/frontend/store.jsx`: proveedor de sesión, datos remotos, refresco y demostración aislada.
- `src/frontend/useStore.js`: contexto y hook separados para mantener estable la recarga de desarrollo.
- `src/frontend/datos.js`: usuarios, publicaciones y actividad inicial ficticia.
- `src/frontend/reglas.js`: cálculo de edad y permisos sociales, con pruebas independientes.
- `src/api/supabase.js`: cliente del proyecto existente; conserva `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
- `src/api/authService.js`: adaptador de autenticación, confirmación y actualización del perfil.
- `src/api/contact.js`: validación de correo y celulares internacionales.
- `src/frontend/AppearanceProvider.jsx`, `useAppearance.js` y `appearance.js`: preferencia de tema y sincronización con el sistema.
- `src/frontend/media.js`: lectura de archivos y control de tamaño y formatos.
- `src/frontend/Pages.jsx`: inicio, buscar/explorar/guardados, creación, detalle y perfil.
- `src/frontend/AccountPages.jsx`: chats, notificaciones, configuración y administración.
- `src/frontend/UI.jsx`: avatar, diálogos con control de foco, medios y tarjeta de publicación.
- `src/frontend/Icon.jsx`: iconos SVG propios, sin dependencias gráficas adicionales.
- `src/index.css` y `src/App.css`: diseño original.
- `src/appearance.css`: menú desplegable, controles de apariencia y modo oscuro sin cambiar la paleta del modo claro.
- `scripts/reglas.test.mjs`: pruebas de límites de edad, privacidad y bloqueo bidireccional.

Los métodos incluyen comentarios en español. Los componentes previos de `src/componentes`, `src/contextos`, `src/funciones`, `src/paginas` y sus estilos se conservaron para referencia: **no son la implementación que ejecuta App.jsx**.

## Criterios de interacción humano-computador aplicados

Jerarquía tipográfica consistente, navegación reconocible con ruta activa, etiquetas persistentes, foco visible, enlace para saltar al contenido, controles accesibles por teclado, diálogos con Escape y foco contenido, texto alternativo para imágenes, mensajes de éxito/error, estados vacíos explicativos, límites y validaciones antes de publicar, confirmación al eliminar/bloquear y acciones reversibles cuando corresponde. Se respeta la preferencia de movimiento reducido. El panel lateral se puede desplazar en ventanas de poca altura; en móvil se convierte en navegación inferior.

Estas medidas son una base de IHM implementada; una certificación de accesibilidad requeriría una auditoría específica y pruebas con usuarios.

## Apariencia y menú lateral

En **Configuración → Apariencia** puedes elegir Claro, Oscuro o Automático. Claro sigue siendo el valor inicial para conservar el diseño original. La preferencia se guarda en `lookchat.theme`, permanece al recargar y se aplica también al acceso y registro. Automático sigue el modo del equipo mientras la aplicación está abierta.

En escritorio, la barra lateral muestra iconos y despliega sus nombres al pasar el cursor o navegar con teclado. El contenido central no cambia de posición. El botón de tres puntos permite fijar el menú abierto; vuelve a pulsarlo para recuperar el despliegue automático. En móvil se conserva la navegación inferior.

## Supabase y futura API en Visual Studio Community

- Se conserva el proyecto y las variables de .env. Nunca usar service_role en el frontend.
- Ejecutar la migración preparada una sola vez en el SQL Editor después de aprobar sus cambios. Añade cumpleaños privados, texto alternativo, publicaciones compartidas por mensaje, operaciones transaccionales y el bucket privado lookchat-media.
- La migración sustituye el trigger de registro y restringe el acceso directo de anon/authenticated a las tablas sociales. La aplicación usa lc_snapshot y lc_mutate; las funciones verifican identidad, bloqueos, privacidad y roles en el servidor. Los componentes heredados que consultan tablas directamente deben migrarse antes de reutilizarlos.
- El registro por teléfono requiere configurar un proveedor Phone/SMS (p. ej. Twilio) en Supabase. El propietario habilitó Phone y reportó haber creado el servicio SMS. La entrega real del código todavía no está verificada.
- Las fechas nuevas se guardan en lc_datos_privados; correos y fechas ajenas no se devuelven en la API social. Las fechas antiguas válidas se recuperan desde Auth.
- Las cuentas reales no cargan ni suben la información ficticia del navegador. Los datos locales anteriores permanecen como referencia, sin migración automática a producción.
- El administrador se identifica por raw_app_meta_data.role gestionado en Supabase. No se concede ese rol desde el cliente ni se asigna automáticamente a ninguna cuenta.
- Imágenes/videos: máximo 2 MB; avatar: 500 KB. Se guardan en un bucket privado con URLs firmadas por cinco minutos. Un enlace ya emitido puede seguir funcionando hasta que caduque.
- La actividad se consulta cada cinco segundos con la pestaña visible y al recuperar foco. Este prototipo carga el conjunto visible completo; para grandes volúmenes hay que añadir paginación y suscripciones selectivas.
- Una escritura falla de forma explícita: no se muestra éxito ni se vacía el formulario antes de que Supabase confirme. No se modifica la BD remota desde las pruebas.
- Los archivos subidos antes de una operación fallida pueden quedar sin referencia en Storage; una tarea del futuro backend deberá limpiar esos archivos huérfanos.
- ASP.NET Core puede reemplazar socialService.js por endpoints manteniendo el contrato de datos. El hospedaje debe redirigir las rutas a index.html.

## Validación

`npm test` comprueba edad, permisos, archivos, contacto, tema, contratos SDK y la migración en PostgreSQL local (PGlite), incluyendo aislamiento, solicitudes, mensajes y moderación. `npm run lint` revisa el código activo y `npm run build` genera la compilación. La inspección visual abarca registro, menú lateral, configuración, persistencia del tema y móvil. No se probaron envíos reales de SMS ni se utilizaron las credenciales personales del propietario.
