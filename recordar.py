"""Envía los recordatorios. Lo ejecuta GitHub Actions (.github/workflows/recordatorios.yml)."""
import calendar
import json
import os
import sys
from datetime import datetime, timedelta, timezone

COLOMBIA = timezone(timedelta(hours=-5))
APP = "https://brayandavid-cmd.github.io"


def mensajes(tipo, hoy, config):
    """Lista de (título, texto) que toca enviar."""
    if tipo == "prueba":
        return [("Mis cuentas", "Las notificaciones funcionan.")]
    if tipo == "diario":
        return [("Mis cuentas", "¿Ya anotaste los gastos de hoy?")]
    ultimo = calendar.monthrange(hoy.year, hoy.month)[1]
    nombres = [p["nombre"] for p in config["pagos"]
               if p.get("dia") and min(p["dia"], ultimo) == hoy.day]
    return [("Pagos de hoy", ", ".join(nombres))] if nombres else []


def main():
    from pywebpush import webpush

    with open("recordatorios.json", encoding="utf-8") as f:
        config = json.load(f)
    pendientes = mensajes(sys.argv[1], datetime.now(COLOMBIA).date(), config)
    if not pendientes:
        return
    suscripcion = os.environ.get("SUSCRIPCION", "").strip()
    clave = os.environ.get("VAPID_PRIVADA", "").strip()
    if not suscripcion or not clave:
        sys.exit("Faltan los secretos SUSCRIPCION o VAPID_PRIVADA.")
    for titulo, texto in pendientes:
        webpush(json.loads(suscripcion), json.dumps({"titulo": titulo, "texto": texto}),
                vapid_private_key=clave, vapid_claims={"sub": APP}, ttl=12 * 3600)


if __name__ == "__main__":
    main()
