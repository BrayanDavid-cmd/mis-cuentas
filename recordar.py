"""Envía los recordatorios. Lo ejecuta GitHub Actions (.github/workflows/recordatorios.yml)."""
import calendar
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

COLOMBIA = timezone(timedelta(hours=-5))
APP = "https://brayandavid-cmd.github.io"


# GitHub ejecuta los horarios con horas de retraso (o a veces puntual). Por eso se dispara
# temprano y el aviso solo sale dentro de esta franja, en hora de Colombia.
FRANJAS = {"diario": (19, 22), "pagos": (7, 12)}


def espera(tipo, ahora):
    """Segundos que faltan para enviar, o None si ya es muy tarde."""
    if tipo not in FRANJAS:
        return 0
    desde, hasta = FRANJAS[tipo]
    if ahora.hour >= hasta:
        return None
    inicio = ahora.replace(hour=desde, minute=0, second=0, microsecond=0)
    segundos = max(int((inicio - ahora).total_seconds()), 0)
    # Un trabajo de GitHub dura máximo 6 horas; más lejos que eso es un disparo atrasado de anoche.
    return segundos if segundos < 6 * 3600 - 300 else None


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

    segundos = espera(sys.argv[1], datetime.now(COLOMBIA))
    if segundos is None:
        print("Fuera de horario: no se envía.")
        return
    time.sleep(segundos)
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
                vapid_private_key=clave, vapid_claims={"sub": APP}, ttl=2 * 3600)


if __name__ == "__main__":
    main()
