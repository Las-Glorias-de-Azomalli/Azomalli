import datetime
import io
from unittest.mock import patch
import pytest
from app.models.producto import Producto
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.enums import CategoriaProducto, RolDeUsuario
from app.services import authenticate_user


def test_get_docs_swagger(client):
    """Verifica que la documentación Swagger o la redirección raíz funcione."""
    res = client.get('/docs')
    assert res.status_code in [200, 302]


def test_get_products_empty_or_list(client, db_session):
    """Verifica la respuesta del catálogo /api/products con código 200 y formato lista."""
    res = client.get('/api/products')
    assert res.status_code == 200
    body = res.get_json()
    assert body["success"] is True
    assert isinstance(body["products"], list)


def test_get_products_with_filter_category(client, db_session):
    """Verifica el filtro por categoría (?category=DULCE)."""
    # Insertar producto de prueba en la sesión
    pan_dulce = Producto(
        nombre="Pan Dulce Test",
        descripcion="Test concha",
        precio_unitario=15.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False
    )
    pan_salado = Producto(
        nombre="Bolillo Test",
        descripcion="Test bolillo",
        precio_unitario=6.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.SALADO,
        es_temporada=False
    )
    db_session.add_all([pan_dulce, pan_salado])
    db_session.commit()

    # Consultar filtro DULCE
    res = client.get('/api/products?category=DULCE')
    assert res.status_code == 200
    data = res.get_json()["products"]
    assert len(data) >= 1
    assert all(p['categoria'] == 'DULCE' for p in data)

    # Consultar filtro SALADO
    res_salado = client.get('/api/products?category=SALADO')
    assert res_salado.status_code == 200
    data_salado = res_salado.get_json()["products"]
    assert len(data_salado) >= 1
    assert all(p['categoria'] == 'SALADO' for p in data_salado)


def test_get_product_by_id_found_and_not_found(client, db_session):
    """Verifica consultar un producto específico por ID."""
    pan = Producto(
        nombre="Rol de Canela Test",
        descripcion="Con glaseado",
        precio_unitario=25.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=True
    )
    db_session.add(pan)
    db_session.commit()

    # ID existente
    res = client.get(f'/api/products/{pan.producto_id}')
    assert res.status_code == 200
    item = res.get_json()["product"]
    assert item["nombre"] == "Rol de Canela Test"
    assert item["es_temporada"] is True

    # ID no existente
    res_404 = client.get('/api/products/9999999')
    assert res_404.status_code == 404


def _create_admin_headers(db_session, email="admin_products_test@azomalli.com", telefono="9219000001"):
    """Helper para crear (o reutilizar) una cuenta ADMINISTRADOR y retornar sus headers JWT."""
    cuenta = Cuenta.query.filter_by(email=email).first()
    if not cuenta:
        persona = Persona(nombre="Admin", primer_apellido="Productos", fecha_registro=datetime.date.today())
        db_session.add(persona)
        db_session.flush()
        cuenta = Cuenta(
            email=email,
            telefono=telefono,
            rol=RolDeUsuario.ADMINISTRADOR,
            persona_id=persona.persona_id,
            activo=True,
        )
        cuenta.set_password("AdminPass123!")
        db_session.add(cuenta)
        db_session.commit()

    token, _ = authenticate_user(email, "AdminPass123!")
    return {"Authorization": f"Bearer {token}"}


