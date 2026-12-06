import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import pytest
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.producto import Producto
from app.models.pedido import Pedido
from app.models.enums import CategoriaProducto, RolDeUsuario, EstadoPedido, MetodoDePago, EstadoPago
from app.services import authenticate_user
from app.time_utils import get_business_today


def test_create_order_unauthorized(client):
    """Verifica que crear un pedido sin token JWT retorne 401."""
    res = client.post('/api/orders', json={
        "items": [{"producto_id": 1, "cantidad": 2}],
        "fecha_entrega": "2026-10-26"
    })
    assert res.status_code == 401


def test_create_order_missing_fields(client, db_session):
    """Verifica validación de campos obligatorios (items y fecha_entrega)."""
    # 1. Crear usuario de prueba
    persona = Persona(nombre="Test", primer_apellido="Orders", fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email="test_orders@azomalli.com",
        telefono="9211112233",
        rol=RolDeUsuario.CLIENTE,
        persona_id=persona.persona_id
    )
    cuenta.set_password("Pass123!")
    db_session.add(cuenta)
    db_session.commit()

    token, _ = authenticate_user("test_orders@azomalli.com", "Pass123!")
    headers = {"Authorization": f"Bearer {token}"}

    # Falta items
    res_no_items = client.post('/api/orders', json={"fecha_entrega": "2026-10-26"}, headers=headers)
    assert res_no_items.status_code == 400

    # Falta fecha_entrega
    res_no_date = client.post('/api/orders', json={"items": [{"producto_id": 1, "cantidad": 1}]}, headers=headers)
    assert res_no_date.status_code == 400


def test_create_order_accepts_cash_and_transfer_and_rejects_invalid(client, db_session):
    """Verifica que POST /api/orders acepte EFECTIVO (NO_APLICA) y TRANSFERENCIA (PENDIENTE), rechazando métodos inválidos."""
    persona = Persona(nombre="Pago", primer_apellido="Test", fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email="test_pago@azomalli.com",
        telefono="9211112234",
        rol=RolDeUsuario.CLIENTE,
        persona_id=persona.persona_id
    )
    cuenta.set_password("Pass123!")
    db_session.add(cuenta)

    producto = Producto(
        nombre="Bolillo Artesanal",
        descripcion="Pan salado tradicional",
        precio_unitario=12.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.SALADO,
        es_temporada=False,
    )
    db_session.add(producto)
    db_session.commit()

    token, _ = authenticate_user("test_pago@azomalli.com", "Pass123!")
    headers = {"Authorization": f"Bearer {token}"}

    future_date = (get_business_today() + datetime.timedelta(days=5)).isoformat()

    # 1. Método inválido -> 400
    res_invalid = client.post('/api/orders', json={
        "items": [{"producto_id": producto.producto_id, "cantidad": 1}],
        "fecha_entrega": future_date,
        "pago": "CRIPTOMONEDA"
    }, headers=headers)
    assert res_invalid.status_code == 400
    assert "método de pago" in res_invalid.get_json()["error"].lower()

    # 2. EFECTIVO -> 201 con estado_pago = NO_APLICA
    res_cash = client.post('/api/orders', json={
        "items": [{"producto_id": producto.producto_id, "cantidad": 2}],
        "fecha_entrega": future_date,
        "pago": "EFECTIVO"
    }, headers=headers)
    assert res_cash.status_code == 201
    ped_cash = res_cash.get_json()["pedido"]
    assert ped_cash["pago"] == "EFECTIVO"
    assert ped_cash["estado_pago"] == "NO_APLICA"

    # 3. TRANSFERENCIA (Mercado Pago) -> 201 con estado_pago = PENDIENTE
    res_mp = client.post('/api/orders', json={
        "items": [{"producto_id": producto.producto_id, "cantidad": 3}],
        "fecha_entrega": future_date,
        "pago": "TRANSFERENCIA"
    }, headers=headers)
    assert res_mp.status_code == 201
    ped_mp = res_mp.get_json()["pedido"]
    assert ped_mp["pago"] == "TRANSFERENCIA"
    assert ped_mp["estado_pago"] == "PENDIENTE"
    assert ped_mp["monto_total"] == 36.00


