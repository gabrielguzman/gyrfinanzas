#!/bin/sh
# Cifrado con age. La clave privada vive fuera del servidor.
set -eu
umask 077

hacer() {
  : "${BACKUP_AGE_RECIPIENT:?Falta destinatario age}"
  f=$(date +%Y%m%d-%H%M%S)
  work=$(mktemp -d /backups/.temporal-XXXXXX)
  # No dejar volcados en claro si falla el cifrado.
  trap 'rm -rf "$work"' EXIT HUP INT TERM
  if ! pg_dump --no-owner --format=custom --file="$work/base.dump" ||
     ! tar -czf "$work/comprobantes.tar.gz" -C /uploads . ||
     ! tar -czf "$work/configuracion.tar.gz" -C /config .; then
    rm -rf "$work"; trap - EXIT HUP INT TERM; return 1
  fi
  for nombre in base.dump comprobantes.tar.gz configuracion.tar.gz; do
    if ! age -r "$BACKUP_AGE_RECIPIENT" -o "$work/$nombre.age" "$work/$nombre" ||
       ! test -s "$work/$nombre.age"; then
      rm -rf "$work"; trap - EXIT HUP INT TERM; return 1
    fi
  done
  for nombre in base.dump comprobantes.tar.gz configuracion.tar.gz; do
    mv "$work/$nombre.age" "/backups/$f-$nombre.age" || { rm -rf "$work"; trap - EXIT HUP INT TERM; return 1; }
  done
  rm -rf "$work"
  trap - EXIT HUP INT TERM
  # Las copias históricas manuales no se borran por esta rotación.
  find /backups -maxdepth 1 -name '*.age' -mtime +"$BACKUP_DIAS" -delete
  echo "$(date '+%F %T') respaldo cifrado listo: $f"
}

if [ "${1:-}" = "ahora" ]; then hacer; exit 0; fi
ultimo=""
while true; do
  hoy=$(date +%F)
  if [ "$ultimo" != "$hoy" ] && { [ "$(date +%H)" = "$BACKUP_HORA" ] || ! ls /backups/"$(date +%Y%m%d)"-*-base.dump.age >/dev/null 2>&1; }; then
    if hacer; then ultimo=$hoy; else echo "Falló el respaldo, se reintenta en una hora" >&2; fi
  fi
  sleep 3600
done