def test_create_product_success_and_validation(client, db_session):
    """Verifica la creación exitosa de un producto y sus validaciones (requiere ADMINISTRADOR)."""
    admin_headers = _create_admin_headers(db_session, "admin_create_prod@azomalli.com", "9219000002")

    # 1. Creación exitosa
    payload = {
        "nombre": "Concha de Vainilla Artesanal",
        "descripcion": "Concha esponjosa tradicional mexicana.",
        "precio_unitario": 28.50,
        "categoria": "DULCE",
        "imagen_url": "https://example.com/concha.jpg",
        "es_personalizable": True,
        "es_temporada": False,
        "activo": True,
        "sabor": {"opciones": ["Vainilla", "Chocolate"]},
        "ingredientes": "Harina de trigo, leche, mantequilla, azúcar, levadura y vainilla.",
        "peso": "90 g por pieza",
        "unidad": "Pieza"
    }
    res = client.post('/api/products', json=payload, headers=admin_headers)
    assert res.status_code == 201
    body = res.get_json()
    assert body["success"] is True
    prod = body["product"]
    assert prod["nombre"] == "Concha de Vainilla Artesanal"
    assert prod["precio_unitario"] == 28.50
    assert prod["categoria"] == "DULCE"
    assert prod["activo"] is True
    assert prod["es_personalizable"] is True

    # 2. Validación de campos obligatorios faltantes
    res_no_nombre = client.post('/api/products', json={
        "descripcion": "Sin nombre",
        "precio_unitario": 20.0,
        "categoria": "DULCE"
    }, headers=admin_headers)
    assert res_no_nombre.status_code == 400

    res_no_price = client.post('/api/products', json={
        "nombre": "Pan Sin Precio",
        "descripcion": "Descripción válida",
        "categoria": "SALADO"
    }, headers=admin_headers)
    assert res_no_price.status_code == 400

    # 3. Validación de precio negativo o cero
    res_bad_price = client.post('/api/products', json={
        "nombre": "Pan Precio Negativo",
        "descripcion": "Descripción válida",
        "precio_unitario": -5.0,
        "categoria": "DULCE"
    }, headers=admin_headers)
    assert res_bad_price.status_code == 400

    # 4. Validación de categoría inválida
    res_bad_cat = client.post('/api/products', json={
        "nombre": "Pan Categoría Rara",
        "descripcion": "Descripción válida",
        "precio_unitario": 15.0,
        "categoria": "INVALIDA"
    }, headers=admin_headers)
    assert res_bad_cat.status_code == 400


def test_update_product_success_and_errors(client, db_session):
    """Verifica actualización de producto existente (requiere ADMINISTRADOR)."""
    admin_headers = _create_admin_headers(db_session, "admin_update_prod@azomalli.com", "9219000003")

    pan = Producto(
        nombre="Baguette Rústica",
        descripcion="Baguette crujiente",
        precio_unitario=35.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.SALADO,
        es_temporada=False
    )
    db_session.add(pan)
    db_session.commit()

    # 1. Actualización válida
    update_data = {
        "nombre": "Baguette Rústica de Masa Madre",
        "precio_unitario": 42.0,
        "es_temporada": True
    }
    res = client.put(f'/api/products/{pan.producto_id}', json=update_data, headers=admin_headers)
    assert res.status_code == 200
    updated = res.get_json()["product"]
    assert updated["nombre"] == "Baguette Rústica de Masa Madre"
    assert updated["precio_unitario"] == 42.0
    assert updated["es_temporada"] is True
    assert updated["categoria"] == "SALADO"

    # 2. Actualizar producto inexistente
    res_404 = client.put('/api/products/999999', json={"nombre": "Fantasma"}, headers=admin_headers)
    assert res_404.status_code == 404

    # 3. Actualizar con nombre vacío (400)
    res_bad = client.put(f'/api/products/{pan.producto_id}', json={"nombre": "   "}, headers=admin_headers)
    assert res_bad.status_code == 400


def test_archive_and_restore_product_lifecycle(client, db_session):
    """
    Verifica el ciclo de vida de archivado y reactivación de un producto:
    1. Producto activo visible en catálogo público.
    2. Al archivar, ya no aparece en catálogo público.
    3. Aparece al filtrar con status=archived.
    4. Al reactivar, vuelve a aparecer en catálogo público.
    """
    admin_headers = _create_admin_headers(db_session, "admin_archive_prod@azomalli.com", "9219000004")

    pan = Producto(
        nombre="Panqué de Limón Temporal",
        descripcion="Panqué glaseado con jugo de limón fresco",
        precio_unitario=65.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=True
    )
    db_session.add(pan)
    db_session.commit()

    # 1. Visible en catálogo público inicial
    res_init = client.get('/api/products')
    assert any(p["producto_id"] == pan.producto_id for p in res_init.get_json()["products"])

    # 2. Archivar el producto
    res_archive = client.post(f'/api/products/{pan.producto_id}/archive', headers=admin_headers)
    assert res_archive.status_code == 200
    assert res_archive.get_json()["product"]["activo"] is False

    # 3. Ya no debe aparecer en el catálogo público activo
    res_after_archive = client.get('/api/products')
    assert not any(p["producto_id"] == pan.producto_id for p in res_after_archive.get_json()["products"])

    # 4. Sí debe aparecer al filtrar por status=archived
    res_archived_list = client.get('/api/products?status=archived')
    assert any(p["producto_id"] == pan.producto_id for p in res_archived_list.get_json()["products"])

    # 5. Reactivar el producto
    res_restore = client.post(f'/api/products/{pan.producto_id}/restore', headers=admin_headers)
    assert res_restore.status_code == 200
    assert res_restore.get_json()["product"]["activo"] is True

    # 6. Vuelve a aparecer en catálogo público
    res_final = client.get('/api/products')
    assert any(p["producto_id"] == pan.producto_id for p in res_final.get_json()["products"])