def test_complete_order_flow_with_customization_and_jsonb(client, db_session):
    """
    Flujo completo:
    1. Usuario logeado realiza pedido.
    2. Producto personalizable con opciones seleccionadas (JSONB en DetallePedido).
    3. Producto estándar sin personalización.
    4. Almacenamiento en relación con el usuario logeado y pago en efectivo.
    5. Consulta del pedido generado.
    """
    # 1. Crear usuario
    persona = Persona(nombre="Mariana", primer_apellido="García", fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email="mariana@azomalli.com",
        telefono="9213334455",
        rol=RolDeUsuario.CLIENTE,
        persona_id=persona.persona_id
    )
    cuenta.set_password("Panaderia123!")
    db_session.add(cuenta)
    db_session.flush()

    # 2. Crear productos: uno personalizable y otro estándar
    prod_concha = Producto(
        nombre="Conchas",
        descripcion="Miga suave, cubierta delicada",
        precio_unitario=25.00,
        es_personalizable=True,
        sabor={"opciones": ["Vainilla", "Chocolate", "Fresa"]},
        topping={"opciones": ["Sin topping", "Chispas", "Nuez", "Coco"]},
        relleno={"opciones": ["Sin relleno", "Crema pastelera", "Chocolate"]},
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False
    )
    prod_roles = Producto(
        nombre="Roles de canela",
        descripcion="Deliciosos roles",
        precio_unitario=38.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False
    )
    db_session.add_all([prod_concha, prod_roles])
    db_session.commit()

    # 3. Autenticación
    token, _ = authenticate_user("mariana@azomalli.com", "Panaderia123!")
    headers = {"Authorization": f"Bearer {token}"}

    # 4. Enviar pedido con personalizaciones JSONB y notas
    future_date = (get_business_today() + datetime.timedelta(days=5)).isoformat()
    order_payload = {
        "fecha_entrega": future_date,
        "lugar_entrega": "Panadería · recogida sin costo",
        "pago": "EFECTIVO",
        "items": [
            {
                "producto_id": prod_concha.producto_id,
                "cantidad": 4,
                "precio_unitario": 25.00,
                "sabor": "Vainilla",
                "topping": "Chispas",
                "relleno": "Sin relleno",
                "notas": "Demo: sin azúcar extra en la superficie."
            },
            {
                "producto_id": prod_roles.producto_id,
                "cantidad": 2,
                "precio_unitario": 38.00
            }
        ]
    }

    res = client.post('/api/orders', json=order_payload, headers=headers)
    assert res.status_code == 201
    body = res.get_json()
    assert body["success"] is True
    pedido = body["pedido"]

    # Validar campos del pedido
    assert pedido["cuenta_id"] == cuenta.cuenta_id
    assert pedido["estado"] == "PENDIENTE"
    assert pedido["pago"] == "EFECTIVO"
    assert pedido["fecha_entrega"] == future_date
    assert pedido["lugar_entrega"] == "Panadería · recogida sin costo"
    # Monto total: 4 * 25.00 + 2 * 38.00 = 100 + 76 = 176.00
    assert pedido["monto_total"] == 176.00

    # Validar líneas de detalle y atributos JSONB
    detalles = pedido["detalles"]
    assert len(detalles) == 2

    # Línea 1 (Conchas personalizadas)
    conchas_line = next(d for d in detalles if d["producto_id"] == prod_concha.producto_id)
    assert conchas_line["cantidad"] == 4
    assert conchas_line["precio_unitario"] == 25.00
    assert conchas_line["sabor"]["opcion"] == "Vainilla"
    assert conchas_line["topping"]["opcion"] == "Chispas"
    assert conchas_line["relleno"]["opcion"] == "Sin relleno"
    assert conchas_line["notas"] == "Demo: sin azúcar extra en la superficie."

    # Línea 2 (Roles estándar)
    roles_line = next(d for d in detalles if d["producto_id"] == prod_roles.producto_id)
    assert roles_line["cantidad"] == 2
    assert roles_line["precio_unitario"] == 38.00
    assert roles_line["sabor"] is None

    # 5. Consultar lista de pedidos del usuario
    res_list = client.get('/api/orders', headers=headers)
    assert res_list.status_code == 200
    orders_list = res_list.get_json()["orders"]
    assert len(orders_list) >= 1
    assert any(o["pedido_id"] == pedido["pedido_id"] for o in orders_list)

    # 6. Consultar pedido por ID
    res_single = client.get(f'/api/orders/{pedido["pedido_id"]}', headers=headers)
    assert res_single.status_code == 200
    assert res_single.get_json()["pedido"]["pedido_id"] == pedido["pedido_id"]


