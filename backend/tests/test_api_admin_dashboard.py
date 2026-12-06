"""Pruebas de API para el módulo Dashboard administrativo (/api/admin/dashboard)."""

import datetime
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.producto import Producto
from app.models.pedido import Pedido
from app.models.detalle_pedido import DetallePedido
from app.models.enums import (
    CategoriaProducto,
    RolDeUsuario,
    EstadoPedido,
    MetodoDePago,
    EstadoPago,
)
from app.services import authenticate_user
from app.time_utils import get_business_today


def _make_account(db_session, email, telefono, rol, nombre="User"):
    persona = Persona(nombre=nombre, primer_apellido="Dash", fecha_registro=get_business_today())
    db_session.add(persona)
    db_session.flush()
    cuenta = Cuenta(
        email=email,
        telefono=telefono,
        rol=rol,
        persona_id=persona.persona_id,
    )
    cuenta.set_password("Dash1234!")
    db_session.add(cuenta)
    db_session.commit()
    token, _ = authenticate_user(email, "Dash1234!")
    return cuenta, {"Authorization": f"Bearer {token}"}


def test_dashboard_requires_admin_and_validates_params(client, db_session):
    """Valida autorización (401/403) y validación de rango > 92 días."""
    _, h_cli = _make_account(db_session, "cli_dash_auth@azomalli.com", "9216000001", RolDeUsuario.CLIENTE)
    _, h_admin = _make_account(db_session, "admin_dash_auth@azomalli.com", "9216000002", RolDeUsuario.ADMINISTRADOR)

    assert client.get("/api/admin/dashboard").status_code == 401
    assert client.get("/api/admin/dashboard", headers=h_cli).status_code == 403

    # rango > 92 días -> 400
    res_too_long = client.get("/api/admin/dashboard?desde=2026-01-01&hasta=2026-06-01", headers=h_admin)
    assert res_too_long.status_code == 400