def test_search_and_filter_products(client, db_session):
    """Verifica filtros combinados por búsqueda de texto y código."""
    p1 = Producto(
        nombre="Dona Glaseada Especial",
        descripcion="Dona esponjosa con glaseado de vainilla",
        precio_unitario=18.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False
    )
    p2 = Producto(
        nombre="Empanada de Mole",
        descripcion="Empanada salada rellena de mole poblano artesanal",
        precio_unitario=32.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.SALADO,
        es_temporada=False
    )
    db_session.add_all([p1, p2])
    db_session.commit()

    # Buscar por palabra "Glaseada"
    res_search = client.get('/api/products?search=Glaseada')
    assert res_search.status_code == 200
    items = res_search.get_json()["products"]
    assert any(p["producto_id"] == p1.producto_id for p in items)
    assert not any(p["producto_id"] == p2.producto_id for p in items)

    # Buscar por código PAN-00X
    code = f"PAN-{p2.producto_id:03d}"
    res_code = client.get(f'/api/products?search={code}')
    assert res_code.status_code == 200
    items_code = res_code.get_json()["products"]
    assert any(p["producto_id"] == p2.producto_id for p in items_code)


def test_admin_role_authorization_for_product_crud(client, db_session):
    """Verifica que un usuario con rol CLIENTE reciba 403 al intentar modificar el catálogo, mientras que ADMINISTRADOR tiene permiso."""
    p_client = Persona(nombre="Cliente", primer_apellido="Normal", fecha_registro=datetime.date.today())
    p_admin = Persona(nombre="Admin", primer_apellido="Azomalli", fecha_registro=datetime.date.today())
    db_session.add_all([p_client, p_admin])
    db_session.flush()

    c_client = Cuenta(
        email="cliente_crud@azomalli.com",
        telefono="9211112222",
        rol=RolDeUsuario.CLIENTE,
        persona_id=p_client.persona_id
    )
    c_client.set_password("Cliente123!")

    c_admin = Cuenta(
        email="admin_crud@azomalli.com",
        telefono="9213334444",
        rol=RolDeUsuario.ADMINISTRADOR,
        persona_id=p_admin.persona_id
    )
    c_admin.set_password("Admin123!")
    db_session.add_all([c_client, c_admin])
    db_session.commit()

    client_token, _ = authenticate_user("cliente_crud@azomalli.com", "Cliente123!")
    admin_token, _ = authenticate_user("admin_crud@azomalli.com", "Admin123!")

    client_headers = {"Authorization": f"Bearer {client_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    payload = {
        "nombre": "Pan Exclusivo Admin",
        "descripcion": "Creado por administrador autenticado",
        "precio_unitario": 35.0,
        "categoria": "DULCE"
    }

    # Cliente recibe 403
    res_forbidden = client.post('/api/products', json=payload, headers=client_headers)
    assert res_forbidden.status_code == 403

    # Administrador recibe 201
    res_allowed = client.post('/api/products', json=payload, headers=admin_headers)
    assert res_allowed.status_code == 201
    prod_id = res_allowed.get_json()["product"]["producto_id"]

    # Cliente no puede archivar (403)
    res_arch_forbidden = client.post(f'/api/products/{prod_id}/archive', headers=client_headers)
    assert res_arch_forbidden.status_code == 403

    # Administrador sí puede archivar (200)
    res_arch_allowed = client.post(f'/api/products/{prod_id}/archive', headers=admin_headers)
    assert res_arch_allowed.status_code == 200