def test_list_orders_filtering_and_security(client, db_session):
    """Verifica el filtrado de pedidos por estado y el control de acceso entre usuarios."""
    # 1. Crear dos usuarios
    p1 = Persona(nombre="Usuario1", primer_apellido="Azomalli", fecha_registro=datetime.date.today())
    p2 = Persona(nombre="Usuario2", primer_apellido="Azomalli", fecha_registro=datetime.date.today())
    db_session.add_all([p1, p2])
    db_session.flush()

    c1 = Cuenta(email="u1@azomalli.com", telefono="9210000001", rol=RolDeUsuario.CLIENTE, persona_id=p1.persona_id)
    c1.set_password("Pass123!")
    c2 = Cuenta(email="u2@azomalli.com", telefono="9210000002", rol=RolDeUsuario.CLIENTE, persona_id=p2.persona_id)
    c2.set_password("Pass123!")
    db_session.add_all([c1, c2])
    db_session.flush()

    # 2. Crear pedidos con diferentes estados
    ped1 = Pedido(
        cuenta_id=c1.cuenta_id,
        fecha_pedido=datetime.date(2026, 10, 4),
        fecha_entrega=datetime.date(2026, 10, 4),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=100.00
    )
    ped2 = Pedido(
        cuenta_id=c1.cuenta_id,
        fecha_pedido=datetime.date(2026, 9, 28),
        fecha_entrega=datetime.date(2026, 9, 28),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=240.00
    )
    ped3_user2 = Pedido(
        cuenta_id=c2.cuenta_id,
        fecha_pedido=datetime.date(2026, 9, 20),
        fecha_entrega=datetime.date(2026, 9, 20),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=50.00
    )
    db_session.add_all([ped1, ped2, ped3_user2])
    db_session.commit()

    token1, _ = authenticate_user("u1@azomalli.com", "Pass123!")
    token2, _ = authenticate_user("u2@azomalli.com", "Pass123!")
    h1 = {"Authorization": f"Bearer {token1}"}
    h2 = {"Authorization": f"Bearer {token2}"}

    # Usuario 1 ve todos sus pedidos (2 pedidos)
    res_all = client.get('/api/orders', headers=h1)
    assert res_all.status_code == 200
    orders_all = res_all.get_json()["orders"]
    assert len(orders_all) == 2

    # Filtrar por en curso (PENDIENTE)
    res_pending = client.get('/api/orders?estado=PENDIENTE', headers=h1)
    assert res_pending.status_code == 200
    orders_pending = res_pending.get_json()["orders"]
    assert len(orders_pending) == 1
    assert orders_pending[0]["pedido_id"] == ped1.pedido_id

    # Filtrar por entregado
    res_delivered = client.get('/api/orders?estado=ENTREGADO', headers=h1)
    assert res_delivered.status_code == 200
    orders_delivered = res_delivered.get_json()["orders"]
    assert len(orders_delivered) == 1
    assert orders_delivered[0]["pedido_id"] == ped2.pedido_id

    # Control de acceso: Usuario 2 NO puede ver el pedido de Usuario 1
    res_forbidden = client.get(f'/api/orders/{ped1.pedido_id}', headers=h2)
    assert res_forbidden.status_code == 403

    # Administrador puede ver TODOS los pedidos realizados por los clientes en GET /api/orders y su detalle
    p_admin = Persona(nombre="Admin", primer_apellido="Pedidos", fecha_registro=datetime.date.today())
    db_session.add(p_admin)
    db_session.flush()
    c_admin = Cuenta(
        email="admin_orders@azomalli.com",
        telefono="9210000099",
        rol=RolDeUsuario.ADMINISTRADOR,
        persona_id=p_admin.persona_id
    )
    c_admin.set_password("Admin123!")
    db_session.add(c_admin)
    db_session.commit()

    token_admin, _ = authenticate_user("admin_orders@azomalli.com", "Admin123!")
    h_admin = {"Authorization": f"Bearer {token_admin}"}

    res_admin_all = client.get('/api/orders', headers=h_admin)
    assert res_admin_all.status_code == 200
    admin_orders = res_admin_all.get_json()["orders"]
    admin_order_ids = {o["pedido_id"] for o in admin_orders}
    assert ped1.pedido_id in admin_order_ids
    assert ped2.pedido_id in admin_order_ids
    assert ped3_user2.pedido_id in admin_order_ids

    res_admin_detail = client.get(f'/api/orders/{ped1.pedido_id}', headers=h_admin)
    assert res_admin_detail.status_code == 200
    assert res_admin_detail.get_json()["pedido"]["pedido_id"] == ped1.pedido_id


def _create_account(db_session, email, telefono, rol, nombre="Test", primer_apellido="User"):
    """Helper para crear Persona y Cuenta y retornar la cuenta y headers JWT."""
    persona = Persona(nombre=nombre, primer_apellido=primer_apellido, fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email=email,
        telefono=telefono,
        rol=rol,
        persona_id=persona.persona_id,
    )
    cuenta.set_password("Pass123!")
    db_session.add(cuenta)
    db_session.commit()

    token, _ = authenticate_user(email, "Pass123!")
    return cuenta, {"Authorization": f"Bearer {token}"}


def test_update_order_status_requires_auth_and_admin(client, db_session):
    """Verifica que PATCH /api/orders/<id>/status exija autenticación (401) y rol ADMINISTRADOR (403)."""
    c_cli, h_cli = _create_account(
        db_session, "cli_status_auth@azomalli.com", "9211000001", RolDeUsuario.CLIENTE, "Cliente", "Auth"
    )
    pedido = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=2),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=120.00,
    )
    db_session.add(pedido)
    db_session.commit()

    # Sin token -> 401
    res_unauth = client.patch(f'/api/orders/{pedido.pedido_id}/status', json={"estado": "LISTO_PARA_RECOGER"})
    assert res_unauth.status_code == 401

    # Con token de CLIENTE -> 403
    res_forbidden = client.patch(
        f'/api/orders/{pedido.pedido_id}/status',
        json={"estado": "LISTO_PARA_RECOGER"},
        headers=h_cli,
    )
    assert res_forbidden.status_code == 403


