# Pokédex Familiar v0.4 — reconocimiento local y dispositivo recordado

Sitio: https://mandalecuetegit.github.io/pokedex-familiar/

La PWA usa GitHub Pages (/docs), Google Apps Script para autenticar y gestionar las carpetas privadas de Drive, y PokéAPI para las fichas. El reconocimiento se ejecuta en el navegador con ONNX Runtime Web 1.20.1 y un modelo de 1.025 especies. No requiere clave, cuenta ni API de OpenAI. No hay costo por inferencia. Se requiere Internet para la primera descarga, las fichas, login y sincronización.

## Reconocimiento
- Modelo remoto fijado a un commit de Sutadasuto/pokedex_android: pokemon_classifier_1025.onnx (32.4 MB), tabla de clases correspondiente validada y alojada en docs/pokemon-labels.json.
- Referencias: https://github.com/Sutadasuto/pokedex_android y https://github.com/Sutadasuto/pokedex_project (proyecto de entrenamiento MIT, deriva del trabajo de BiernyVR). Se referencia el archivo público del autor; no se redistribuyen los pesos en este repositorio. Etiquetas: nombres e IDs de Pokédex. Pokémon y artwork son de sus titulares.
- Preprocesamiento RGB 224×224, normalización ImageNet, tensor NCHW; backend WASM de un hilo para compatibilidad con Pages. Cache local de pesos, si el navegador lo permite.
- Cuatro sugerencias, confirmación humana, búsqueda manual. El modelo cubre especies base, no todas las formas. Los scores no son probabilidades calibradas; la precisión en figuras, cartas, peluches y móviles requiere pruebas.
- Solo se envía el JPEG a Drive cuando el usuario guarda. La inferencia no transmite la foto a una API. La primera descarga requiere Internet y memoria; el navegador puede eliminar su caché.
- El código anterior de reconocimiento pago está desactivado en el frontend y retirado de Code.gs en GitHub; si hay una versión antigua de Apps Script desplegada, revocar la clave OpenAI y borrar OPENAI_API_KEY/OPENAI_MODEL en propiedades para impedir cualquier uso accidental. Para aplicar la eliminación del endpoint antiguo, copiar Code.gs actualizado y desplegar una nueva versión conservando la URL.

## Configuración
GitHub Settings → Pages → Deploy from a branch → main → /docs.
En Apps Script usar google-apps-script/Code.gs y propiedades ROOT_FOLDER_ID, FAMILY_PASSWORD (mínimo 16 caracteres), SESSION_SECRET (mínimo 32, aleatorio). Nunca incluir secretos en GitHub. Implementación de aplicación web: ejecutar como propietario, acceso Cualquier persona, operaciones protegidas por token familiar. Configurar solo la URL /exec en docs/config.js. Drive permanece privado.
Acceso familiar compartido; no hay autenticación individual por niño. Las fotos borradas van a papelera. No incluir personas o datos personales en las fotos. La voz sigue siendo la síntesis básica del navegador.

## Pruebas de aceptación
Actualizar página, iniciar sesión, elegir perfil, subir una imagen clara de Pikachu, verificar la descarga del modelo y elegir el candidato correcto. Repetir con una figura de cada generación y un peluche. Verificar que no haya solicitudes a OpenAI. Guardar y eliminar una foto, comprobar Drive y probar Safari iOS/Chrome Android. No se ha ejecutado inferencia real ni probado despliegue móvil desde esta sesión.

## Dispositivos de confianza (v0.4)
Ingresar una vez en cada navegador o PWA instalada. Se guarda solo una sesión firmada en almacenamiento local, nunca la contraseña. Caduca tras 365 días y se renueva al abrir la aplicación durante los últimos 30 días de validez. Olvidar dispositivo revoca su sesión en el servidor cuando hay conexión y borra el acceso local. Cambiar FAMILY_PASSWORD o SESSION_SECRET invalida las sesiones existentes. Si se borra el almacenamiento del navegador, se usa modo privado, se cambia de dispositivo o se vence el token sin renovar, se necesita volver a entrar. El dominio de Pages es público; confiar solamente en dispositivos y otras páginas del mismo origen. Para habilitar la sesión larga, copiar Code.gs actualizado y desplegar nueva versión de la implementación existente manteniendo su URL. Los tokens antiguos pueden requerir un último inicio de sesión. Probar cerrar y abrir el navegador, alternar perfiles, olvidar dispositivo y volver a ingresar.

## Memoria familiar (v0.7)
Las fotos confirmadas guardan una huella visual v1 (activaciones cuantizadas del clasificador, hash perceptual, colores y hash exacto) en la descripción de su propio archivo privado de Drive. El índice autenticado comparte huellas y especie entre perfiles, no las fotos ni los nombres de entrenadores. Las fotos antiguas se indexan de cuatro en cuatro durante escaneos y desde Actualizar memoria familiar; la migración usa las fotos privadas previamente guardadas. Las huellas se calculan localmente. Los candidatos aprendidos se agregan a los resultados del modelo; no se confirma ni guarda automáticamente. Los casos contradictorios conservan alternativas. La precisión con distintos ángulos o fondos debe validarse. No es reentrenamiento del modelo ONNX ni reconocimiento del número de edición de una carta. Al eliminar una foto de la colección deja de aparecer en el índice. Requiere desplegar nueva versión de Code.gs sobre la implementación existente; versiones anteriores siguen funcionando sin memoria. El índice recorre las colecciones familiares; en colecciones muy grandes convendrá paginarlo. No se aplican cambios a la voz ni a los perfiles.
