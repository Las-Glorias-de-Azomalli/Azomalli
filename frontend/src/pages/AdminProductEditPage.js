import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Check, Upload, Archive, RotateCcw } from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import {
  fetchProductById,
  updateProduct,
  archiveProduct,
  restoreProduct,
  uploadProductImage,
} from '../services/productService';
import styles from './AdminShared.module.css';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function AdminProductEditPage({
  productId,
  initialProduct = null,
  onNavigate,
  onShowToast,
  onUpdateSuccess,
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

  const [product, setProduct] = useState(initialProduct);
  const [loading, setLoading] = useState(!initialProduct);
  const [submitting, setSubmitting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState(null);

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
  const [activo, setActivo] = useState(true);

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

  const populateFields = (prod) => {
    if (!prod) return;
    setNombre(prod.nombre || '');
    setDescripcion(prod.descripcion || '');
    setCategoria(String(prod.categoria || 'DULCE').toUpperCase());
    setPrecio(prod.precio_unitario != null ? String(prod.precio_unitario) : '');
    setActivo(prod.activo !== false);
    setDisponible(prod.activo !== false ? 'Disponible' : 'No disponible');
    setImagenUrl(prod.imagen_url || '');
    setIsTemporada(Boolean(prod.es_temporada));
    setIsPersonalizable(Boolean(prod.es_personalizable));

    if (prod.sabor) {
      if (typeof prod.sabor === 'object') {
        if (Array.isArray(prod.sabor.opciones)) {
          setSabores(prod.sabor.opciones.join(', '));
        }
        if (prod.sabor.peso) setPeso(prod.sabor.peso);
        if (prod.sabor.unidad) setUnidad(prod.sabor.unidad);
        if (prod.sabor.ingredientes) setIngredientes(prod.sabor.ingredientes);
        if (Array.isArray(prod.sabor.alergenos)) {
          setAlergenos({
            gluten: prod.sabor.alergenos.includes('Gluten (trigo)'),
            leche: prod.sabor.alergenos.includes('Leche'),
            huevo: prod.sabor.alergenos.includes('Huevo'),
            frutosSecos: prod.sabor.alergenos.includes('Frutos secos'),
          });
        }
        if (Array.isArray(prod.sabor.distintivos)) {
          setIsCasero(prod.sabor.distintivos.includes('100% casero'));
          setIsHechoAMano(prod.sabor.distintivos.includes('Hecho a mano'));
        }
      } else if (typeof prod.sabor === 'string') {
        setSabores(prod.sabor);
      }
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (initialProduct) {
      setProduct(initialProduct);
      populateFields(initialProduct);
      setLoading(false);
      return;
    }

    if (!productId) return;

    let isMounted = true;
    async function loadProduct() {
      try {
        setLoading(true);
        const data = await fetchProductById(productId, {
          includeArchived: true,
        });
        if (isMounted && data) {
          setProduct(data);
          populateFields(data);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.message || 'No se pudo cargar la información del producto.'
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadProduct();
    return () => {
      isMounted = false;
    };
  }, [productId, initialProduct, isAdmin]);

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

  const handleSave = async (e) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) {
      setError('El nombre del producto no puede estar vacío.');
      return;
    }

    if (!descripcion.trim()) {
      setError('La descripción del producto no puede estar vacía.');
      return;
    }

    const numPrecio = parseFloat(precio);
    if (isNaN(numPrecio) || numPrecio <= 0) {
      setError('El precio unitario debe ser un número válido mayor a 0.');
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

    const opcionesSabores = sabores.trim()
      ? sabores
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const saborObj = {
      opciones: opcionesSabores.length > 0 ? opcionesSabores : undefined,
      unidad,
      peso: peso.trim() || undefined,
      ingredientes: ingredientes.trim() || undefined,
      alergenos: selectedAlergenos,
      distintivos,
    };

    const isAvailable = disponible === 'Disponible';

    try {
      setSubmitting(true);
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
        imagen_url: finalImagenUrl || undefined,
        activo: isAvailable,
        es_temporada: isTemporada,
        es_personalizable: isPersonalizable,
        sabor: saborObj,
      };

      const targetId = product?.producto_id || productId;
      const updated = await updateProduct(targetId, payload);
      setProduct(updated);
      setActivo(updated.activo !== false);
      if (onShowToast) {
        onShowToast(`Producto actualizado: ${updated.nombre}`);
      }
      if (onUpdateSuccess) {
        onUpdateSuccess(updated);
      }
      handleNav('/admin/productos');
    } catch (err) {
      setError(err.message || 'Error al actualizar el producto.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveToggle = async () => {
    const targetId = product?.producto_id || productId;
    if (!targetId) return;

    try {
      setArchiving(true);
      if (activo) {
        const archived = await archiveProduct(targetId);
        setProduct(archived);
        setActivo(false);
        setDisponible('No disponible');
        if (onShowToast) onShowToast(`Producto archivado: ${archived.nombre}`);
      } else {
        const restored = await restoreProduct(targetId);
        setProduct(restored);
        setActivo(true);
        setDisponible('Disponible');
        if (onShowToast) onShowToast(`Producto reactivado: ${restored.nombre}`);
      }
      handleNav('/admin/productos');
    } catch (err) {
      setError(err.message || 'Error al cambiar estado de archivado.');
    } finally {
      setArchiving(false);
    }
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const parsedId = product?.producto_id || productId || 1;
  const productCode = `PAN-${String(parsedId).padStart(3, '0')}`;
  const displayPrice = parseFloat(precio) || product?.precio_unitario || 0;
  const formattedPrice = `$${Number(displayPrice).toFixed(2)}`;

  if (loading) {
    return (
      <div className={styles.shell}>
        <AdminSidebar currentSection="catalogo" onNavigate={handleNav} />
        <div className={styles.mainArea}>
          <AdminTopBar
            breadcrumb="Panel de gestión / Catálogo"
            onNavigate={onNavigate}
          />
          <main id="main-content" tabIndex={-1} className={styles.content}>
            <div className={styles.loadingState} role="status" aria-live="polite">
              <div className={styles.spinner} aria-hidden="true" />
              <p>Cargando información del producto...</p>
            </div>
          </main>
        </div>
      </div>
    );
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
          data-section="admin-edit-product-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Editar producto</h1>
              <p className={styles.pageSubtitle}>
                {nombre || 'Producto'} · {productCode} · Actualiza su ficha,
                disponibilidad y características.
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
              id="admin-edit-product-error"
              role="alert"
            >
              <span>{error}</span>
            </div>
          )}

          <form className={styles.twoColLayout} onSubmit={handleSave}>
            <div className={styles.columnStack}>
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Información del producto</h2>

                <div className={styles.formGroup}>
                  <label
                    htmlFor="input-edit-product-name"
                    className={styles.label}
                  >
                    Nombre del producto *
                  </label>
                  <input
                    type="text"
                    id="input-edit-product-name"
                    className={styles.input}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-invalid={Boolean(error && !nombre.trim()) || undefined}
                    aria-describedby={error ? 'admin-edit-product-error' : undefined}
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label
                    htmlFor="input-edit-product-desc"
                    className={styles.label}
                  >
                    Descripción *
                  </label>
                  <textarea
                    id="input-edit-product-desc"
                    className={styles.textarea}
                    rows="3"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    aria-invalid={Boolean(error && !descripcion.trim()) || undefined}
                    aria-describedby={error ? 'admin-edit-product-error' : undefined}
                    required
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="select-edit-product-category"
                      className={styles.label}
                    >
                      Categoría *
                    </label>
                    <select
                      id="select-edit-product-category"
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
                      htmlFor="input-edit-product-price"
                      className={styles.label}
                    >
                      Precio por pieza (MXN) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      inputMode="decimal"
                      id="input-edit-product-price"
                      className={styles.input}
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
                      htmlFor="select-edit-product-availability"
                      className={styles.label}
                    >
                      Disponibilidad *
                    </label>
                    <select
                      id="select-edit-product-availability"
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
                      htmlFor="select-edit-product-unit"
                      className={styles.label}
                    >
                      Unidad de venta
                    </label>
                    <select
                      id="select-edit-product-unit"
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
                      htmlFor="input-edit-product-weight"
                      className={styles.label}
                    >
                      Tamaño o peso aproximado
                    </label>
                    <input
                      type="text"
                      id="input-edit-product-weight"
                      className={styles.input}
                      placeholder="90 g por pieza"
                      value={peso}
                      onChange={(e) => setPeso(e.target.value)}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-edit-product-flavors"
                      className={styles.label}
                    >
                      Sabores
                    </label>
                    <input
                      type="text"
                      id="input-edit-product-flavors"
                      className={styles.input}
                      value={sabores}
                      onChange={(e) => setSabores(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.checkboxGrid}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-edit-handmade"
                      checked={isHechoAMano}
                      onChange={(e) => setIsHechoAMano(e.target.checked)}
                    />
                    <span>Hecho a mano</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-edit-homemade"
                      checked={isCasero}
                      onChange={(e) => setIsCasero(e.target.checked)}
                    />
                    <span>100% casero</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-edit-seasonal"
                      checked={isTemporada}
                      onChange={(e) => setIsTemporada(e.target.checked)}
                    />
                    <span>De temporada</span>
                  </label>

                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      id="checkbox-edit-customizable"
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
                    htmlFor="input-edit-product-ingredients"
                    className={styles.label}
                  >
                    Ingredientes *
                  </label>
                  <textarea
                    id="input-edit-product-ingredients"
                    className={styles.textarea}
                    rows="2"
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
                <span className={styles.mutedText}>
                  La ficha pública se actualizará al guardar los cambios.
                </span>
                <div className={styles.actionsCell}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    id="btn-cancel-edit"
                    onClick={() => handleNav('/admin/productos')}
                    disabled={submitting}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    id="btn-save-product"
                    disabled={submitting}
                  >
                    <Check size={16} strokeWidth={2.2} aria-hidden="true" />
                    <span>
                      {uploadingImage
                        ? 'Subiendo imagen...'
                        : submitting
                        ? 'Guardando...'
                        : 'Guardar cambios'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.columnStack}>
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Fotografía actual</h2>

                <div className={styles.photoBox}>
                  <img
                    src={
                      imagePreviewUrl ||
                      imagenUrl.trim() ||
                      '/images/placeholder.svg'
                    }
                    alt={nombre}
                    className={styles.photoImg}
                    onError={(e) => {
                      e.target.onerror = null;
                      e.target.src = '/images/placeholder.svg';
                    }}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label
                    htmlFor="input-edit-product-image"
                    className={styles.label}
                  >
                    Cambiar fotografía
                  </label>
                  <div className={styles.uploadRow}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      id="input-edit-product-image"
                      className={styles.hiddenFileInput}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageFileChange}
                      disabled={submitting || uploadingImage}
                    />
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                      onClick={() =>
                        fileInputRef.current && fileInputRef.current.click()
                      }
                      disabled={submitting || uploadingImage}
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
                        disabled={submitting || uploadingImage}
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  {selectedImageFile && (
                    <span
                      className={styles.inputHint}
                      data-testid="selected-edit-image-name"
                    >
                      Archivo seleccionado: {selectedImageFile.name}
                    </span>
                  )}
                  <span className={styles.inputHint}>
                    JPG, PNG o WEBP, máximo 5 MB. Se subirá a Cloudinary al
                    guardar los cambios.
                  </span>
                </div>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Publicación actual</h2>
                <div className={styles.clientOrderRow}>
                  <span
                    className={`${styles.pill} ${activo ? styles.pillSuccess : styles.pillNeutral}`}
                  >
                    {activo ? 'Activo' : 'Archivado'}
                  </span>
                  <span className={styles.amountText}>
                    {formattedPrice} MXN
                  </span>
                </div>
                <p className={styles.guideText}>
                  {activo
                    ? 'Visible en el catálogo público.'
                    : 'Retirado del catálogo público.'}
                </p>
              </div>

              <div className={styles.archiveCard} id="archive-confirm-box">
                <div className={styles.clientOrderRow}>
                  <h3 className={styles.guideTitle}>
                    {activo
                      ? `¿Archivar ${nombre || 'este producto'}?`
                      : `¿Reactivar ${nombre || 'este producto'}?`}
                  </h3>
                  {activo ? (
                    <Archive size={18} strokeWidth={1.85} aria-hidden="true" />
                  ) : (
                    <RotateCcw
                      size={18}
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  )}
                </div>

                <p className={styles.guideText}>
                  {activo
                    ? 'El producto se retirará del catálogo público y ya no podrá agregarse a nuevos carritos.'
                    : 'El producto volverá a estar disponible en el catálogo público para todos los clientes.'}
                </p>

                <hr className={styles.divider} />

                <p className={styles.guideText}>
                  No se elimina el producto ni el historial de pedidos que lo
                  incluyen.
                </p>
                <p className={styles.guideText}>
                  {activo
                    ? 'Podrás consultarlo en «Archivados». Esta acción no cancela los pedidos en curso.'
                    : 'Conservará sus opciones y características al reactivarse.'}
                </p>

                <div className={styles.columnStack} style={{ gap: 8 }}>
                  <button
                    type="button"
                    className={`${styles.btn} ${activo ? styles.btnDanger : styles.btnPrimary}`}
                    id="btn-confirm-archive"
                    disabled={archiving}
                    onClick={handleArchiveToggle}
                  >
                    {activo ? (
                      <Archive size={15} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>
                      {archiving
                        ? 'Procesando...'
                        : activo
                        ? 'Confirmar archivo'
                        : 'Confirmar reactivación'}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    id="btn-cancel-archive"
                    onClick={() => handleNav('/admin/productos')}
                  >
                    {activo ? 'No, conservar activo' : 'Cancelar'}
                  </button>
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
