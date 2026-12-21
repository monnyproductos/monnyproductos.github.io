
(() => {
  const $ = (selector) => document.querySelector(selector);

  const loginView = $('#login-view');
  const adminView = $('#admin-view');
  const loginMessage = $('#login-message');
  const adminMessage = $('#admin-message');
  const form = $('#product-form');

  let currentUser = null;
  let authSubscription = null;
  let loadingProducts = false;

  function message(element, text, success = false) {
    if (!element) return;

    element.textContent = text;
    element.style.color = success ? '#477044' : '#9a4b32';
  }

  function client() {
    if (!window.monnySupabase) {
      throw new Error(
        'No se pudo inicializar Supabase. Revisa js/supabase-config.js.'
      );
    }

    return window.monnySupabase;
  }

  function showLogin(text = '') {
    currentUser = null;

    loginView.hidden = false;
    adminView.hidden = true;
    $('#logout-button').hidden = true;

    if (text) {
      message(loginMessage, text);
    }
  }

  function showAdmin(user) {
    currentUser = user;

    loginView.hidden = true;
    adminView.hidden = false;
    $('#logout-button').hidden = false;

    loadProducts();
    loadHarvestAvailability();
    loadHarvestDate();
  }

  async function checkAdmin(user) {
    if (!user || user.app_metadata?.role !== 'admin') {
      showLogin('Esta cuenta no tiene permisos de administrador.');

      // El cierre de sesión se realiza fuera del callback de autenticación.
      setTimeout(() => {
        client().auth.signOut();
      }, 0);

      return false;
    }

    return true;
  }

  async function init() {
    try {
      const supabase = client();

      const {
        data: { session },
        error
      } = await supabase.auth.getSession();

      if (error) throw error;

      if (session?.user) {
        if (await checkAdmin(session.user)) {
          showAdmin(session.user);
        }
      } else {
        showLogin();
      }

      const { data } = supabase.auth.onAuthStateChange(
        (event, sessionNow) => {
          if (sessionNow?.user) {
            if (sessionNow.user.app_metadata?.role === 'admin') {
              showAdmin(sessionNow.user);
            } else {
              showLogin(
                'Esta cuenta no tiene permisos de administrador.'
              );

              if (event === 'SIGNED_IN') {
                setTimeout(() => {
                  supabase.auth.signOut();
                }, 0);
              }
            }
          } else {
            showLogin();
          }
        }
      );

      authSubscription = data.subscription;

    } catch (error) {
      showLogin(
        error.message || 'No fue posible iniciar el panel.'
      );
    }
  }

  $('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();

    message(loginMessage, 'Verificando acceso...', true);

    try {
      const { data, error } = await client().auth.signInWithPassword({
        email: $('#email').value.trim(),
        password: $('#password').value
      });

      if (error) throw error;

      if (await checkAdmin(data.user)) {
        showAdmin(data.user);
      }

    } catch (error) {
      message(
        loginMessage,
        error.message || 'No se pudo iniciar sesión.'
      );
    }
  });

  $('#logout-button').addEventListener('click', async () => {
    const { error } = await client().auth.signOut();

    if (error) {
      message(adminMessage, error.message);
    } else {
      showLogin('Sesión cerrada correctamente.');
    }
  });

  function resetForm() {
    form.reset();

    $('#product-id').value = '';
    $('#product-category').value = 'Frutillas';
    $('#product-active').checked = true;

    $('#form-title').textContent = 'Agregar producto';
    $('#save-product-button').textContent = 'Guardar producto';
  }

  $('#cancel-edit-button').addEventListener('click', resetForm);

  $('#new-product-button').addEventListener('click', () => {
    resetForm();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  $('#refresh-button').addEventListener('click', loadProducts);

  // Disponibilidad de cosecha: configuración independiente del catálogo.
  async function loadHarvestAvailability() {
    const toggle = $('#harvest-availability-toggle');
    const label = $('#harvest-availability-label');
    if (!toggle || !currentUser) return;

    toggle.disabled = true;
    message($('#harvest-admin-message'), 'Cargando estado...', true);
    try {
      const { data, error } = await client()
        .from('configuracion_tienda')
        .select('disponibilidad_cosecha')
        .eq('id', 1)
        .single();
      if (error) throw error;
      toggle.checked = Boolean(data.disponibilidad_cosecha);
      label.textContent = toggle.checked ? 'Disponible' : 'No disponible';
      message($('#harvest-admin-message'), 'Estado cargado.', true);
    } catch (error) {
      message($('#harvest-admin-message'),
        'No se pudo cargar el estado. Revisa el SQL de configuración: ' + error.message);
    } finally {
      toggle.disabled = false;
    }
  }

  // Fecha de cosecha: se administra en la misma configuración de la tienda.
  async function loadHarvestDate() {
    const input = $('#harvest-date-input');
    const button = $('#save-harvest-date-button');
    if (!input || !currentUser) return;

    input.disabled = true;
    message($('#harvest-date-admin-message'), 'Cargando fecha...', true);
    try {
      const { data, error } = await client()
        .from('configuracion_tienda')
        .select('fecha_cosecha')
        .eq('id', 1)
        .single();
      if (error) throw error;

      input.value = data.fecha_cosecha || '';
      message($('#harvest-date-admin-message'), 'Fecha cargada.', true);
    } catch (error) {
      message($('#harvest-date-admin-message'),
        'No se pudo cargar la fecha. Revisa la columna fecha_cosecha en Supabase: ' + error.message);
    } finally {
      input.disabled = false;
      if (button) button.disabled = false;
    }
  }

  $('#harvest-date-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = $('#harvest-date-input');
    const button = $('#save-harvest-date-button');
    if (!currentUser || !input) return;

    const nuevaFecha = input.value || null;
    input.disabled = true;
    button.disabled = true;
    message($('#harvest-date-admin-message'), 'Guardando fecha...', true);
    try {
      const { error } = await client()
        .from('configuracion_tienda')
        .update({ fecha_cosecha: nuevaFecha, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) throw error;
      message($('#harvest-date-admin-message'),
        nuevaFecha ? 'Fecha de cosecha actualizada correctamente.' : 'La fecha quedó por confirmar.', true);
    } catch (error) {
      message($('#harvest-date-admin-message'), 'No se pudo guardar la fecha: ' + error.message);
    } finally {
      input.disabled = false;
      button.disabled = false;
    }
  });

  $('#harvest-availability-toggle').addEventListener('change', async (event) => {
    const toggle = event.currentTarget;
    const label = $('#harvest-availability-label');
    if (!currentUser) {
      toggle.checked = !toggle.checked;
      return;
    }

    const nuevoEstado = toggle.checked;
    toggle.disabled = true;
    message($('#harvest-admin-message'), 'Guardando estado...', true);
    try {
      const { error } = await client()
        .from('configuracion_tienda')
        .update({ disponibilidad_cosecha: nuevoEstado })
        .eq('id', 1);
      if (error) throw error;
      label.textContent = nuevoEstado ? 'Disponible' : 'No disponible';
      message($('#harvest-admin-message'), 'Estado actualizado correctamente.', true);
    } catch (error) {
      toggle.checked = !nuevoEstado;
      label.textContent = toggle.checked ? 'Disponible' : 'No disponible';
      message($('#harvest-admin-message'), 'No se pudo guardar el estado: ' + error.message);
    } finally {
      toggle.disabled = false;
    }
  });

  async function loadProducts() {
    if (loadingProducts || !currentUser) return;

    loadingProducts = true;

    const list = $('#products-list');
    list.textContent = 'Cargando productos...';

    try {
      const { data, error } = await client()
        .from('productos')
        .select(
          'id,nombre,descripcion,precio,stock,imagen,categoria,activo,created_at'
        )
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (!data?.length) {
        list.textContent = 'Todavía no hay productos.';
        return;
      }

      list.innerHTML = data.map((p) => {
        const title = escapeHTML(p.nombre);

        const image = p.imagen
          ? `<img src="${escapeAttr(p.imagen)}" alt="${title}" onerror="this.style.display='none'">`
          : '<div class="product-placeholder">🍓</div>';

        return `
          <article class="product-row">
            ${image}

            <div>
              <h3>${title}</h3>
              <p>
                ${formatPrice(p.precio)} ·
                Stock: ${Number(p.stock)} ·
                ${escapeHTML(p.categoria || 'Sin categoría')}
              </p>

              <span class="status ${p.activo ? '' : 'off'}">
                ${p.activo ? 'Visible' : 'Oculto'}
              </span>
            </div>

            <div class="row-actions">
              <button class="small-button" data-edit="${escapeAttr(p.id)}">
                Editar
              </button>

              <button
                class="small-button"
                data-toggle="${escapeAttr(p.id)}"
                data-active="${p.activo}"
              >
                ${p.activo ? 'Ocultar' : 'Publicar'}
              </button>

              <button
                class="small-button danger"
                data-delete="${escapeAttr(p.id)}"
              >
                Eliminar
              </button>
            </div>
          </article>
        `;
      }).join('');

      list.querySelectorAll('[data-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          editProduct(
            data.find(p => String(p.id) === btn.dataset.edit)
          );
        });
      });

      list.querySelectorAll('[data-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          toggleProduct(
            btn.dataset.toggle,
            btn.dataset.active === 'true'
          );
        });
      });

      list.querySelectorAll('[data-delete]').forEach((btn) => {
        btn.addEventListener('click', () => {
          deleteProduct(btn.dataset.delete);
        });
      });

    } catch (error) {
      list.textContent =
        'Error al cargar el catálogo: ' +
        (error.message || 'Error desconocido');

    } finally {
      loadingProducts = false;
    }
  }

  function editProduct(p) {
    if (!p || !currentUser) return;

    $('#product-id').value = p.id;
    $('#product-name').value = p.nombre || '';
    $('#product-description').value = p.descripcion || '';
    $('#product-price').value = p.precio;
    $('#product-stock').value = p.stock;
    $('#product-category').value = p.categoria || '';
    $('#product-image-url').value = p.imagen || '';
    $('#product-image-file').value = '';
    $('#product-active').checked = Boolean(p.activo);

    $('#form-title').textContent = 'Editar producto';
    $('#save-product-button').textContent = 'Guardar cambios';

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function uploadImage(file) {
    if (!file) return null;

    if (!currentUser) {
      throw new Error('Debes iniciar sesión como administrador.');
    }

    const allowedTypes = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp'
    };

    if (!allowedTypes[file.type]) {
      throw new Error('La imagen debe ser JPG, PNG o WEBP.');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error('La imagen no debe superar los 5 MB.');
    }

    const extension = allowedTypes[file.type];
    const path = `${crypto.randomUUID()}.${extension}`;

    const { error } = await client()
      .storage
      .from('product-images')
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (error) throw error;

    return client()
      .storage
      .from('product-images')
      .getPublicUrl(path).data.publicUrl;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    if (!currentUser) {
      message(adminMessage, 'No tienes permisos para realizar esta acción.');
      return;
    }

    const saveButton = $('#save-product-button');
    saveButton.disabled = true;

    message(adminMessage, 'Guardando producto...', true);

    try {
      const imageFile = $('#product-image-file').files[0];
      const uploadedUrl = await uploadImage(imageFile);

      const product = {
        nombre: $('#product-name').value.trim(),
        descripcion: $('#product-description').value.trim(),
        precio: Number($('#product-price').value),
        stock: Number($('#product-stock').value),
        categoria: $('#product-category').value.trim() || null,
        imagen:
          uploadedUrl ||
          $('#product-image-url').value.trim() ||
          null,
        activo: $('#product-active').checked,
        updated_at: new Date().toISOString()
      };

      const id = $('#product-id').value;

      const result = id
        ? await client().from('productos').update(product).eq('id', id)
        : await client().from('productos').insert(product);

      if (result.error) throw result.error;

      message(
        adminMessage,
        id
          ? 'Producto actualizado correctamente.'
          : 'Producto creado correctamente.',
        true
      );

      resetForm();
      await loadProducts();

    } catch (error) {
      message(
        adminMessage,
        error.message || 'No se pudo guardar el producto.'
      );

    } finally {
      saveButton.disabled = false;
    }
  });

  async function toggleProduct(id, isActive) {
    if (!currentUser) return;

    try {
      const { error } = await client()
        .from('productos')
        .update({
          activo: !isActive,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);

      if (error) throw error;

      message(
        adminMessage,
        isActive ? 'Producto ocultado.' : 'Producto publicado.',
        true
      );

      await loadProducts();

    } catch (error) {
      message(adminMessage, error.message);
    }
  }

  async function deleteProduct(id) {
    if (!currentUser) return;

    if (!window.confirm(
      '¿Seguro que deseas eliminar este producto? Esta acción no se puede deshacer.'
    )) return;

    try {
      const { error } = await client()
        .from('productos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      message(adminMessage, 'Producto eliminado.', true);

      await loadProducts();

    } catch (error) {
      message(adminMessage, error.message);
    }
  }

  function formatPrice(value) {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0
    }).format(Number(value) || 0);
  }

  function escapeHTML(value = '') {
    return String(value).replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function escapeAttr(value = '') {
    return escapeHTML(value);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
