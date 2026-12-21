
// ==============================
// CONFIGURACIÓN DEL SITIO
// ==============================

let productos = [];

// ==============================
// VARIABLES DEL CARRITO
// ==============================

const carrito = new Map();
const cantidadesSeleccionadas = new Map();

// ==============================
// ELEMENTOS HTML
// ==============================

const productGrid = document.querySelector("#product-grid");
const cartPanel = document.querySelector("#cart-panel");
const cartBackdrop = document.querySelector("#cart-backdrop");
const cartItems = document.querySelector("#cart-items");
const cartCount = document.querySelector("#cart-count");
const cartTotal = document.querySelector("#cart-total");
const checkoutButton = document.querySelector("#checkout-button");
const cartToggle = document.querySelector("#cart-toggle");
const cartClose = document.querySelector("#cart-close");
const floatingCart = document.querySelector("#floating-cart");
const floatingCartCount = document.querySelector("#floating-cart-count");
const floatingCartTotal = document.querySelector("#floating-cart-total");

function formatoPrecio(valor) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0
  }).format(Number(valor) || 0);
}

function escaparHTML(valor = "") {
  return String(valor).replace(/[&<>"']/g, caracter => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

// ==============================
// CARGAR PRODUCTOS DESDE SUPABASE
// ==============================

async function cargarProductos() {
  if (!window.monnySupabase) {
    productGrid.innerHTML =
      '<p class="muted">Falta configurar la conexión con Supabase. Revisa js/supabase-config.js.</p>';
    return;
  }

  productGrid.innerHTML = '<p class="muted">Cargando productos...</p>';

  const { data, error } = await window.monnySupabase
    .from("productos")
    .select("id, nombre, descripcion, precio, stock, imagen, activo")
    .eq("activo", true)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Error al cargar productos:", error);
    productGrid.innerHTML =
      '<p class="muted">No fue posible cargar los productos. Intenta nuevamente más tarde.</p>';
    return;
  }

  productos = (data || []).map(producto => ({
    ...producto,
    precio: Number(producto.precio),
    stock: Number(producto.stock),
    emoji: "🍓"
  }));

  for (const id of carrito.keys()) {
    if (!productos.some(producto => producto.id === id)) {
      carrito.delete(id);
    }
  }

  renderizarProductos();
  actualizarCarrito();
}

// ==============================
// MOSTRAR PRODUCTOS
// ==============================

function renderizarProductos() {
  if (!productos.length) {
    productGrid.innerHTML =
      '<p class="muted">Actualmente no hay productos disponibles.</p>';
    return;
  }

  productGrid.innerHTML = productos.map(producto => {
    const cantidad = cantidadesSeleccionadas.get(producto.id) || 1;
    const sinStock = producto.stock <= 0;
    const nombre = escaparHTML(producto.nombre);
    const descripcion = escaparHTML(producto.descripcion || "");
    const imagen = escaparHTML(producto.imagen || "");

    return `
      <article class="product-card">
        <div class="product-image">
          ${imagen
            ? `<img src="${imagen}" alt="${nombre}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'), {textContent: '🍓', 'aria-hidden': 'true'}))">`
            : '<span aria-hidden="true">🍓</span>'}
        </div>
        <div class="product-info">
          <h3>${nombre}</h3>
          <p class="product-description">${descripcion}</p>
          <p class="product-price">${formatoPrecio(producto.precio)}</p>
          <div class="product-actions">
            <div class="quantity-control" aria-label="Cantidad de ${nombre}">
              <button type="button" data-action="decrease" data-id="${producto.id}" aria-label="Restar">−</button>
              <span class="quantity-value" id="quantity-${producto.id}">${cantidad}</span>
              <button type="button" data-action="increase" data-id="${producto.id}" aria-label="Sumar">+</button>
            </div>
            <button class="add-button" type="button" data-action="add" data-id="${producto.id}" ${sinStock ? "disabled" : ""}>
              ${sinStock ? "Agotado" : "Agregar"}
            </button>
          </div>
          <p class="muted">Stock disponible: ${producto.stock}</p>
        </div>
      </article>`;
  }).join("");
}

// ==============================
// FECHA Y DISPONIBILIDAD DE COSECHA
// ==============================

async function actualizarCosecha() {
  const fechaTexto = document.querySelector("#harvest-date");
  const estadoTexto = document.querySelector("#availability-status");
  const tarjeta = document.querySelector(".availability-card");

  try {
    if (!window.monnySupabase) throw new Error("Supabase no está configurado.");
    const { data, error } = await window.monnySupabase
      .from("configuracion_tienda")
      .select("fecha_cosecha, disponibilidad_cosecha")
      .eq("id", 1)
      .single();
    if (error) throw error;

    if (!data.fecha_cosecha) {
      fechaTexto.textContent = "Fecha por confirmar";
    } else {
      // Se construye la fecha en hora local para evitar desfases de un día.
      const [anio, mes, dia] = data.fecha_cosecha.split("-").map(Number);
      const fecha = new Date(anio, mes - 1, dia);
      if (Number.isNaN(fecha.getTime())) {
        fechaTexto.textContent = "Fecha no válida";
      } else {
        fechaTexto.textContent = new Intl.DateTimeFormat("es-CL", {
          day: "numeric",
          month: "long",
          year: "numeric"
        }).format(fecha);
      }
    }

    const disponible = Boolean(data.disponibilidad_cosecha);
    estadoTexto.textContent = disponible ? "Disponible" : "No disponible";
    tarjeta.classList.toggle("available", disponible);
  } catch (error) {
    console.error("No se pudo consultar la configuración de cosecha:", error);
    fechaTexto.textContent = "Fecha por confirmar";
    estadoTexto.textContent = "No disponible";
    tarjeta.classList.remove("available");
  }
}

// ==============================
// CAMBIAR CANTIDAD
// ==============================

function cambiarCantidad(id, cambio) {
  const producto = productos.find(item => item.id === id);
  if (!producto || producto.stock <= 0) return;

  const actual = cantidadesSeleccionadas.get(id) || 1;
  const nueva = Math.max(1, Math.min(producto.stock, actual + cambio));

  cantidadesSeleccionadas.set(id, nueva);

  const etiqueta = document.querySelector(`#quantity-${CSS.escape(id)}`);
  if (etiqueta) etiqueta.textContent = nueva;
}

// ==============================
// AGREGAR AL CARRITO
// ==============================

function agregarAlCarrito(id) {
  const producto = productos.find(item => item.id === id);
  if (!producto || producto.stock <= 0) return;

  const cantidad = cantidadesSeleccionadas.get(id) || 1;
  const actual = carrito.get(id) || 0;
  const nueva = Math.min(producto.stock, actual + cantidad);

  if (nueva === actual) return;

  carrito.set(id, nueva);
  actualizarCarrito();
  abrirCarrito();
}

// ==============================
// ACTUALIZAR CARRITO
// ==============================

function actualizarCarrito() {
  const entradas = [...carrito.entries()];

  const unidades = entradas.reduce(
    (total, [, cantidad]) => total + cantidad, 0
  );

  const total = entradas.reduce((suma, [id, cantidad]) => {
    const producto = productos.find(item => item.id === id);
    return suma + (producto ? producto.precio * cantidad : 0);
  }, 0);

  cartCount.textContent = unidades;
  cartTotal.textContent = formatoPrecio(total);
  checkoutButton.disabled = entradas.length === 0;

  floatingCartCount.textContent = unidades;
  floatingCartTotal.textContent = formatoPrecio(total);
  floatingCart.hidden = entradas.length === 0;

  if (!entradas.length) {
    cartItems.innerHTML =
      '<p class="empty-cart">Tu carrito está vacío.</p>';
    return;
  }

  cartItems.innerHTML = entradas.map(([id, cantidad]) => {
    const producto = productos.find(item => item.id === id);
    if (!producto) return "";

    return `
      <div class="cart-item">
        <div>
          <h3>${escaparHTML(producto.nombre)}</h3>
          <p>${formatoPrecio(producto.precio)} c/u</p>
          <p>Subtotal: ${formatoPrecio(producto.precio * cantidad)}</p>
        </div>
        <div class="cart-item-controls">
          <button type="button" data-cart-action="decrease" data-id="${id}" aria-label="Restar">−</button>
          <strong>${cantidad}</strong>
          <button type="button" data-cart-action="increase" data-id="${id}" aria-label="Sumar">+</button>
        </div>
      </div>`;
  }).join("");
}

function abrirCarrito() {
  cartPanel.classList.add("open");
  cartPanel.setAttribute("aria-hidden", "false");
  cartBackdrop.hidden = false;
  cartToggle.setAttribute("aria-expanded", "true");
  floatingCart.setAttribute("aria-expanded", "true");
  document.body.classList.add("cart-open");
}

function cerrarCarrito() {
  cartPanel.classList.remove("open");
  cartPanel.setAttribute("aria-hidden", "true");
  cartBackdrop.hidden = true;
  cartToggle.setAttribute("aria-expanded", "false");
  floatingCart.setAttribute("aria-expanded", "false");
  document.body.classList.remove("cart-open");
}

// ==============================
// EVENTOS
// ==============================

productGrid.addEventListener("click", event => {
  const boton = event.target.closest("button[data-action]");
  if (!boton) return;

  const id = boton.dataset.id;

  if (boton.dataset.action === "increase") cambiarCantidad(id, 1);
  if (boton.dataset.action === "decrease") cambiarCantidad(id, -1);
  if (boton.dataset.action === "add") agregarAlCarrito(id);
});

cartItems.addEventListener("click", event => {
  const boton = event.target.closest("button[data-cart-action]");
  if (!boton) return;

  const id = boton.dataset.id;
  const actual = carrito.get(id) || 0;
  const producto = productos.find(item => item.id === id);

  if (!producto) return;

  if (boton.dataset.cartAction === "decrease") {
    if (actual <= 1) carrito.delete(id);
    else carrito.set(id, actual - 1);
  } else if (
    boton.dataset.cartAction === "increase" &&
    actual < producto.stock
  ) {
    carrito.set(id, actual + 1);
  }

  actualizarCarrito();
});

cartToggle.addEventListener("click", abrirCarrito);
floatingCart.addEventListener("click", abrirCarrito);
cartClose.addEventListener("click", cerrarCarrito);
cartBackdrop.addEventListener("click", cerrarCarrito);

// ==============================
// REGISTRAR PEDIDO Y ABRIR WHATSAPP
// ==============================

const checkoutForm = document.querySelector("#checkout-form");
const buyerNameInput = document.querySelector("#buyer-name");
const buyerPhoneInput = document.querySelector("#buyer-phone");
const checkoutMessage = document.querySelector("#checkout-message");
const orderConfirmation = document.querySelector("#order-confirmation");
const whatsappFallback = document.querySelector("#whatsapp-fallback");

const WHATSAPP_NUMBER = "56962327819";

let enviandoPedido = false;

function mostrarMensajePedido(mensaje, tipo = "error") {
  checkoutMessage.textContent = mensaje;
  checkoutMessage.className = `checkout-message ${tipo}`;
}

function construirMensajeWhatsApp(pedido, nombre, telefono) {
  const lineas = [
    `Hola, quiero confirmar mi pedido #${pedido.id}.`,
    `Nombre: ${nombre}`,
    `Teléfono: ${telefono}`,
    "",
    "Detalle del pedido:"
  ];

  (pedido.detalles || []).forEach(item => {
    lineas.push(
      `${item.cantidad} x ${item.nombre} — ${formatoPrecio(item.subtotal)}`
    );
  });

  lineas.push("", `TOTAL: ${formatoPrecio(pedido.total)}`);

  return lineas.join("\n");
}

checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (enviandoPedido) return;

  const nombre = buyerNameInput.value.trim();
  const telefono = buyerPhoneInput.value.trim();

  const items = [...carrito.entries()].map(([id, cantidad]) => ({
    id,
    cantidad
  }));

  if (items.length === 0) {
    mostrarMensajePedido("Tu carrito está vacío.");
    return;
  }

  if (nombre.length < 2 || nombre.length > 120) {
    mostrarMensajePedido(
      "Ingresa un nombre válido (entre 2 y 120 caracteres)."
    );
    buyerNameInput.focus();
    return;
  }

  if (!/^\+?[0-9]{8,15}$/.test(telefono)) {
    mostrarMensajePedido(
      "Ingresa un teléfono válido: 8 a 15 dígitos, con + inicial opcional."
    );
    buyerPhoneInput.focus();
    return;
  }

  if (!window.monnySupabase) {
    mostrarMensajePedido(
      "No hay conexión con Supabase. Intenta nuevamente."
    );
    return;
  }

  // Evitar enlaces anteriores visibles.
  whatsappFallback.hidden = true;
  whatsappFallback.removeAttribute("href");

  // Abrir pestaña durante el clic del usuario.
  const ventanaWhatsApp = window.open("about:blank", "_blank");

  enviandoPedido = true;
  checkoutButton.disabled = true;
  checkoutButton.textContent = "Registrando pedido...";

  mostrarMensajePedido(
    "Estamos registrando tu pedido. No cierres esta ventana.",
    "info"
  );

  orderConfirmation.hidden = true;

  try {
    const { data, error } = await window.monnySupabase.rpc(
      "crear_pedido",
      {
        p_nombre: nombre,
        p_telefono: telefono,
        p_items: items
      }
    );

    if (error) throw error;

    if (!data || data.id == null || data.total == null) {
      throw new Error(
        "Supabase no devolvió los datos esperados del pedido."
      );
    }

    // Preparar WhatsApp con los datos confirmados por Supabase.
    const mensajeWhatsApp = construirMensajeWhatsApp(
      data,
      nombre,
      telefono
    );

    const urlWhatsApp =
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensajeWhatsApp)}`;

    if (ventanaWhatsApp && !ventanaWhatsApp.closed) {
      ventanaWhatsApp.location.href = urlWhatsApp;
    } else {
      whatsappFallback.href = urlWhatsApp;
      whatsappFallback.hidden = false;
    }

    // Mostrar confirmación.
    document.querySelector("#confirmation-id").textContent =
      `#${data.id}`;

    document.querySelector("#confirmation-name").textContent =
      nombre;

    document.querySelector("#confirmation-phone").textContent =
      telefono;

    document.querySelector("#confirmation-total").textContent =
      formatoPrecio(data.total);

    orderConfirmation.hidden = false;
    checkoutForm.hidden = true;

    // CORRECCIÓN: la variable correcta es carrito.
    carrito.clear();
    cantidadesSeleccionadas.clear();

    actualizarCarrito();

    await cargarProductos();

    mostrarMensajePedido(
      "Pedido registrado correctamente.",
      "success"
    );

  } catch (error) {
    console.error("Error al registrar el pedido:", error);

    if (ventanaWhatsApp && !ventanaWhatsApp.closed) {
      ventanaWhatsApp.close();
    }

    const mensaje = error?.message ||
      "No fue posible registrar el pedido.";

    mostrarMensajePedido(
      mensaje.includes("Stock insuficiente") ||
      mensaje.includes("disponible")
        ? mensaje
        : `No pudimos registrar el pedido. ${mensaje}`
    );

  } finally {
    enviandoPedido = false;

    checkoutButton.textContent = "Continuar pedido";
    checkoutButton.disabled = carrito.size === 0;
  }
});

// ==============================
// INICIAR SITIO
// ==============================

document.querySelector("#current-year").textContent =
  new Date().getFullYear();

actualizarCosecha();
actualizarCarrito();
cargarProductos();
