import datetime
import pytest
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.producto import Producto
from app.models.pedido import Pedido
from app.models.detalle_pedido import DetallePedido
from app.models.enums import RolDeUsuario, EstadoPedido, MetodoDePago, CategoriaProducto
from app.services import authenticate_user


def _create_user_and_headers(db_session, email, password, rol, nombre="Usuario", primer_apellido="Prueba"):
    persona = Persona(
        nombre=nombre,
        primer_apellido=primer_apellido,
        fecha_registro=datetime.date.today(),
    )
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email=email,
        telefono="5512345678",
        rol=rol,
        persona_id=persona.persona_id,
    )
    cuenta.set_password(password)
    db_session.add(cuenta)
    db_session.commit()

    token, _ = authenticate_user(email, password)
    return cuenta, {"Authorization": f"Bearer {token}"}


def test_clients_endpoints_require_admin_auth(client, db_session):
    """Verifica que /api/clients exija JWT (401) y rol ADMINISTRADOR (403 para CLIENTE)."""
    # Sin token -> 401
    res_unauth = client.get('/api/clients')
    assert res_unauth.status_code == 401

    # Con token CLIENTE -> 403
    _, client_headers = _create_user_and_headers(
        db_session, "cliente_no_admin@example.com", "Cliente123!", RolDeUsuario.CLIENTE
    )
    res_forbidden_list = client.get('/api/clients', headers=client_headers)
    assert res_forbidden_list.status_code == 403

    res_forbidden_post = client.post('/api/clients', json={}, headers=client_headers)
    assert res_forbidden_post.status_code == 403

    # Con token ADMINISTRADOR -> 200
    _, admin_headers = _create_user_and_headers(
        db_session, "admin_clients_auth@azomalli.com", "Admin123!", RolDeUsuario.ADMINISTRADOR
    )
    res_ok = client.get('/api/clients', headers=admin_headers)
    assert res_ok.status_code == 200
    body = res_ok.get_json()
    assert body["success"] is True
    assert isinstance(body["clients"], list)


def test_create_client_success_and_validations(client, db_session):
    """Verifica la creación de clientes y las validaciones de nombre, email, teléfono y contraseña."""
    _, admin_headers = _create_user_and_headers(
        db_session, "admin_clients_create@azomalli.com", "Admin123!", RolDeUsuario.ADMINISTRADOR
    )

    # 1. Creación exitosa
    payload = {
        "nombre": "Lucía",
        "primer_apellido": "Torres",
        "segundo_apellido": "Rivera",
        "email": "lucia.torres@example.com",
        "telefono": "5548201936",
        "password": "Password123",
    }
    res = client.post('/api/clients', json=payload, headers=admin_headers)
    assert res.status_code == 201
    body = res.get_json()
    assert body["success"] is True
    created = body["client"]
    assert created["nombre"] == "Lucía"
    assert created["primer_apellido"] == "Torres"
    assert created["segundo_apellido"] == "Rivera"
    assert created["nombre_completo"] == "Lucía Torres Rivera"
    assert created["email"] == "lucia.torres@example.com"
    assert created["telefono"] == "5548201936"
    assert created["total_pedidos"] == 0
    assert created["importe_total"] == 0.0
    assert created["codigo_cliente"].startswith("CLI-")
    assert "password" not in created

    # La cuenta creada puede iniciar sesión
    token, cuenta_login = authenticate_user("lucia.torres@example.com", "Password123")
    assert token is not None
    assert cuenta_login["email"] == "lucia.torres@example.com"

    # 2. Correo duplicado -> 400
    res_dup = client.post('/api/clients', json=payload, headers=admin_headers)
    assert res_dup.status_code == 400
    assert "registrado" in res_dup.get_json()["error"].lower()

    # 3. Teléfono inválido (no 10 dígitos) -> 400
    bad_phone = {**payload, "email": "otro1@example.com", "telefono": "55-1234"}
    res_phone = client.post('/api/clients', json=bad_phone, headers=admin_headers)
    assert res_phone.status_code == 400

    # 4. Contraseña débil (< 8 chars o sin números) -> 400
    bad_pass = {**payload, "email": "otro2@example.com", "password": "sololetters"}
    res_pass = client.post('/api/clients', json=bad_pass, headers=admin_headers)
    assert res_pass.status_code == 400

    # 5. Email inválido -> 400
    bad_email = {**payload, "email": "correo-invalido"}
    res_email = client.post('/api/clients', json=bad_email, headers=admin_headers)
    assert res_email.status_code == 400