def test_update_order_status_valid_transitions_and_client_reflection(client, db_session):
    """
    Verifica que el administrador pueda actualizar el estado de un pedido y que el cambio
    se refleje inmediatamente cuando el cliente consulta sus pedidos y el detalle.
    """
    c_cli, h_cli = _create_account(
        db_session, "cli_status_flow@azomalli.com", "9212223344", RolDeUsuario.CLIENTE, "Sofía", "Méndez"
    )
    _, h_admin = _create_account(
        db_session, "admin_status_flow@azomalli.com", "9219998877", RolDeUsuario.ADMINISTRADOR, "Admin", "Flujo"
    )

    ped_a = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=3),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=185.00,
    )
    ped_b = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=4),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=90.00,
    )
    db_session.add_all([ped_a, ped_b])
    db_session.commit()

    # 1. Admin cambia ped_a: PENDIENTE -> LISTO_PARA_RECOGER
    res_ready = client.patch(
        f'/api/orders/{ped_a.pedido_id}/status',
        json={"estado": "LISTO_PARA_RECOGER"},
        headers=h_admin,
    )
    assert res_ready.status_code == 200
    body_ready = res_ready.get_json()
    assert body_ready["success"] is True
    assert body_ready["pedido"]["estado"] == "LISTO_PARA_RECOGER"
    assert body_ready["pedido"]["cliente_telefono"] == "9212223344"

    # Cliente consulta su lista y detalle y ve LISTO_PARA_RECOGER
    res_cli_detail = client.get(f'/api/orders/{ped_a.pedido_id}', headers=h_cli)
    assert res_cli_detail.status_code == 200
    assert res_cli_detail.get_json()["pedido"]["estado"] == "LISTO_PARA_RECOGER"

    res_cli_ready = client.get('/api/orders?estado=LISTO_PARA_RECOGER', headers=h_cli)
    assert res_cli_ready.status_code == 200
    ready_ids = {o["pedido_id"] for o in res_cli_ready.get_json()["orders"]}
    assert ped_a.pedido_id in ready_ids
    assert ped_b.pedido_id not in ready_ids

    res_cli_in_progress = client.get('/api/orders?estado=EN_CURSO', headers=h_cli)
    assert res_cli_in_progress.status_code == 200
    in_progress_ids = {o["pedido_id"] for o in res_cli_in_progress.get_json()["orders"]}
    assert ped_a.pedido_id in in_progress_ids
    assert ped_b.pedido_id in in_progress_ids

    # 2. Admin cambia ped_a: LISTO_PARA_RECOGER -> ENTREGADO
    res_delivered = client.patch(
        f'/api/orders/{ped_a.pedido_id}/status',
        json={"estado": "ENTREGADO"},
        headers=h_admin,
    )
    assert res_delivered.status_code == 200
    assert res_delivered.get_json()["pedido"]["estado"] == "ENTREGADO"

    # Cliente ve ENTREGADO y ya no aparece en EN_CURSO
    res_cli_detail_2 = client.get(f'/api/orders/{ped_a.pedido_id}', headers=h_cli)
    assert res_cli_detail_2.status_code == 200
    assert res_cli_detail_2.get_json()["pedido"]["estado"] == "ENTREGADO"

    res_cli_in_progress_2 = client.get('/api/orders?estado=EN_CURSO', headers=h_cli)
    assert res_cli_in_progress_2.status_code == 200
    in_progress_ids_2 = {o["pedido_id"] for o in res_cli_in_progress_2.get_json()["orders"]}
    assert ped_a.pedido_id not in in_progress_ids_2
    assert ped_b.pedido_id in in_progress_ids_2

    # 3. Admin cancela ped_b: PENDIENTE -> CANCELADO
    res_cancel = client.patch(
        f'/api/orders/{ped_b.pedido_id}/status',
        json={"estado": "CANCELADO"},
        headers=h_admin,
    )
    assert res_cancel.status_code == 200
    assert res_cancel.get_json()["pedido"]["estado"] == "CANCELADO"

    res_cli_list = client.get('/api/orders', headers=h_cli)
    assert res_cli_list.status_code == 200
    estados_por_id = {o["pedido_id"]: o["estado"] for o in res_cli_list.get_json()["orders"]}
    assert estados_por_id[ped_a.pedido_id] == "ENTREGADO"
    assert estados_por_id[ped_b.pedido_id] == "CANCELADO"


