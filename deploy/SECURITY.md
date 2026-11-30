# Operación de seguridad

- Next.js 16.4.5 corrige los avisos de noviembre de 2026.
- Sesiones de siete días y segundo factor opcional en Tu cuenta. El secreto TOTP se cifra
  con TOTP_KEY (Fernet), los códigos de rescate se guardan como hashes y sirven una vez.
  Habilitar/deshabilitar el segundo factor revoca las sesiones.
- Guardar TOTP_KEY en la configuración privada; es imprescindible para recuperar las cuentas
  después de restaurar la base. Nunca regenerarla automáticamente en un reinicio.
- .env conserva las credenciales de mantenimiento. API_ENV_FILE=.env.api selecciona
  un archivo privado con SOLO la configuración de aplicación. No incluir en él
  POSTGRES_PASSWORD, APP_DB_PASSWORD ni credenciales de respaldo/migración.
  Docker Compose inyecta exclusivamente el DATABASE_URL de gyr_app.
- gyr_app no es superusuario, no crea bases ni roles. Necesita CREATE sobre la base
  para crear esquemas de usuarios nuevos, USAGE sobre esquemas existentes y DML/secuencias.
  gyr_backup usa pg_read_all_data. Las migraciones corren separadas con el operador gyr.
- Actualización: instalar age con sh instalar-age.sh, definir su destinatario público,
  bajar imágenes, ejecutar docker compose run --rm --no-deps -T migrate y luego actualizar api/web/backup.
  Conceder privilegios por defecto de los nuevos objetos del operador a gyr_app.
- Los respaldos incluyen base, comprobantes y configuración; se cifran con age.
  La clave privada NO se guarda en el servidor. Proteger el directorio de respaldos con
  700 y archivos con 600. La retención automática no toca los subdirectorios manuales.
- Copiar archivos .age fuera del servidor y verificar su descifrado/restauración.
  El respaldo en una Mac depende de que esté encendida y conectada; no sustituye un bucket
  independiente siempre disponible. Proteger la clave privada en el gestor de contraseñas.
- El panel Coolify se usa por túnel SSH a localhost:8800. Los puertos de tiempo real se
  permiten solo desde la IP autorizada; actualizar esa IP al cambiar de conexión.
  No modificar los puertos públicos 80/443 de los proyectos.
- No agregar preload ni includeSubDomains de HSTS sin verificar antes todos los subdominios.
  CSP mantiene unsafe-inline por los scripts estáticos de Next; no es una CSP de nonces estricta.