def test_dashboard_metrics_exclude_unpaid_mp_and_track_global_operations(client, db_session):
    """
    Verifica las mejoras críticas del Dashboard:
    1. Excluye pagos TRANSFERENCIA no aprobados del importe confirmado y los reporta en importe_pendiente_pago.
    2. operacion_actual (en_curso, entregas_hoy, vencidos) es GLOBAL (no se trunca por el rango fecha_pedido).
    3. Calcula ticket_promedio y comparativa vs periodo anterior.
    4. pedidos_recientes incluye fecha_entrega, estado_pago y esta_vencido.
    """
    c_cli, _ = _make_account(db_session, "cli_dash_ops@azomalli.com", "9216000010", RolDeUsuario.CLIENTE, "Ana")
    _, h_admin = _make_account(db_session, "admin_dash_ops@azomalli.com", "9216000011", RolDeUsuario.ADMINISTRADOR, "Admin")

    # Usar una ventana histórica aislada y conocida para probar ventas y comparativa sin contaminación de otros tests
    base_desde = datetime.date(2025, 4, 10)
    base_hasta = datetime.date(2025, 4, 16)  # 7 días
    prev_day = datetime.date(2025, 4, 5)     # dentro de periodo anterior (2025-04-03..2025-04-09)

    prod_concha = Producto(
        nombre="Concha Dashboard Test",
        descripcion="Pan dulce",
        precio_unitario=25.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add(prod_concha)
    db_session.flush()

    # 1. Pedido EFECTIVO dentro del rango (válido: $200)
    p_cash = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date(2025, 4, 12),
        fecha_entrega=datetime.date(2025, 4, 14),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=200.00,
    )
    # 2. Pedido TRANSFERENCIA APROBADO dentro del rango (válido: $300)
    p_mp_ok = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date(2025, 4, 15),
        fecha_entrega=datetime.date(2025, 4, 16),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.APROBADO,
        monto_total=300.00,
    )
    # 3. Pedido TRANSFERENCIA PENDIENTE dentro del rango (NO debe inflar importe; suma a importe_pendiente_pago: $450)
    p_mp_unpaid = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date(2025, 4, 15),
        fecha_entrega=datetime.date(2025, 4, 16),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=450.00,
    )
    # 4. Pedido CANCELADO dentro del rango (NO suma a importe ni pendiente; suma a cancelados)
    p_cancelled = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date(2025, 4, 13),
        fecha_entrega=datetime.date(2025, 4, 14),
        lugar_entrega="Panadería",
        estado=EstadoPedido.CANCELADO,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=150.00,
    )
    # 5. Pedido del periodo ANTERIOR para comparativa ($250 -> 500 vs 250 = +100.0%)
    p_prev = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=prev_day,
        fecha_entrega=prev_day,
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=250.00,
    )
    # 6. Pedido antiguo FUERA del rango pero con entrega vencida en estado PENDIENTE -> debe salir en operacion_actual global
    hoy = get_business_today()
    p_old_overdue = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=25),
        fecha_entrega=hoy - datetime.timedelta(days=5),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=120.00,
    )
    # 7. Pedido con entrega HOY en estado LISTO_PARA_RECOGER -> debe contar en entregas_hoy global
    p_today = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=20),
        fecha_entrega=hoy,
        lugar_entrega="Panadería",
        estado=EstadoPedido.LISTO_PARA_RECOGER,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=90.00,
    )

    db_session.add_all([p_cash, p_mp_ok, p_mp_unpaid, p_cancelled, p_prev, p_old_overdue, p_today])
    db_session.flush()

    db_session.add_all([
        DetallePedido(
            Pedido_pedido_id=p_cash.pedido_id,
            Producto_producto_id=prod_concha.producto_id,
            cantidad=8,
            precio_unitario=25.00,
        ),
        DetallePedido(
            Pedido_pedido_id=p_mp_ok.pedido_id,
            Producto_producto_id=prod_concha.producto_id,
            cantidad=12,
            precio_unitario=25.00,
        ),
        DetallePedido(
            Pedido_pedido_id=p_mp_unpaid.pedido_id,
            Producto_producto_id=prod_concha.producto_id,
            cantidad=18,
            precio_unitario=25.00,
        ),
    ])
    db_session.commit()

    res = client.get(
        f"/api/admin/dashboard?desde={base_desde.isoformat()}&hasta={base_hasta.isoformat()}",
        headers=h_admin,
    )
    assert res.status_code == 200
    data = res.get_json()

    assert data["rango"] == {
        "desde": base_desde.isoformat(),
        "hasta": base_hasta.isoformat(),
    }

    # Importe confirmado = 200 + 300 = 500 (excluye 450 impago MP y 150 cancelado)
    assert data["kpis"]["importe"] == 500.00
    assert data["kpis"]["importe_pendiente_pago"] == 450.00
    assert data["kpis"]["pedidos"] == 2
    assert data["kpis"]["ticket_promedio"] == 250.00
    assert data["kpis"]["piezas"] == 20  # 8 + 12 (excluye las 18 del impago MP)
    assert data["kpis"]["cancelados"] == 1
    assert data["kpis"]["productos_distintos"] == 1

    # Comparativa: 500 vs 250 = +100.0%
    assert data["comparativa"]["importe_delta_pct"] == 100.0
    assert data["comparativa"]["pedidos_delta_pct"] == 100.0

    # Operación actual GLOBAL: incluye p_old_overdue, p_today y p_mp_unpaid (sin truncar por fecha_pedido)
    ops = data["operacion_actual"]
    assert ops["en_curso"] >= 3
    assert ops["vencidos"] >= 2  # p_mp_unpaid (2025) + p_old_overdue
    assert ops["entregas_hoy"] >= 1
    assert ops["pagos_pendientes_mp"] >= 1
    assert data["kpis"]["en_curso"] == ops["en_curso"]

    # Pedidos recientes enriquecidos
    rec = data["pedidos_recientes"]
    assert len(rec) >= 4
    sample_mp = next(r for r in rec if r["pedido_id"] == p_mp_unpaid.pedido_id)
    assert sample_mp["fecha_entrega"] == "2025-04-16"
    assert sample_mp["estado_pago"] == "PENDIENTE"
    assert sample_mp["esta_vencido"] is True