def test_update_order_status_terminal_and_validation_errors(client, db_session):
    """Verifica validaciones (400), no encontrado (404), idempotencia (200) y bloqueo de estados terminales (409)."""
    c_cli, _ = _create_account(
        db_session, "cli_status_val@azomalli.com", "9214445566", RolDeUsuario.CLIENTE, "Carlos", "Val"
    )
    _, h_admin = _create_account(
        db_session, "admin_status_val@azomalli.com", "9217778899", RolDeUsuario.ADMINISTRADOR, "Admin", "Val"
    )

    ped_delivered = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today(),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=150.00,
    )
    ped_cancelled = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today(),
        lugar_entrega="Panadería",
        estado=EstadoPedido.CANCELADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=75.00,
    )
    db_session.add_all([ped_delivered, ped_cancelled])
    db_session.commit()

    # 400: falta campo estado
    res_missing = client.patch(f'/api/orders/{ped_delivered.pedido_id}/status', json={}, headers=h_admin)
    assert res_missing.status_code == 400

    # 400: estado inválido
    res_invalid = client.patch(
        f'/api/orders/{ped_delivered.pedido_id}/status',
        json={"estado": "EN_CAMINO"},
        headers=h_admin,
    )
    assert res_invalid.status_code == 400

    # 404: pedido inexistente
    res_not_found = client.patch(
        '/api/orders/999999/status',
        json={"estado": "LISTO_PARA_RECOGER"},
        headers=h_admin,
    )
    assert res_not_found.status_code == 404

    # 200: idempotente al enviar el mismo estado actual (incluso en terminal)
    res_same = client.patch(
        f'/api/orders/{ped_delivered.pedido_id}/status',
        json={"estado": "ENTREGADO"},
        headers=h_admin,
    )
    assert res_same.status_code == 200
    assert res_same.get_json()["pedido"]["estado"] == "ENTREGADO"

    # 409: intentar cambiar desde ENTREGADO
    res_conflict_del = client.patch(
        f'/api/orders/{ped_delivered.pedido_id}/status',
        json={"estado": "PENDIENTE"},
        headers=h_admin,
    )
    assert res_conflict_del.status_code == 409

    # 409: intentar cambiar desde CANCELADO
    res_conflict_can = client.patch(
        f'/api/orders/{ped_cancelled.pedido_id}/status',
        json={"estado": "LISTO_PARA_RECOGER"},
        headers=h_admin,
    )
    assert res_conflict_can.status_code == 409


def test_update_order_status_whatsapp_integration_and_fault_tolerance(client, app, db_session):
    """
    Verifica la integración de WhatsApp en PATCH /api/orders/<id>/status:
    1. Si WhatsApp no está configurado, guarda el estado y retorna whatsapp_notification con motivo.
    2. Dispara el envío de WhatsApp únicamente cuando existe transición real de estado (no en idempotente).
    3. Si falla la API externa de WhatsApp (HTTP 500 o timeout), el cambio en BD se conserva y responde 200.
    """
    c_cli, h_cli = _create_account(
        db_session, "cli_wa@azomalli.com", "9215554433", RolDeUsuario.CLIENTE, "Lucía", "Torres"
    )
    _, h_admin = _create_account(
        db_session, "admin_wa@azomalli.com", "9218887766", RolDeUsuario.ADMINISTRADOR, "Admin", "WA"
    )

    ped_1 = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date(2026, 12, 10),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=210.00,
    )
    ped_2 = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date(2026, 12, 11),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=145.00,
    )
    db_session.add_all([ped_1, ped_2])
    db_session.commit()

    # 1. Sin configuración de WhatsApp -> guarda el estado y reporta whatsapp_notification.sent = False
    res_unconf = client.patch(
        f'/api/orders/{ped_1.pedido_id}/status',
        json={"estado": "LISTO_PARA_RECOGER"},
        headers=h_admin,
    )
    assert res_unconf.status_code == 200
    body_unconf = res_unconf.get_json()
    assert body_unconf["pedido"]["estado"] == "LISTO_PARA_RECOGER"
    assert body_unconf["whatsapp_notification"]["sent"] is False
    assert body_unconf["whatsapp_notification"]["reason"]

    # 2. Petición idempotente (mismo estado) -> NO invoca send_order_status_whatsapp
    with patch('app.blueprints.orders.routes.send_order_status_whatsapp') as mock_send:
        res_same = client.patch(
            f'/api/orders/{ped_1.pedido_id}/status',
            json={"estado": "LISTO_PARA_RECOGER"},
            headers=h_admin,
        )
    assert res_same.status_code == 200
    mock_send.assert_not_called()
    assert res_same.get_json()["whatsapp_notification"]["sent"] is False

    # 3. Transición real con envío exitoso -> invoca send_order_status_whatsapp y reporta sent = True
    with patch(
        'app.blueprints.orders.routes.send_order_status_whatsapp',
        return_value={"sent": True, "reason": None},
    ) as mock_send_ok:
        res_ok = client.patch(
            f'/api/orders/{ped_1.pedido_id}/status',
            json={"estado": "ENTREGADO"},
            headers=h_admin,
        )
    assert res_ok.status_code == 200
    mock_send_ok.assert_called_once()
    called_pedido = mock_send_ok.call_args[0][0]
    assert called_pedido["cliente_telefono"] == "9215554433"
    assert called_pedido["estado"] == "ENTREGADO"
    assert res_ok.get_json()["whatsapp_notification"] == {"sent": True, "reason": None}

    # 4. Transición bloqueada (409 desde ENTREGADO) -> NO invoca WhatsApp
    with patch('app.blueprints.orders.routes.send_order_status_whatsapp') as mock_send_blocked:
        res_blocked = client.patch(
            f'/api/orders/{ped_1.pedido_id}/status',
            json={"estado": "PENDIENTE"},
            headers=h_admin,
        )
    assert res_blocked.status_code == 409
    mock_send_blocked.assert_not_called()

    # 5. Falla HTTP real del servicio WhatsApp -> pedido SÍ se guarda y el cliente ve el nuevo estado
    prev_token = app.config.get("WHATSAPP_ACCESS_TOKEN")
    prev_phone = app.config.get("WHATSAPP_PHONE_NUMBER_ID")
    try:
        app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_test_token"
        app.config["WHATSAPP_PHONE_NUMBER_ID"] = "9876543210"
        fake_requests = SimpleNamespace(post=MagicMock(side_effect=TimeoutError("timeout")))
        with patch('app.whatsapp_service.requests', fake_requests):
            res_fail_wa = client.patch(
                f'/api/orders/{ped_2.pedido_id}/status',
                json={"estado": "LISTO_PARA_RECOGER"},
                headers=h_admin,
            )
        assert res_fail_wa.status_code == 200
        body_fail_wa = res_fail_wa.get_json()
        assert body_fail_wa["pedido"]["estado"] == "LISTO_PARA_RECOGER"
        assert body_fail_wa["whatsapp_notification"]["sent"] is False
        assert "tiempo de espera" in body_fail_wa["whatsapp_notification"]["reason"].lower()

        # Verificar persistencia en la vista del cliente
        res_cli = client.get(f'/api/orders/{ped_2.pedido_id}', headers=h_cli)
        assert res_cli.status_code == 200
        assert res_cli.get_json()["pedido"]["estado"] == "LISTO_PARA_RECOGER"
    finally:
        app.config["WHATSAPP_ACCESS_TOKEN"] = prev_token
        app.config["WHATSAPP_PHONE_NUMBER_ID"] = prev_phone