def test_update_product_with_relative_image_url_and_free_price(client, db_session):
    """Verifica que un producto con imagen_url relativa (/images/placeholder.svg) pueda editarse con cualquier precio."""
    admin_headers = _create_admin_headers(db_session, "admin_rel_img@azomalli.com", "9219000005")

    created = client.post('/api/products', json={
        "nombre": "Concha especial",
        "descripcion": "Concha artesanal recién horneada.",
        "precio_unitario": 68.01,
        "categoria": "DULCE"
    }, headers=admin_headers)
    assert created.status_code == 201
    prod = created.get_json()["product"]
    assert prod["imagen_url"] == "/images/placeholder.svg"

    res_update = client.put(f'/api/products/{prod["producto_id"]}', json={
        "nombre": "Concha especial",
        "descripcion": "Concha artesanal recién horneada.",
        "precio_unitario": 68.00,
        "categoria": "DULCE",
        "imagen_url": "/images/placeholder.svg"
    }, headers=admin_headers)
    assert res_update.status_code == 200
    updated = res_update.get_json()["product"]
    assert updated["precio_unitario"] == 68.0
    assert updated["imagen_url"] == "/images/placeholder.svg"


def test_upload_product_image_validation_and_cloudinary_flow(client, app, db_session):
    """Verifica validación, autorización, error de configuración (503) y subida exitosa a Cloudinary."""
    admin_headers = _create_admin_headers(db_session, "admin_upload_img@azomalli.com", "9219000006")
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32

    # 1. Sin archivo adjunto -> 400
    res_missing = client.post(
        '/api/products/upload-image',
        data={},
        content_type='multipart/form-data',
        headers=admin_headers,
    )
    assert res_missing.status_code == 400

    # 2. Formato no soportado (.txt) -> 400
    res_bad_ext = client.post(
        '/api/products/upload-image',
        data={'image': (io.BytesIO(b'texto plano'), 'notas.txt')},
        content_type='multipart/form-data',
        headers=admin_headers,
    )
    assert res_bad_ext.status_code == 400

    # 3. Extensión .png pero firma binaria inválida -> 400
    res_bad_bytes = client.post(
        '/api/products/upload-image',
        data={'image': (io.BytesIO(b'no es una imagen real'), 'falso.png')},
        content_type='multipart/form-data',
        headers=admin_headers,
    )
    assert res_bad_bytes.status_code == 400

    # 4. Sin credenciales de Cloudinary configuradas -> 503
    prev_cfg = {
        k: app.config.get(k)
        for k in ("CLOUDINARY_URL", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")
    }
    try:
        app.config["CLOUDINARY_URL"] = ""
        app.config["CLOUDINARY_CLOUD_NAME"] = ""
        app.config["CLOUDINARY_API_KEY"] = ""
        app.config["CLOUDINARY_API_SECRET"] = ""

        res_unconfigured = client.post(
            '/api/products/upload-image',
            data={'image': (io.BytesIO(valid_png), 'concha.png')},
            content_type='multipart/form-data',
            headers=admin_headers,
        )
        assert res_unconfigured.status_code == 503

        # 5. Subida exitosa a Cloudinary cuando está configurado -> 200
        app.config["CLOUDINARY_CLOUD_NAME"] = "azomalli_cloud"
        app.config["CLOUDINARY_API_KEY"] = "123456"
        app.config["CLOUDINARY_API_SECRET"] = "secret_xyz"

        mock_cloudinary = type("MockCloudinary", (), {})()
        mock_uploader = type("MockUploader", (), {})()

        with patch('app.cloudinary_service.cloudinary', mock_cloudinary):
            with patch.object(
                mock_uploader,
                'upload',
                create=True,
                return_value={
                    "secure_url": "https://res.cloudinary.com/azomalli_cloud/image/upload/v1/azomalli/productos/concha.png",
                    "public_id": "azomalli/productos/concha"
                }
            ) as mock_upload_fn:
                mock_cloudinary.uploader = mock_uploader
                res_ok = client.post(
                    '/api/products/upload-image',
                    data={'image': (io.BytesIO(valid_png), 'concha.png')},
                    content_type='multipart/form-data',
                    headers=admin_headers,
                )

        assert res_ok.status_code == 200
        body = res_ok.get_json()
        assert body["success"] is True
        assert body["url"] == "https://res.cloudinary.com/azomalli_cloud/image/upload/v1/azomalli/productos/concha.png"
        assert body["imagen_url"] == body["url"]
        assert mock_upload_fn.called
    finally:
        app.config.update(prev_cfg)


def test_upload_product_image_forbidden_for_client_role(client, db_session):
    """Verifica que un usuario con rol CLIENTE no pueda subir imágenes de productos (403)."""
    p_client = Persona(nombre="Cliente", primer_apellido="Upload", fecha_registro=datetime.date.today())
    db_session.add(p_client)
    db_session.flush()

    c_client = Cuenta(
        email="cliente_upload@azomalli.com",
        telefono="9215556666",
        rol=RolDeUsuario.CLIENTE,
        persona_id=p_client.persona_id
    )
    c_client.set_password("Cliente123!")
    db_session.add(c_client)
    db_session.commit()

    client_token, _ = authenticate_user("cliente_upload@azomalli.com", "Cliente123!")
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32

    res = client.post(
        '/api/products/upload-image',
        data={'image': (io.BytesIO(valid_png), 'concha.png')},
        content_type='multipart/form-data',
        headers={"Authorization": f"Bearer {client_token}"}
    )
    assert res.status_code == 403


def test_product_write_endpoints_require_auth_and_active_admin(client, db_session):
    """SEC-01: Verifica que todos los endpoints de escritura y subida de productos rechacen peticiones sin JWT (401), tokens inválidos (401/422), rol CLIENTE (403) y administradores desactivados (403)."""
    pan = Producto(
        nombre="Pan Protegido SEC01",
        descripcion="Producto de prueba de autorización",
        precio_unitario=25.0,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add(pan)
    db_session.commit()

    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    payload = {
        "nombre": "Pan No Autorizado",
        "descripcion": "Intento sin JWT",
        "precio_unitario": 10.0,
        "categoria": "DULCE",
    }

    # 1. Sin Authorization header -> 401 en todos los endpoints de escritura y upload
    assert client.post('/api/products', json=payload).status_code == 401
    assert client.put(f'/api/products/{pan.producto_id}', json={"precio_unitario": 1.0}).status_code == 401
    assert client.patch(f'/api/products/{pan.producto_id}', json={"precio_unitario": 1.0}).status_code == 401
    assert client.post(f'/api/products/{pan.producto_id}/archive').status_code == 401
    assert client.post(f'/api/products/{pan.producto_id}/restore').status_code == 401
    assert client.delete(f'/api/products/{pan.producto_id}').status_code == 401
    assert client.post(
        '/api/products/upload-image',
        data={'image': (io.BytesIO(valid_png), 'unauth.png')},
        content_type='multipart/form-data',
    ).status_code == 401

    # 2. Token JWT malformado/inválido -> 401 o 422 (nunca 2xx)
    bad_headers = {"Authorization": "Bearer token.invalido.corrupto"}
    assert client.post('/api/products', json=payload, headers=bad_headers).status_code in (401, 422)
    assert client.put(f'/api/products/{pan.producto_id}', json={"precio_unitario": 1.0}, headers=bad_headers).status_code in (401, 422)

    # 3. Administrador desactivado conserva JWT previo pero debe recibir 403
    p_adm = Persona(nombre="Admin", primer_apellido="Inactivo", fecha_registro=datetime.date.today())
    db_session.add(p_adm)
    db_session.flush()
    c_adm = Cuenta(
        email="admin_inactivo_prod@azomalli.com",
        telefono="9219000099",
        rol=RolDeUsuario.ADMINISTRADOR,
        persona_id=p_adm.persona_id,
        activo=True,
    )
    c_adm.set_password("AdminPass123!")
    db_session.add(c_adm)
    db_session.commit()

    token_adm, _ = authenticate_user("admin_inactivo_prod@azomalli.com", "AdminPass123!")
    c_adm.activo = False
    db_session.commit()

    res_inactive = client.post(
        '/api/products',
        json=payload,
        headers={"Authorization": f"Bearer {token_adm}"},
    )
    assert res_inactive.status_code == 403
