import logging
import os
from flask import Flask, jsonify
from flask_cors import CORS
from flask_bcrypt import Bcrypt
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.middleware.proxy_fix import ProxyFix

from app.auth_utils import register_jwt_callbacks
from app.config import Config, validate_security_config
from app.database import db
from app.swagger import init_swagger

bcrypt = Bcrypt()
jwt = JWTManager()
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[],
)


def _configure_app_logging():
    """Conecta los loggers del paquete ``app.*`` a Gunicorn o stdout para que sean visibles en Docker."""
    pkg_logger = logging.getLogger("app")
    gunicorn_logger = logging.getLogger("gunicorn.error")
    if gunicorn_logger.handlers:
        pkg_logger.handlers = gunicorn_logger.handlers
        pkg_logger.setLevel(gunicorn_logger.level)
        pkg_logger.propagate = False
    elif not pkg_logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("[%(asctime)s] [%(levelname)s] %(name)s: %(message)s"))
        pkg_logger.addHandler(handler)
        pkg_logger.setLevel(logging.INFO)


def create_app(config_object=None):
    templates_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "templates")
    app = Flask(__name__, template_folder=templates_dir)
    app.config.from_object(Config)

    if config_object:
        if isinstance(config_object, dict):
            app.config.update(config_object)
        else:
            app.config.from_object(config_object)

    if not app.config.get("TESTING"):
        _configure_app_logging()

    # Validación fail-fast de secretos criptográficos antes de inicializar extensiones
    validate_security_config(app.config)

    # Configurar ProxyFix únicamente cuando la app corre detrás de proxy inverso de confianza
    trust_hops = int(app.config.get("TRUST_PROXY_HOPS", 0) or 0)
    if trust_hops > 0:
        app.wsgi_app = ProxyFix(
            app.wsgi_app,
            x_for=trust_hops,
            x_proto=trust_hops,
            x_host=trust_hops,
            x_prefix=trust_hops,
        )

    # Restringir CORS únicamente a orígenes explícitamente permitidos (SEC-07)
    allowed_origins = app.config.get("CORS_ALLOWED_ORIGINS") or [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
        supports_credentials=False,
    )

    db.init_app(app)
    bcrypt.init_app(app)
    jwt.init_app(app)
    register_jwt_callbacks(jwt)
    limiter.init_app(app)

    # Inicializar interfaz Swagger
    init_swagger(app)

    from app.blueprints.main.routes import main_bp
    from app.blueprints.products.routes import products_bp
    from app.blueprints.auth.routes import auth_bp
    from app.blueprints.orders.routes import orders_bp
    from app.blueprints.clients.routes import clients_bp
    from app.blueprints.admin.routes import admin_bp
    from app.blueprints.payments.routes import payments_bp

    app.register_blueprint(main_bp)
    app.register_blueprint(products_bp, url_prefix='/api/products')
    app.register_blueprint(auth_bp, url_prefix='/api/auth')
    app.register_blueprint(orders_bp, url_prefix='/api/orders')
    app.register_blueprint(clients_bp, url_prefix='/api/clients')
    app.register_blueprint(admin_bp, url_prefix='/api/admin')
    app.register_blueprint(payments_bp, url_prefix='/api/payments')

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_err):
        return jsonify({
            "success": False,
            "error": "La imagen excede el tamaño máximo permitido de 5 MB."
        }), 413

    @app.errorhandler(429)
    def handle_rate_limit_exceeded(_err):
        return jsonify({
            "success": False,
            "error": "Demasiadas solicitudes. Por favor, espera unos momentos e intenta de nuevo."
        }), 429

    return app