def test_create_order_ignores_client_price_tampering_and_calculates_server_side(client, db_session):
    """SEC-02: Verifica que el backend ignore precio_unitario/extra del cliente y calcule precios y totales desde la BD."""
    _, h_cli = _create_account(
        db_session, "cli_price_sec02@azomalli.com", "9216667788", RolDeUsuario.CLIENTE, "Luis", "Seguridad"
    )

    prod_std = Producto(
        nombre="Pan Integral SEC02",
        descripcion="Pan salado sin personalización",
        precio_unitario=60.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.SALADO,
        es_temporada=False,
    )
    prod_custom = Producto(
        nombre="Concha Premium SEC02",
        descripcion="Concha con extras definidos en servidor",
        precio_unitario=22.00,
        es_personalizable=True,
        sabor={"opciones": ["Vainilla", "Chocolate"]},
        topping={
            "opciones": [
                {"label": "Sin topping", "extra": 0},
                {"label": "Chispas", "extra": 3},
                {"label": "Nuez", "extra": 6},
            ]
        },
        relleno={
            "opciones": [
                {"label": "Sin relleno", "extra": 0},
                {"label": "Crema pastelera", "extra": 7},
            ]
        },
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add_all([prod_std, prod_custom])
    db_session.commit()

    # 1. Cliente envía precios manipulados (negativos, centavos y extra alterado) -> servidor calcula precios reales
    res_tampered = client.post(
        '/api/orders',
        json={
            "fecha_entrega": "2026-12-20",
            "pago": "TRANSFERENCIA",
            "items": [
                {
                    "producto_id": prod_std.producto_id,
                    "cantidad": 2,
                    "precio_unitario": 0.01,
                },
                {
                    "producto_id": prod_custom.producto_id,
                    "cantidad": 3,
                    "precio_unitario": -50.00,
                    "sabor": {"opcion": "Chocolate", "extra": -20},
                    "topping": {"opcion": "Nuez", "extra": 0},
                    "relleno": {"opcion": "Crema pastelera", "extra": -100},
                },
            ],
        },
        headers=h_cli,
    )
    assert res_tampered.status_code == 201
    pedido = res_tampered.get_json()["pedido"]
    # Esperado: (2 * 60.00) + (3 * (22.00 + 6.00 + 7.00)) = 120.00 + 105.00 = 225.00
    assert pedido["monto_total"] == 225.00

    detalles = {d["producto_id"]: d for d in pedido["detalles"]}
    assert detalles[prod_std.producto_id]["precio_unitario"] == 60.00
    assert detalles[prod_custom.producto_id]["precio_unitario"] == 35.00
    assert detalles[prod_custom.producto_id]["topping"]["extra"] == 6.0
    assert detalles[prod_custom.producto_id]["relleno"]["extra"] == 7.0

    # 2. Opción de personalización no registrada en el producto -> 400
    res_invalid_opt = client.post(
        '/api/orders',
        json={
            "fecha_entrega": "2026-12-20",
            "pago": "EFECTIVO",
            "items": [
                {
                    "producto_id": prod_custom.producto_id,
                    "cantidad": 1,
                    "topping": "Oro comestible",
                }
            ],
        },
        headers=h_cli,
    )
    assert res_invalid_opt.status_code == 400

    # 3. Intentar personalizar un producto con es_personalizable=False -> 400
    res_non_custom = client.post(
        '/api/orders',
        json={
            "fecha_entrega": "2026-12-20",
            "pago": "EFECTIVO",
            "items": [
                {
                    "producto_id": prod_std.producto_id,
                    "cantidad": 1,
                    "sabor": "Chocolate",
                }
            ],
        },
        headers=h_cli,
    )
    assert res_non_custom.status_code == 400


def test_create_order_rejects_past_and_too_far_delivery_dates(client, db_session):
    """Valida que POST /api/orders rechace fechas pasadas o que excedan ORDER_MAX_ADVANCE_DAYS."""
    _, h_cli = _create_account(
        db_session, "cli_date_bounds@azomalli.com", "9217000001", RolDeUsuario.CLIENTE, "Carla", "Fechas"
    )
    prod = Producto(
        nombre="Concha Fecha",
        descripcion="Pan dulce",
        precio_unitario=20.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add(prod)
    db_session.commit()

    hoy = get_business_today()
    ayer = (hoy - datetime.timedelta(days=1)).isoformat()
    muy_lejos = (hoy + datetime.timedelta(days=120)).isoformat()

    res_past = client.post(
        '/api/orders',
        json={"items": [{"producto_id": prod.producto_id, "cantidad": 1}], "fecha_entrega": ayer},
        headers=h_cli,
    )
    assert res_past.status_code == 400
    assert "anterior a hoy" in res_past.get_json()["error"].lower()

    res_far = client.post(
        '/api/orders',
        json={"items": [{"producto_id": prod.producto_id, "cantidad": 1}], "fecha_entrega": muy_lejos},
        headers=h_cli,
    )
    assert res_far.status_code == 400
    assert "exceder" in res_far.get_json()["error"].lower()

    res_today = client.post(
        '/api/orders',
        json={"items": [{"producto_id": prod.producto_id, "cantidad": 1}], "fecha_entrega": hoy.isoformat()},
        headers=h_cli,
    )
    assert res_today.status_code == 201
    ped = res_today.get_json()["pedido"]
    assert ped["esta_vencido"] is False
    assert ped["vence_hoy"] is True
    assert ped["situacion_entrega"] == "HOY"


def test_overdue_order_fields_reschedule_and_operational_sorting(client, db_session):
    """Verifica cálculo derivado de vencimiento, ordenamiento operativo y reprogramación administrativa."""
    c_cli, h_cli = _create_account(
        db_session, "cli_overdue@azomalli.com", "9217000002", RolDeUsuario.CLIENTE, "Raúl", "Vencido"
    )
    _, h_admin = _create_account(
        db_session, "admin_overdue@azomalli.com", "9217000099", RolDeUsuario.ADMINISTRADOR, "Admin", "Vencido"
    )

    hoy = get_business_today()
    ped_vencido = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=5),
        fecha_entrega=hoy - datetime.timedelta(days=3),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=150.00,
    )
    ped_hoy = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=1),
        fecha_entrega=hoy,
        lugar_entrega="Panadería",
        estado=EstadoPedido.LISTO_PARA_RECOGER,
        pago=MetodoDePago.EFECTIVO,
        monto_total=95.00,
    )
    ped_proximo = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy,
        fecha_entrega=hoy + datetime.timedelta(days=4),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=210.00,
    )
    ped_entregado_pasado = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=10),
        fecha_entrega=hoy - datetime.timedelta(days=8),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=80.00,
    )
    db_session.add_all([ped_vencido, ped_hoy, ped_proximo, ped_entregado_pasado])
    db_session.commit()

    # 1. Consultar detalle de pedido vencido y entregado pasado
    d_venc = client.get(f'/api/orders/{ped_vencido.pedido_id}', headers=h_cli).get_json()["pedido"]
    assert d_venc["esta_vencido"] is True
    assert d_venc["dias_retraso"] == 3
    assert d_venc["situacion_entrega"] == "VENCIDO"

    d_ent = client.get(f'/api/orders/{ped_entregado_pasado.pedido_id}', headers=h_cli).get_json()["pedido"]
    assert d_ent["esta_vencido"] is False
    assert d_ent["dias_retraso"] == 0
    assert d_ent["situacion_entrega"] == "FINALIZADO"

    # 2. Filtros situacion=VENCIDO / HOY y orden=operativo
    res_venc = client.get('/api/orders?situacion=VENCIDO', headers=h_cli)
    assert res_venc.status_code == 200
    assert [o["pedido_id"] for o in res_venc.get_json()["orders"]] == [ped_vencido.pedido_id]

    res_hoy = client.get('/api/orders?situacion=HOY', headers=h_cli)
    assert res_hoy.status_code == 200
    assert [o["pedido_id"] for o in res_hoy.get_json()["orders"]] == [ped_hoy.pedido_id]

    res_op = client.get('/api/orders?orden=operativo', headers=h_cli)
    assert res_op.status_code == 200
    op_ids = [o["pedido_id"] for o in res_op.get_json()["orders"]]
    assert op_ids == [
        ped_vencido.pedido_id,
        ped_hoy.pedido_id,
        ped_proximo.pedido_id,
        ped_entregado_pasado.pedido_id,
    ]

    # 3. Reprogramar: cliente -> 403, fecha pasada -> 400, terminal -> 409, admin fecha válida -> 200
    nueva_fecha = (hoy + datetime.timedelta(days=2)).isoformat()
    res_cli_forb = client.patch(
        f'/api/orders/{ped_vencido.pedido_id}/reschedule',
        json={"fecha_entrega": nueva_fecha},
        headers=h_cli,
    )
    assert res_cli_forb.status_code == 403

    res_past_resch = client.patch(
        f'/api/orders/{ped_vencido.pedido_id}/reschedule',
        json={"fecha_entrega": (hoy - datetime.timedelta(days=1)).isoformat()},
        headers=h_admin,
    )
    assert res_past_resch.status_code == 400

    res_term_resch = client.patch(
        f'/api/orders/{ped_entregado_pasado.pedido_id}/reschedule',
        json={"fecha_entrega": nueva_fecha},
        headers=h_admin,
    )
    assert res_term_resch.status_code == 409

    with patch(
        'app.blueprints.orders.routes.send_order_status_whatsapp',
        return_value={"sent": True, "reason": None},
    ) as mock_wa:
        res_ok = client.patch(
            f'/api/orders/{ped_vencido.pedido_id}/reschedule',
            json={"fecha_entrega": nueva_fecha, "motivo": "Acordado por WhatsApp"},
            headers=h_admin,
        )
    assert res_ok.status_code == 200
    body_ok = res_ok.get_json()
    ped_ok = body_ok["pedido"]
    assert ped_ok["fecha_entrega"] == nueva_fecha
    assert ped_ok["fecha_entrega_original"] == (hoy - datetime.timedelta(days=3)).isoformat()
    assert ped_ok["reprogramado_veces"] == 1
    assert ped_ok["motivo_resolucion"] == "Acordado por WhatsApp"
    assert ped_ok["esta_vencido"] is False
    assert ped_ok["dias_retraso"] == 0
    assert body_ok["whatsapp_notification"]["sent"] is True
    mock_wa.assert_called_once()