def test_list_clients_metrics_search_and_filters(client, db_session):
    """Verifica el cálculo de pedidos, importe excluyendo cancelados, búsqueda y filtros."""
    _, admin_headers = _create_user_and_headers(
        db_session, "admin_clients_metrics@azomalli.com", "Admin123!", RolDeUsuario.ADMINISTRADOR
    )
    cuenta_con_pedidos, _ = _create_user_and_headers(
        db_session,
        "sofia.pedidos@example.com",
        "Sofia123!",
        RolDeUsuario.CLIENTE,
        nombre="Sofía",
        primer_apellido="Mendoza",
    )
    cuenta_sin_pedidos, _ = _create_user_and_headers(
        db_session,
        "elena.nueva@example.com",
        "Elena123!",
        RolDeUsuario.CLIENTE,
        nombre="Elena",
        primer_apellido="Castro",
    )

    p1 = Pedido(
        cuenta_id=cuenta_con_pedidos.cuenta_id,
        fecha_pedido=datetime.date(2026, 10, 4),
        fecha_entrega=datetime.date(2026, 10, 6),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=200.00,
    )
    p2 = Pedido(
        cuenta_id=cuenta_con_pedidos.cuenta_id,
        fecha_pedido=datetime.date(2026, 9, 28),
        fecha_entrega=datetime.date(2026, 9, 30),
        lugar_entrega="Panadería",
        estado=EstadoPedido.ENTREGADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=150.50,
    )
    p3_cancelado = Pedido(
        cuenta_id=cuenta_con_pedidos.cuenta_id,
        fecha_pedido=datetime.date(2026, 9, 20),
        fecha_entrega=datetime.date(2026, 9, 22),
        lugar_entrega="Panadería",
        estado=EstadoPedido.CANCELADO,
        pago=MetodoDePago.EFECTIVO,
        monto_total=999.00,
    )
    db_session.add_all([p1, p2, p3_cancelado])
    db_session.commit()

    # Consultar detalle de Sofía
    res_detail = client.get(f'/api/clients/{cuenta_con_pedidos.cuenta_id}', headers=admin_headers)
    assert res_detail.status_code == 200
    sofia = res_detail.get_json()["client"]
    assert sofia["total_pedidos"] == 3
    assert sofia["pedidos_en_curso"] == 1
    # Importe excluye el pedido cancelado (200.00 + 150.50 = 350.50)
    assert sofia["importe_total"] == 350.50
    assert sofia["ultimo_pedido"] == "2026-10-04"
    assert len(sofia["pedidos"]) == 3

    # Búsqueda por correo
    res_search = client.get('/api/clients?search=elena.nueva', headers=admin_headers)
    assert res_search.status_code == 200
    found = res_search.get_json()["clients"]
    assert any(c["cuenta_id"] == cuenta_sin_pedidos.cuenta_id for c in found)
    assert not any(c["cuenta_id"] == cuenta_con_pedidos.cuenta_id for c in found)

    # Filtro con pedidos en curso
    res_in_progress = client.get('/api/clients?filter=in_progress', headers=admin_headers)
    assert res_in_progress.status_code == 200
    in_progress_ids = [c["cuenta_id"] for c in res_in_progress.get_json()["clients"]]
    assert cuenta_con_pedidos.cuenta_id in in_progress_ids
    assert cuenta_sin_pedidos.cuenta_id not in in_progress_ids

    # Filtro sin pedidos
    res_without = client.get('/api/clients?filter=without_orders', headers=admin_headers)
    assert res_without.status_code == 200
    without_ids = [c["cuenta_id"] for c in res_without.get_json()["clients"]]
    assert cuenta_sin_pedidos.cuenta_id in without_ids
    assert cuenta_con_pedidos.cuenta_id not in without_ids


