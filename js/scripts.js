
// scripts.js - DecoHogar (mejorado)
// Contiene: registro service worker, PWA install prompt, carrito, galería modal, notificaciones, scroll suave y animaciones.

// ===== REGISTRO DEL SERVICE WORKER (INICIALIZACIÓN) =====
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/service-worker.js');
      console.log('✅ Service Worker registrado:', reg.scope);
    } catch (err) {
      console.error('❌ Error al registrar Service Worker:', err);
    }
  });
}

// ===== PWA - Instalación (beforeinstallprompt) =====
let deferredPrompt = null;
const btnInstalar = document.getElementById ? document.getElementById('btn-instalar') : null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (btnInstalar) {
    btnInstalar.style.display = 'inline-block';
  }
});

if (btnInstalar) {
  btnInstalar.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    btnInstalar.style.display = 'none';
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    console.log(choice.outcome === 'accepted' ? 'Usuario instaló la app' : 'Usuario canceló instalación');
    deferredPrompt = null;
  });
}

// ===== UTIL - formatear moneda MXN =====
function formatMXN(value) {
  return value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
}

// ===== TOAST / NOTIFICACIÓN SIMPLE =====
function crearToast(mensaje, tipo = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast-notification toast-${tipo}`;
  toast.textContent = mensaje;
  document.body.appendChild(toast);
  // entrada
  setTimeout(() => toast.classList.add('visible'), 50);
  // salida
  setTimeout(() => {
    toast.classList.remove('visible');
    setTimeout(() => toast.remove(), 400);
  }, 2600);
}

// ===== CARRITO DE COMPRAS (Mejorado) =====
class CarritoCompras {
  constructor() {
    this.items = this.cargarCarrito();
    this.init();
  }

  init() {
    this.cacheDOM();
    this.bindEvents();
    this.renderizarCarrito();
    this.actualizarContador();
  }

  cacheDOM() {
    this.btnToggle = document.getElementById('toggle-carrito');
    this.panel = document.getElementById('carrito-panel');
    this.contenedorItems = document.getElementById('carrito-items');
    this.countEl = document.getElementById('cart-count');
    this.totalEl = document.getElementById('total-precio');
    this.btnVaciar = document.getElementById('vaciar-carrito');
    this.btnFinalizar = document.getElementById('finalizar-compra');
    this.btnCerrar = document.getElementById('cerrar-carrito');
  }

  bindEvents() {
    if (this.btnToggle) {
      this.btnToggle.addEventListener('click', () => this.togglePanel());
    }
    if (this.btnCerrar) {
      this.btnCerrar.addEventListener('click', () => this.cerrarPanel());
    }
    if (this.btnVaciar) {
      this.btnVaciar.addEventListener('click', () => this.vaciarCarrito());
    }
    if (this.btnFinalizar) {
      this.btnFinalizar.addEventListener('click', () => this.finalizarCompra());
    }

    // Delegación de eventos dentro del contenedor de items (para +, - y eliminar)
    document.addEventListener('click', (e) => {
      const target = e.target;
      if (target.matches('.add-to-cart')) {
        const producto = this.extraerProductoDesdeBoton(target);
        this.agregarProducto(producto);
      }

      if (target.matches('.btn-eliminar')) {
        const id = target.getAttribute('data-id');
        this.eliminarProducto(id);
      }

      if (target.matches('.btn-cantidad')) {
        const id = target.getAttribute('data-id');
        const cambio = parseInt(target.getAttribute('data-cambio'), 10);
        this.actualizarCantidad(id, cambio);
      }
    });

    // Cerrar panel si clic fuera (pero no al actualizar cantidad) - solo cuando está abierto y clic fuera
    document.addEventListener('click', (e) => {
      if (!this.panel) return;
      if (!this.panel.classList.contains('active')) return;

      const isClickInside = this.panel.contains(e.target) || (this.btnToggle && this.btnToggle.contains(e.target));
      if (!isClickInside) {
        this.cerrarPanel();
      }
    });

    // Evitar que el panel se cierre al interactuar con sus propios botones (por si el click burbuja)
    this.panel && this.panel.addEventListener('click', (e) => e.stopPropagation());
  }

  extraerProductoDesdeBoton(button) {
    const card = button.closest('.card');
    const img = card ? card.querySelector('img') : null;
    return {
      id: button.getAttribute('data-id'),
      nombre: button.getAttribute('data-name'),
      precio: parseFloat(button.getAttribute('data-price')) || 0,
      imagen: img ? img.src : ''
    };
  }

  agregarProducto(producto) {
    const itemExistente = this.items.find(item => item.id === producto.id);
    if (itemExistente) {
      itemExistente.cantidad++;
    } else {
      this.items.push({ ...producto, cantidad: 1 });
    }
    this.guardarCarrito();
    this.renderizarCarrito();
    this.actualizarContador();
    crearToast(`${producto.nombre} agregado al carrito`);
    this.abrirPanel();
  }

  eliminarProducto(id) {
    this.items = this.items.filter(item => item.id !== id);
    this.guardarCarrito();
    this.renderizarCarrito();
    this.actualizarContador();
    crearToast('Producto eliminado', 'warning');
  }

  actualizarCantidad(id, cambio) {
    const item = this.items.find(i => i.id === id);
    if (!item) return;
    item.cantidad += cambio;
    if (item.cantidad <= 0) {
      // confirmar eliminación
      if (confirm('¿Eliminar este producto del carrito?')) {
        this.eliminarProducto(id);
      } else {
        item.cantidad = 1;
      }
    }
    this.guardarCarrito();
    this.renderizarCarrito();
    this.actualizarContador();
  }

  vaciarCarrito() {
    if (this.items.length === 0) return;
    if (confirm('¿Estás seguro de vaciar el carrito?')) {
      this.items = [];
      this.guardarCarrito();
      this.renderizarCarrito();
      this.actualizarContador();
      crearToast('Carrito vaciado', 'warning');
    }
  }

  finalizarCompra() {
    if (this.items.length === 0) {
      alert('El carrito está vacío');
      return;
    }
    const total = this.calcularTotal();
    if (confirm(`Confirmar compra por ${formatMXN(total)}?`)) {
      // Aquí puedes integrar tu backend / pasarela
      alert('¡Gracias por tu compra! Nos contactaremos pronto.');
      this.items = [];
      this.guardarCarrito();
      this.renderizarCarrito();
      this.actualizarContador();
      this.cerrarPanel();
    }
  }

  calcularTotal() {
    return this.items.reduce((acc, item) => acc + (item.precio * item.cantidad), 0);
  }

  actualizarContador() {
    const totalItems = this.items.reduce((t, i) => t + i.cantidad, 0);
    if (this.countEl) this.countEl.textContent = totalItems;
  }

  abrirPanel() {
    this.panel && this.panel.classList.add('active');
  }

  cerrarPanel() {
    this.panel && this.panel.classList.remove('active');
  }

  togglePanel() {
    this.panel && this.panel.classList.toggle('active');
  }

  renderizarCarrito() {
    if (!this.contenedorItems) return;
    if (this.items.length === 0) {
      this.contenedorItems.innerHTML = '<p class="carrito-vacio">Tu carrito está vacío</p>';
      if (this.totalEl) this.totalEl.textContent = '$0 MXN';
      return;
    }

    this.contenedorItems.innerHTML = this.items.map(item => `
      <div class="carrito-item">
        <img src="${item.imagen}" alt="${item.nombre}" class="carrito-item-img">
        <div class="carrito-item-info">
          <div class="carrito-item-name">${item.nombre}</div>
          <div class="carrito-item-price">${formatMXN(item.precio)}</div>
          <div class="carrito-item-cantidad">
            <button class="btn-cantidad" data-id="${item.id}" data-cambio="-1">-</button>
            <span class="cantidad-text">${item.cantidad}</span>
            <button class="btn-cantidad" data-id="${item.id}" data-cambio="1">+</button>
            <button class="btn-eliminar" data-id="${item.id}">Eliminar</button>
          </div>
        </div>
      </div>
    `).join('');

    if (this.totalEl) this.totalEl.textContent = formatMXN(this.calcularTotal());
  }

  guardarCarrito() {
    try {
      localStorage.setItem('carrito', JSON.stringify(this.items));
    } catch (err) {
      console.warn('No se pudo guardar carrito en localStorage', err);
    }
  }

  cargarCarrito() {
    try {
      const saved = localStorage.getItem('carrito');
      return saved ? JSON.parse(saved) : [];
    } catch (err) {
      return [];
    }
  }
}

// ===== GALERÍA - Modal lightbox con zoom y teclado =====
class GaleriaModal {
  constructor() {
    this.modal = document.getElementById('modal-galeria');
    this.modalImg = document.getElementById('img-modal');
    this.caption = document.querySelector('.modal-caption');
    this.cerrarBtn = document.querySelector('.cerrar-modal');
    this.init();
  }

  init() {
    document.querySelectorAll('.galeria img').forEach(img => {
      img.style.cursor = 'zoom-in';
      img.addEventListener('click', () => this.abrirModal(img));
    });

    if (this.cerrarBtn) this.cerrarBtn.addEventListener('click', () => this.cerrarModal());
    if (this.modal) {
      this.modal.addEventListener('click', (e) => {
        if (e.target === this.modal) this.cerrarModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.cerrarModal();
      if (e.key === 'ArrowRight') this.siguiente();
      if (e.key === 'ArrowLeft') this.anterior();
    });

    // colección de imágenes para navegación
    this.images = Array.from(document.querySelectorAll('.galeria img'));
    this.currentIndex = -1;
  }

  abrirModal(imgEl) {
    const src = imgEl.src;
    const alt = imgEl.alt || '';
    this.currentIndex = this.images.indexOf(imgEl);
    this.modal.style.display = 'flex';
    this.modal.classList.add('open');
    this.modalImg.src = src;
    this.caption.textContent = alt;
    document.body.style.overflow = 'hidden';
    // transición suave
    setTimeout(() => this.modalImg.classList.add('visible'), 20);
  }

  cerrarModal() {
    if (!this.modal) return;
    this.modalImg.classList.remove('visible');
    this.modal.classList.remove('open');
    setTimeout(() => {
      this.modal.style.display = 'none';
      this.modalImg.src = '';
      document.body.style.overflow = 'auto';
    }, 200);
  }

  siguiente() {
    if (this.currentIndex < 0) return;
    const next = (this.currentIndex + 1) % this.images.length;
    this.abrirModal(this.images[next]);
  }

  anterior() {
    if (this.currentIndex < 0) return;
    const prev = (this.currentIndex - 1 + this.images.length) % this.images.length;
    this.abrirModal(this.images[prev]);
  }
}

// ===== SCROLL SUAVE y Animaciones al aparecer =====
function inicializarScrollSuave() {
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const href = this.getAttribute('href');
      if (!href || href === '#') return;
      e.preventDefault();
      const target = document.querySelector(href);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

function inicializarAnimaciones() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
      }
    });
  }, { threshold: 0.12 });

  document.querySelectorAll('.card, .galeria img, section').forEach(el => {
    el.classList.add('will-animate');
    observer.observe(el);
  });
}

// ===== FORMULARIO CONTACTO (simulado) =====
function inicializarFormulario() {
  const form = document.getElementById('contacto-form');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(form);
    // Simulación de envío
    console.log('Enviando contacto:', {
      nombre: data.get('nombre'),
      email: data.get('email'),
      mensaje: data.get('mensaje')
    });
    crearToast('Mensaje enviado. ¡Gracias!', 'success');
    form.reset();
  });
}

// ===== ESTILOS DINÁMICOS PARA TOASTS Y ANIMACIONES (inyectados) =====
(function addDynamicStyles() {
  const css = `
    .toast-notification {
      position: fixed;
      left: 50%;
      transform: translateX(-50%) translateY(40px);
      bottom: 20px;
      background: #333;
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      z-index: 9999;
      opacity: 0;
      transition: all 0.35s ease;
      font-weight: 600;
      box-shadow: 0 6px 18px rgba(0,0,0,0.25);
    }
    .toast-notification.visible { opacity: 1; transform: translateX(-50%) translateY(0); }
    .toast-success { background: #2d8a4d; }
    .toast-warning { background: #b45309; }

    /* Modal galería */
    .modal-galeria {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.85);
      justify-content: center;
      align-items: center;
      z-index: 5000;
    }
    .modal-galeria.open { display: flex; }
    .modal-galeria .modal-contenido {
      max-width: 90%;
      max-height: 80%;
      border-radius: 8px;
      transition: transform 0.18s ease, opacity 0.18s ease;
      transform: scale(0.98);
      opacity: 0;
    }
    .modal-galeria .modal-contenido.visible {
      transform: scale(1);
      opacity: 1;
    }
    .modal-galeria .cerrar-modal {
      position: absolute;
      top: 18px;
      right: 24px;
      font-size: 28px;
      color: white;
      cursor: pointer;
    }
    .modal-caption {
      position: absolute;
      bottom: 36px;
      left: 50%;
      transform: translateX(-50%);
      color: #fff;
      font-weight: 600;
    }

    /* Animaciones al entrar */
    .will-animate { opacity: 0; transform: translateY(18px); transition: all 0.6s ease; }
    .will-animate.in-view { opacity: 1; transform: translateY(0); }

    /* Carrito tweaks */
    .carrito-panel { transition: right 0.36s cubic-bezier(.2,.9,.2,1); }
    .carrito-item { display:flex; gap:10px; margin-bottom:12px; align-items:center; }
    .carrito-item-img { width:64px; height:64px; object-fit:cover; border-radius:6px; }

    .btn-instalar {
      position: fixed;
      bottom: 90px;
      right: 20px;
      z-index: 3000;
      background: #FFD76A;
      border: none;
      padding: 10px 14px;
      border-radius: 10px;
      font-weight: 700;
      box-shadow: 0 6px 14px rgba(0,0,0,0.18);
      cursor: pointer;
    }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
})();

// ===== INICIALIZAR TODO =====
let carrito;

document.addEventListener('DOMContentLoaded', () => {
  carrito = new CarritoCompras();
  new GaleriaModal();
  inicializarFormulario();
  inicializarScrollSuave();
  inicializarAnimaciones();
  console.log('✅ scripts.js inicializado');
});