def test_expire_overdue_unpaid_orders_protects_cash_and_approved_payments(client, db_session):
    """Verifica que POST /api/orders/expire-unpaid solo cancele TRANSFERENCIA impagos en PENDIENTE vencidos."""
    c_cli, h_cli = _create_account(
        db_session, "cli_expire@azomalli.com", "9217000010", RolDeUsuario.CLIENTE, "Elena", "Expire"
    )
    _, h_admin = _create_account(
        db_session, "admin_expire@azomalli.com", "9217000090", RolDeUsuario.ADMINISTRADOR, "Admin", "Expire"
    )

    hoy = get_business_today()
    ayer = hoy - datetime.timedelta(days=2)

    ped_mp_pend = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=ayer,
        fecha_entrega=ayer,
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=100.00,
    )
    ped_mp_rej = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=ayer,
        fecha_entrega=ayer,
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.RECHAZADO,
        monto_total=110.00,
    )
    ped_mp_ok = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=ayer,
        fecha_entrega=ayer,
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.APROBADO,
        monto_total=120.00,
    )
    ped_cash = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=ayer,
        fecha_entrega=ayer,
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=130.00,
    )
    ped_ready_unpaid = Pedido(
        cuenta_id=c_cli.cuenta_id,
        fecha_pedido=ayer,
        fecha_entrega=ayer,
        lugar_entrega="Panadería",
        estado=EstadoPedido.LISTO_PARA_RECOGER,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=140.00,
    )
    db_session.add_all([ped_mp_pend, ped_mp_rej, ped_mp_ok, ped_cash, ped_ready_unpaid])
    db_session.commit()

    # Cliente no puede ejecutar expire-unpaid -> 403
    assert client.post('/api/orders/expire-unpaid', headers=h_cli).status_code == 403

    # Admin ejecuta expire-unpaid -> cancela solo ped_mp_pend y ped_mp_rej
    res = client.post('/api/orders/expire-unpaid', headers=h_admin)
    assert res.status_code == 200
    body = res.get_json()
    cancelled_ids = {o["pedido_id"] for o in body["cancelled_orders"]}
    assert ped_mp_pend.pedido_id in cancelled_ids
    assert ped_mp_rej.pedido_id in cancelled_ids
    assert ped_mp_ok.pedido_id not in cancelled_ids
    assert ped_cash.pedido_id not in cancelled_ids
    assert ped_ready_unpaid.pedido_id not in cancelled_ids

    db_session.expire_all()
    assert db_session.get(Pedido, ped_mp_pend.pedido_id).estado == EstadoPedido.CANCELADO
    assert db_session.get(Pedido, ped_mp_pend.pedido_id).motivo_resolucion == "EXPIRADO_SIN_PAGO"
    assert db_session.get(Pedido, ped_mp_ok.pedido_id).estado == EstadoPedido.PENDIENTE
    assert db_session.get(Pedido, ped_cash.pedido_id).estado == EstadoPedido.PENDIENTE
    assert db_session.get(Pedido, ped_ready_unpaid.pedido_id).estado == EstadoPedido.LISTO_PARA_RECOGER

    # Idempotente en segunda ejecución
    res2 = client.post('/api/orders/expire-unpaid', headers=h_admin)
    assert res2.status_code == 200
    assert res2.get_json()["cancelled_count"] == 0