def test_update_client_preserves_password_when_blank_and_updates_when_provided(client, db_session):
    """Verifica actualización de datos personales/contacto y comportamiento opcional de contraseña."""
    _, admin_headers = _create_user_and_headers(
        db_session, "admin_clients_edit@azomalli.com", "Admin123!", RolDeUsuario.ADMINISTRADOR
    )
    cuenta, _ = _create_user_and_headers(
        db_session,
        "diego.inicial@example.com",
        "ClaveInicial1",
        RolDeUsuario.CLIENTE,
        nombre="Diego",
        primer_apellido="Ramos",
    )

    # 1. Actualizar sin enviar nueva contraseña (debe conservar la actual)
    res_upd = client.put(
        f'/api/clients/{cuenta.cuenta_id}',
        json={
            "nombre": "Diego Arturo",
            "primer_apellido": "Ramos",
            "segundo_apellido": "López",
            "email": "diego.actualizado@example.com",
            "telefono": "5598765432",
            "password": "",
        },
        headers=admin_headers,
    )
    assert res_upd.status_code == 200
    updated = res_upd.get_json()["client"]
    assert updated["nombre_completo"] == "Diego Arturo Ramos López"
    assert updated["email"] == "diego.actualizado@example.com"
    assert updated["telefono"] == "5598765432"

    # Contraseña original sigue funcionando
    tok_old, _ = authenticate_user("diego.actualizado@example.com", "ClaveInicial1")
    assert tok_old is not None

    # 2. Actualizar cambiando la contraseña
    res_upd_pass = client.put(
        f'/api/clients/{cuenta.cuenta_id}',
        json={"password": "NuevaClave2026"},
        headers=admin_headers,
    )
    assert res_upd_pass.status_code == 200

    tok_old_after, _ = authenticate_user("diego.actualizado@example.com", "ClaveInicial1")
    tok_new_after, _ = authenticate_user("diego.actualizado@example.com", "NuevaClave2026")
    assert tok_old_after is None
    assert tok_new_after is not None

    # 3. Cliente inexistente -> 404
    res_404 = client.put('/api/clients/999999', json={"nombre": "Nadie"}, headers=admin_headers)
    assert res_404.status_code == 404


def test_deactivate_and_activate_client_lifecycle(client, db_session):
    """
    Verifica el ciclo de desactivación y reactivación de una cuenta de cliente:
    1. Al desactivar, activo=False, el cliente no puede iniciar sesión ni usar su perfil JWT, pero sus pedidos se conservan.
    2. Aparece en ?status=inactive y se oculta en ?status=active.
    3. Al reactivar, activo=True y recupera acceso a su cuenta.
    """
    _, admin_headers = _create_user_and_headers(
        db_session, "admin_clients_archive@azomalli.com", "Admin123!", RolDeUsuario.ADMINISTRADOR
    )
    cuenta, client_headers = _create_user_and_headers(
        db_session,
        "maria.archivar@example.com",
        "MariaPass123",
        RolDeUsuario.CLIENTE,
        nombre="María",
        primer_apellido="Vega",
    )

    pan = Producto(
        nombre="Concha para historial",
        descripcion="Pan artesanal",
        precio_unitario=25.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add(pan)
    db_session.flush()

    pedido = Pedido(
        cuenta_id=cuenta.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=2),
        lugar_entrega="Panadería · recogida sin costo",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        monto_total=50.00,
    )
    db_session.add(pedido)
    db_session.flush()

    detalle = DetallePedido(
        Pedido_pedido_id=pedido.pedido_id,
        Producto_producto_id=pan.producto_id,
        cantidad=2,
        precio_unitario=25.00,
    )
    db_session.add(detalle)
    db_session.commit()

    pedido_id = pedido.pedido_id
    cuenta_id = cuenta.cuenta_id

    # 1. Desactivar cliente
    res_deact = client.post(f'/api/clients/{cuenta_id}/deactivate', headers=admin_headers)
    assert res_deact.status_code == 200
    body = res_deact.get_json()
    assert body["success"] is True
    assert body["client"]["activo"] is False

    # Ya no puede iniciar sesión ni consultar su perfil con token previo
    tok_inactive, _ = authenticate_user("maria.archivar@example.com", "MariaPass123")
    assert tok_inactive is None
    res_profile_blocked = client.get('/api/auth/profile', headers=client_headers)
    assert res_profile_blocked.status_code == 403

    # Filtros por estado activo/desactivado
    res_active = client.get('/api/clients?status=active', headers=admin_headers)
    assert not any(c["cuenta_id"] == cuenta_id for c in res_active.get_json()["clients"])

    res_inactive = client.get('/api/clients?status=inactive', headers=admin_headers)
    assert any(c["cuenta_id"] == cuenta_id for c in res_inactive.get_json()["clients"])

    # Sus pedidos siguen intactos con su relación original
    res_order = client.get(f'/api/orders/{pedido_id}', headers=admin_headers)
    assert res_order.status_code == 200
    order_data = res_order.get_json()["pedido"]
    assert order_data["pedido_id"] == pedido_id
    assert order_data["cuenta_id"] == cuenta_id
    assert order_data["estado"] == "PENDIENTE"

    # 2. Reactivar cliente
    res_act = client.post(f'/api/clients/{cuenta_id}/activate', headers=admin_headers)
    assert res_act.status_code == 200
    assert res_act.get_json()["client"]["activo"] is True

    # Vuelve a poder iniciar sesión y usar su perfil
    tok_restored, _ = authenticate_user("maria.archivar@example.com", "MariaPass123")
    assert tok_restored is not None
    res_profile_ok = client.get('/api/auth/profile', headers={"Authorization": f"Bearer {tok_restored}"})
    assert res_profile_ok.status_code == 200
