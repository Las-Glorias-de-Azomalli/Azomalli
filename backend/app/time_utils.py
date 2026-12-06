"""Utilidades centralizadas de fecha y zona horaria del negocio (Azomalli)."""

import datetime
import os
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from flask import current_app

DEFAULT_BUSINESS_TIMEZONE = "America/Mexico_City"


def get_business_timezone() -> datetime.tzinfo:
    """Devuelve la zona horaria configurada para la operación del negocio.

    Prioriza ``current_app.config["APP_TIMEZONE"]`` y respalda con la variable
    de entorno ``APP_TIMEZONE`` (por defecto ``America/Mexico_City``). Si el
    sistema no cuenta con datos IANA, cae en un offset fijo UTC-6.
    """
    tz_name = None
    try:
        tz_name = current_app.config.get("APP_TIMEZONE")
    except RuntimeError:
        tz_name = None

    tz_name = str(tz_name or os.getenv("APP_TIMEZONE") or DEFAULT_BUSINESS_TIMEZONE).strip()
    if not tz_name:
        tz_name = DEFAULT_BUSINESS_TIMEZONE

    try:
        return ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        try:
            return ZoneInfo(DEFAULT_BUSINESS_TIMEZONE)
        except ZoneInfoNotFoundError:
            return datetime.timezone(datetime.timedelta(hours=-6))


def get_business_now() -> datetime.datetime:
    """Retorna fecha y hora actual en la zona horaria del negocio."""
    return datetime.datetime.now(get_business_timezone())


def get_business_today() -> datetime.date:
    """Retorna la fecha calendario de hoy en la zona horaria del negocio."""
    return get_business_now().date()
