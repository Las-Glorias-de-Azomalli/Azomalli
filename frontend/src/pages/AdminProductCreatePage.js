import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, ArrowUpRight, Upload, Eye } from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { createProduct, uploadProductImage } from '../services/productService';
import styles from './AdminShared.module.css';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function AdminProductCreatePage({
  onNavigate,
  onShowToast,
  onCreateSuccess,
}) {
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    auth = null;
  }

  const isAuthenticated = auth ? auth.isAuthenticated : false;
  const user = auth ? auth.user : null;
  const isAuthLoading = auth ? Boolean(auth.isLoading) : false;
  const isAdmin =
    !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState('DULCE');
  const [precio, setPrecio] = useState('');
  const [disponible, setDisponible] = useState('Disponible');
  const [unidad, setUnidad] = useState('Pieza');
  const [peso, setPeso] = useState('');
  const [sabores, setSabores] = useState('');
  const [isCasero, setIsCasero] = useState(true);
  const [isHechoAMano, setIsHechoAMano] = useState(true);
  const [isTemporada, setIsTemporada] = useState(false);
  const [isPersonalizable, setIsPersonalizable] = useState(false);
  const [ingredientes, setIngredientes] = useState('');
  const [alergenos, setAlergenos] = useState({
    gluten: true,
    leche: true,
    huevo: true,
    frutosSecos: false,
  });
  const [imagenUrl, setImagenUrl] = useState('');
  const [selectedImageFile, setSelectedImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    return () => {
      if (
        imagePreviewUrl &&
        typeof URL !== 'undefined' &&
        typeof URL.revokeObjectURL === 'function'
      ) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!auth || isAuthLoading) return;
    if (!isAuthenticated) {
      if (onNavigate) {
        onNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (user?.rol !== 'ADMINISTRADOR') {
      if (onNavigate) {
        onNavigate('/');
      } else {
        window.history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }, [auth, isAuthLoading, isAuthenticated, user, onNavigate]);

  const handleNav = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleToggleAlergeno = (key) => {
    setAlergenos((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleImageFileChange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const validType =
      ALLOWED_IMAGE_TYPES.includes(file.type) ||
      ALLOWED_IMAGE_EXT.test(file.name || '');
    if (!validType) {
      setError(
        'Formato de imagen no soportado. Selecciona un archivo JPG, PNG o WEBP.'
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setError('La imagen excede el tamaño máximo permitido de 5 MB.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setError(null);
    if (
      imagePreviewUrl &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    const nextPreview =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(file)
        : '';
    setSelectedImageFile(file);
    setImagePreviewUrl(nextPreview);
  };

  const handleClearSelectedImage = () => {
    if (
      imagePreviewUrl &&
      typeof URL !== 'undefined' &&
      typeof URL.revokeObjectURL === 'function'
    ) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setSelectedImageFile(null);
    setImagePreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) {
      setError('El nombre del producto es obligatorio.');
      return;
    }

    if (!descripcion.trim()) {
      setError('La descripción del producto es obligatoria.');
      return;
    }

    const numPrecio = parseFloat(precio);
    if (isNaN(numPrecio) || numPrecio <= 0) {
      setError('Por favor ingresa un precio unitario válido mayor a 0.');
      return;
    }

    const selectedAlergenos = [];
    if (alergenos.gluten) selectedAlergenos.push('Gluten (trigo)');
    if (alergenos.leche) selectedAlergenos.push('Leche');
    if (alergenos.huevo) selectedAlergenos.push('Huevo');
    if (alergenos.frutosSecos) selectedAlergenos.push('Frutos secos');

    const distintivos = [];
    if (isCasero) distintivos.push('100% casero');
    if (isHechoAMano) distintivos.push('Hecho a mano');

    let saborObj = null;
    if (
      sabores.trim() ||
      selectedAlergenos.length ||
      ingredientes.trim() ||
      peso.trim() ||
      unidad
    ) {
      const opcionesSabores = sabores.trim()
        ? sabores
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      saborObj = {
        opciones: opcionesSabores.length > 0 ? opcionesSabores : undefined,
        unidad,
        peso: peso.trim() || undefined,
        ingredientes: ingredientes.trim() || undefined,
        alergenos: selectedAlergenos,
        distintivos,
      };
    }

    try {
      setLoading(true);
      let finalImagenUrl = imagenUrl.trim();

      if (selectedImageFile) {
        setUploadingImage(true);
        try {
          finalImagenUrl = await uploadProductImage(selectedImageFile);
          setImagenUrl(finalImagenUrl);
          handleClearSelectedImage();
        } finally {
          setUploadingImage(false);
        }
      }

      const payload = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        precio_unitario: numPrecio,
        categoria,
        imagen_url: finalImagenUrl || '/images/placeholder.svg',
        activo: disponible === 'Disponible',
        es_temporada: isTemporada,
        es_personalizable: isPersonalizable,
        sabor: saborObj,
      };

      const created = await createProduct(payload);
      if (onCreateSuccess) {
        onCreateSuccess(created);
      }
      handleNav('/admin/productos');
    } catch (err) {
      setError(err.message || 'Error al guardar el producto.');
    } finally {
      setLoading(false);
    }
  };

  const previewPrice = parseFloat(precio);
  const formattedPreviewPrice =
    !isNaN(previewPrice) && previewPrice > 0
      ? `$${previewPrice.toFixed(2)}`
      : '$0.00';

  const categoryLabel = categoria === 'DULCE' ? 'Pan dulce' : 'Pan salado';

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="catalogo" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Catálogo"
          onNavigate={onNavigate}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-create-product-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Agregar producto</h1>
              <p className={styles.pageSubtitle}>
                Prepara una nueva ficha para tu catálogo. Los campos con * son
                obligatorios.
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                id="btn-back-to-catalog"
                onClick={() => handleNav('/admin/productos')}
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                <span>Volver al catálogo</span>
              </button>
            </div>
          </section>

          {error && (
            <div
              className={styles.errorBanner}
              id="admin-create-product-error"
              role="alert"
            >
              <span>{error}</span>
            </div>
          )}

          <form className={styles.twoColLayout} onSubmit={handleSubmit}>
            <div className={styles.columnStack}>
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Información del producto</h2>

                <div className={styles.formGroup}>
                  <label htmlFor="input-product-name" className={styles.label}>
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    id="input-product-name"
                    className={styles.input}
                    placeholder="Ej. Conchas de chocolate"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-invalid={Boolean(error && !nombre.trim()) || undefined}
                    aria-describedby={error ? 'admin-create-product-error' : undefined}
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="input-product-desc" className={styles.label}>
                    Descripción *
                  </label>
                  <textarea
                    id="input-product-desc"
                    className={styles.textarea}
                    rows="3"
                    placeholder="Describe los sabores, la textura y el aroma de este pan artesanal..."
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    aria-invalid={Boolean(error && !descripcion.trim()) || undefined}
                    aria-describedby={error ? 'admin-create-product-error' : undefined}
                    required
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="select-product-category"
                      className={styles.label}
                    >
                      Categoría *
                    </label>
                    <select
                      id="select-product-category"
                      className={styles.selectInput}
                      value={categoria}
                      onChange={(e) => setCategoria(e.target.value)}
                    >
                      <option value="DULCE">Pan dulce</option>
                      <option value="SALADO">Pan salado</option>
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-product-price"
                      className={styles.label}
                    >
                      Precio por pieza (MXN) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      inputMode="decimal"
                      id="input-product-price"
                      className={styles.input}
                      placeholder="28.00"
                      value={precio}
                      onChange={(e) => setPrecio(e.target.value)}
                      required
                    />
                    <span className={styles.inputHint}>
                      Impuestos incluidos
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>
                  Disponibilidad y características
                </h2>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="select-product-availability"
                      className={styles.label}
                    >
                      Disponibilidad *
                    </label>
                    <select
                      id="select-product-availability"
                      className={styles.selectInput}
                      value={disponible}
                      onChange={(e) => setDisponible(e.target.value)}
                    >
                      <option value="Disponible">Disponible</option>
                      <option value="No disponible">No disponible</option>
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="select-product-unit"
                      className={styles.label}
                    >
                      Unidad de venta
                    </label>
                    <select
                      id="select-product-unit"
                      className={styles.selectInput}
                      value={unidad}
                      onChange={(e) => setUnidad(e.target.value)}
                    >
                      <option value="Pieza">Pieza</option>
                      <option value="Docena">Docena</option>
                      <option value="Paquete">Paquete</option>
                    </select>
                  </div>
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-product-weight"
                      className={styles.label}
                    >
                      Tamaño o peso aproximado
                    </label>
                    <input
                      type="text"
                      id="input-product-weight"
                      className={styles.input}
                      placeholder="90 g por pieza"
                      value={peso}
                      onChange={(e) => setPeso(e.target.value)}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-product-flavors"
                      className={styles.label}
                    >
                      Sabores
                    </label>
                    <input
                      type="text"
                      id="input-product-flavors"
                      className={styles.input}
                      placeholder="Chocolate, Vainilla..."
                      value={sabores}
                      onChange={(e) => setSabores(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.checkboxGrid}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-handmade"
                      checked={isHechoAMano}
                      onChange={(e) => setIsHechoAMano(e.target.checked)}
                    />
                    <span>Hecho a mano</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-homemade"
                      checked={isCasero}
                      onChange={(e) => setIsCasero(e.target.checked)}
                    />
                    <span>100% casero</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-seasonal"
                      checked={isTemporada}
                      onChange={(e) => setIsTemporada(e.target.checked)}
                    />
                    <span>De temporada</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-customizable"
                      checked={isPersonalizable}
                      onChange={(e) => setIsPersonalizable(e.target.checked)}
                    />
                    <span>Personalizable (admite opciones al ordenar)</span>
                  </label>
                </div>

                <p className={styles.cardFootnote}>
                  Estas características se muestran en la ficha del catálogo
                  público.
                </p>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Ingredientes y alérgenos</h2>

                <div className={styles.formGroup}>
                  <label
                    htmlFor="input-product-ingredients"
                    className={styles.label}
                  >
                    Ingredientes *
                  </label>
                  <textarea
                    id="input-product-ingredients"
                    className={styles.textarea}
                    rows="2"
                    placeholder="Harina de trigo, leche, mantequilla, levadura..."
                    value={ingredientes}
                    onChange={(e) => setIngredientes(e.target.value)}
                  />
                </div>

                <div className={styles.formGroup}>
                  <span className={styles.label}>Alérgenos declarados</span>
                  <div className={styles.checkboxGrid}>
                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={alergenos.gluten}
                        onChange={() => handleToggleAlergeno('gluten')}
                      />
                      <span>Gluten (trigo)</span>
                    </label>

                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={alergenos.leche}
                        onChange={() => handleToggleAlergeno('leche')}
                      />
                      <span>Leche</span>
                    </label>

                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={alergenos.huevo}
                        onChange={() => handleToggleAlergeno('huevo')}
                      />
                      <span>Huevo</span>
                    </label>

                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={alergenos.frutosSecos}
                        onChange={() => handleToggleAlergeno('frutosSecos')}
                      />
                      <span>Frutos secos</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className={styles.formActionsBar}>
                <div className={styles.actionsCell} style={{ marginLeft: 'auto' }}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    id="btn-cancel-create"
                    onClick={() => handleNav('/admin/productos')}
                    disabled={loading}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    id="btn-submit-product"
                    disabled={loading}
                  >
                    <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
                    <span>
                      {uploadingImage
                        ? 'Subiendo imagen...'
                        : loading
                        ? 'Publicando...'
                        : 'Publicar producto'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.columnStack}>
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Fotografía del producto</h2>

                <div className={styles.photoBox}>
                  <img
                    src={
                      imagePreviewUrl ||
                      imagenUrl.trim() ||
                      '/images/placeholder.svg'
                    }
                    alt="Vista previa de imagen"
                    className={styles.photoImg}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/images/placeholder.svg';
                    }}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="input-product-image" className={styles.label}>
                    Adjuntar fotografía
                  </label>
                  <div className={styles.uploadRow}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      id="input-product-image"
                      className={styles.hiddenFileInput}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileChange}
                      disabled={loading || uploadingImage}
                    />
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                      onClick={() =>
                        fileInputRef.current && fileInputRef.current.click()
                      }
                      disabled={loading || uploadingImage}
                    >
                      <Upload size={15} strokeWidth={2} aria-hidden="true" />
                      <span>
                        {selectedImageFile
                          ? 'Cambiar archivo'
                          : 'Seleccionar imagen'}
                      </span>
                    </button>
                    {selectedImageFile && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnDanger} ${styles.btnCompact}`}
                        onClick={handleClearSelectedImage}
                        disabled={loading || uploadingImage}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  {selectedImageFile && (
                    <span
                      className={styles.inputHint}
                      data-testid="selected-image-name"
                    >
                      Archivo seleccionado: {selectedImageFile.name}
                    </span>
                  )}
                  <span className={styles.inputHint}>
                    JPG, PNG o WEBP, máximo 5 MB. Se subirá a Cloudinary al
                    publicar el producto.
                  </span>
                </div>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Vista previa de la ficha</h2>

                <div className={styles.liveCard}>
                  <div>
                    <span className={`${styles.pill} ${styles.pillSuccess}`}>
                      Nuevo
                    </span>
                  </div>

                  <h3 className={styles.guideTitle}>
                    {nombre.trim() || 'Nombre del pan'}
                  </h3>
                  <p className={styles.guideText}>
                    {descripcion.trim() ||
                      'Descripción del pan artesanal preparado con recetas de nuestra tradición...'}
                  </p>

                  <hr className={styles.divider} />

                  <div className={styles.clientOrderRow}>
                    <span className={styles.amountText}>
                      {formattedPreviewPrice} MXN
                    </span>
                    <span className={styles.mutedText}>
                      {categoryLabel} · {unidad} · {disponible}
                    </span>
                  </div>
                </div>

                <div className={styles.guideCard}>
                  <Eye size={18} strokeWidth={1.85} aria-hidden="true" />
                  <span className={styles.guideText}>
                    Al publicar, el nuevo pan aparecerá en el catálogo público.
                    Revisa su foto, receta y precio.
                  </span>
                </div>
              </div>
            </div>
          </form>
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>
    </div>
  );
}
