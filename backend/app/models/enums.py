"""Enumeraciones PostgreSQL usadas en los modelos."""

import enum


class CategoriaProducto(str, enum.Enum):
    """Categoría de un producto."""
    DULCE = "DULCE"
    SALADO = "SALADO"


class EstadoPedido(str, enum.Enum):
    """Estado actual de un pedido."""
    PENDIENTE = "PENDIENTE"
    LISTO_PARA_RECOGER = "LISTO_PARA_RECOGER"
    ENTREGADO = "ENTREGADO"
    CANCELADO = "CANCELADO"


class MetodoDePago(str, enum.Enum):
    """Método de pago aceptado."""
    EFECTIVO = "EFECTIVO"
    TRANSFERENCIA = "TRANSFERENCIA"


class EstadoPago(str, enum.Enum):
    """Estado del pago asociado a un pedido."""
    NO_APLICA = "NO_APLICA"
    PENDIENTE = "PENDIENTE"
    APROBADO = "APROBADO"
    RECHAZADO = "RECHAZADO"
    REEMBOLSADO = "REEMBOLSADO"


class RolDeUsuario(str, enum.Enum):
    """Rol asignado a una cuenta de usuario."""
    CLIENTE = "CLIENTE"
    ADMINISTRADOR = "ADMINISTRADOR"
