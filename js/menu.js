// ============================================
// Menu & Cart Module (Supabase + Local Fallback)
// ============================================

// Default menu items
const DEFAULT_MENU = [
  { id: 'item-1', name: 'Brownie Bowl', price: 89, emoji: '🥣', available: true },
  { id: 'item-combo-1', name: 'Special Combo (Brownie Bowl + Cake Pop + Cupcake)', price: 169, emoji: '🎁', available: true },
  { id: 'item-combo-2', name: 'Double Delight (Brownie Bowl + Cake Pop)', price: 119, emoji: '✨', available: true },
];

// ---- State ----
let cart = {};
let menuItems = [];

// ---- Initialize ----
async function initMenu() {
  loadMenuFromStorage();
  renderMenu();
  updateCartBar();

  const db = getSupabaseClient();
  if (db) {
    try {
      const { data, error } = await db
        .from('menu')
        .select('*');

      if (!error && data && data.length > 0) {
        menuItems = data.map(item => ({
          id: item.id || `item-${item.name}`,
          name: item.name,
          price: item.price,
          emoji: item.emoji || '🍽️',
          available: item.available !== undefined ? item.available : true
        }));
        localStorage.setItem('custom_menu', JSON.stringify(menuItems));
        renderMenu();
        updateCartBar();
      }
    } catch (err) {
      console.warn('Supabase menu fetch failed, using stored menu:', err);
    }
  }
}

function loadMenuFromStorage() {
  const storedMenu = localStorage.getItem('custom_menu');
  if (storedMenu) {
    try {
      const parsed = JSON.parse(storedMenu);
      if (Array.isArray(parsed) && parsed.length > 0) {
        menuItems = parsed;
        return;
      }
    } catch(e) {}
  }
  menuItems = DEFAULT_MENU;
}

// Listen for storage events (real-time sync when admin modifies menu)
window.addEventListener('storage', () => {
  loadMenuFromStorage();
  renderMenu();
  updateCartBar();
});

// ---- Render Menu Cards ----
function renderMenu() {
  const grid = document.getElementById('menu-grid');
  if (!grid) return;
  grid.innerHTML = '';

  menuItems.forEach(item => {
    const qty = cart[item.id]?.quantity || 0;
    const isAvailable = item.available !== false;
    const card = document.createElement('div');
    card.className = `menu-card ${isAvailable ? '' : 'out-of-stock'}`;
    card.id = `card-${item.id}`;

    const outOfStockBadge = isAvailable ? '' : `<div class="out-of-stock-badge">Out of Stock</div>`;

    const actionsHtml = isAvailable ? `
      <div class="qty-stepper">
        <button class="qty-btn" onclick="changeQty('${item.id}', -1)" aria-label="Decrease quantity">−</button>
        <span class="qty-value" id="qty-${item.id}">${qty}</span>
        <button class="qty-btn" onclick="changeQty('${item.id}', 1)" aria-label="Increase quantity">+</button>
      </div>
      <button class="btn-add-cart ${qty > 0 ? 'added' : ''}" id="btn-add-${item.id}" onclick="addToCart('${item.id}')">
        ${qty > 0 ? '✓ Added' : '+ Add'}
      </button>
    ` : `
      <button class="btn-add-cart disabled" disabled style="width: 100%;">
        Sold Out
      </button>
    `;

    card.innerHTML = `
      ${outOfStockBadge}
      <div class="menu-card-header">
        <div class="menu-card-emoji">${item.emoji || '🍽️'}</div>
        <div class="menu-card-info">
          <div class="menu-card-name">${item.name}</div>
          <div class="menu-card-price">₹${item.price}</div>
        </div>
      </div>
      <div class="menu-card-actions">
        ${actionsHtml}
      </div>
    `;
    grid.appendChild(card);
  });
  
  // Initialize the curvy dome scroll effect
  initCurvyScroll(grid);
}

// ---- Curvy Dome Scroll Effect ----
function initCurvyScroll(grid) {
  function updateCards() {
    const cards = grid.querySelectorAll('.menu-card');
    if (!cards.length) return;
    
    const gridRect = grid.getBoundingClientRect();
    const gridCenter = gridRect.left + gridRect.width / 2;

    cards.forEach(card => {
      const cardRect = card.getBoundingClientRect();
      const cardCenter = cardRect.left + cardRect.width / 2;
      
      // Calculate distance from center
      const dist = cardCenter - gridCenter;
      
      // Normalize ratio (-1 to 1) based on half the container width
      let ratio = dist / (gridRect.width * 0.5);
      ratio = Math.max(-1, Math.min(1, ratio));

      // Gentle scroll effect – small vertical lift and fade
      const scale = 1; // keep full size
      const rotateY = 0;
      const translateY = Math.pow(ratio, 2) * 10; // slight lift
      const opacity = 1 - Math.abs(ratio) * 0.2; // subtle fade

      card.style.transform = `perspective(800px) translateY(${translateY}px) scale(${scale}) rotateY(${rotateY}deg)`;
      card.style.opacity = opacity;
      
      // Adjust z-index so the center card is always on top
      card.style.zIndex = Math.round(100 - Math.abs(ratio) * 100);
    });
  }

  // Run on scroll with performance optimization
  grid.addEventListener('scroll', () => {
    window.requestAnimationFrame(updateCards);
  }, { passive: true });

  // Run on window resize
  window.addEventListener('resize', () => {
    window.requestAnimationFrame(updateCards);
  });

  // Initial calculation (slight timeout to allow DOM to settle)
  setTimeout(() => window.requestAnimationFrame(updateCards), 50);
}

// ---- Quantity Control ----
function changeQty(itemId, delta) {
  const item = menuItems.find(m => m.id === itemId);
  if (!item) return;

  const current = cart[itemId]?.quantity || 0;
  const newQty = Math.max(0, Math.min(20, current + delta));

  if (newQty === 0) {
    delete cart[itemId];
  } else {
    cart[itemId] = {
      itemName: item.name,
      price: item.price,
      quantity: newQty,
      emoji: item.emoji || '🍽️'
    };
  }

  // Update menu card UI
  const qtyEl = document.getElementById(`qty-${itemId}`);
  if (qtyEl) qtyEl.textContent = newQty;

  const btnEl = document.getElementById(`btn-add-${itemId}`);
  if (btnEl) {
    btnEl.className = `btn-add-cart ${newQty > 0 ? 'added' : ''}`;
    btnEl.innerHTML = newQty > 0 ? '✓ Added' : '+ Add';
  }

  updateCartBar();
  updateCartDrawer();
}

function addToCart(itemId) {
  const current = cart[itemId]?.quantity || 0;
  if (current === 0) {
    changeQty(itemId, 1);
  }
}

// ---- Cart Helpers ----
function getCartItemCount() {
  return Object.values(cart).reduce((sum, item) => sum + item.quantity, 0);
}

function getCartTotal() {
  return Object.values(cart).reduce((sum, item) => sum + (item.price * item.quantity), 0);
}

function getCartItems() {
  return Object.entries(cart).map(([id, item]) => ({
    itemName: item.itemName,
    quantity: item.quantity,
    price: item.price
  }));
}

// ---- Floating Cart Bar ----
function updateCartBar() {
  const bar = document.getElementById('cart-bar');
  const countEl = document.getElementById('cart-bar-count');
  const totalEl = document.getElementById('cart-bar-total');
  const textEl = document.getElementById('cart-bar-text');

  if (!bar) return;

  const count = getCartItemCount();
  const total = getCartTotal();

  if (count > 0) {
    bar.classList.add('visible');
    countEl.textContent = count;
    totalEl.textContent = `₹${total}`;
    textEl.textContent = `${count} item${count > 1 ? 's' : ''} in cart`;
  } else {
    bar.classList.remove('visible');
  }
}

// ---- Cart Drawer ----
function openCartDrawer() {
  document.getElementById('cart-overlay').classList.add('open');
  document.getElementById('cart-drawer').classList.add('open');
  document.body.style.overflow = 'hidden';
  updateCartDrawer();
}

function closeCartDrawer() {
  document.getElementById('cart-overlay').classList.remove('open');
  document.getElementById('cart-drawer').classList.remove('open');
  document.body.style.overflow = '';
}

function updateCartDrawer() {
  const body = document.getElementById('cart-drawer-body');
  const totalEl = document.getElementById('cart-total-amount');
  const orderBtn = document.getElementById('place-order-btn');

  if (!body) return;

  const items = Object.entries(cart);

  if (items.length === 0) {
    body.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon">🛒</div>
        <p>Your cart is empty</p>
      </div>
    `;
    if (totalEl) totalEl.textContent = '₹0';
    if (orderBtn) orderBtn.disabled = true;
    return;
  }

  if (orderBtn) orderBtn.disabled = false;

  let html = '';
  items.forEach(([id, item]) => {
    html += `
      <div class="cart-item">
        <div class="cart-item-emoji">${item.emoji}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${item.itemName}</div>
          <div class="cart-item-price">₹${item.price} each</div>
        </div>
        <div class="cart-item-qty">
          <button onclick="cartChangeQty('${id}', -1)" aria-label="Decrease">−</button>
          <span>${item.quantity}</span>
          <button onclick="cartChangeQty('${id}', 1)" aria-label="Increase">+</button>
        </div>
        <div class="cart-item-subtotal">₹${item.price * item.quantity}</div>
        <button class="cart-item-remove" onclick="removeFromCart('${id}')" aria-label="Remove item">✕</button>
      </div>
    `;
  });

  body.innerHTML = html;
  if (totalEl) totalEl.textContent = `₹${getCartTotal()}`;
}

function cartChangeQty(itemId, delta) {
  changeQty(itemId, delta);
}

function removeFromCart(itemId) {
  delete cart[itemId];

  const qtyEl = document.getElementById(`qty-${itemId}`);
  if (qtyEl) qtyEl.textContent = '0';

  const btnEl = document.getElementById(`btn-add-${itemId}`);
  if (btnEl) {
    btnEl.className = 'btn-add-cart';
    btnEl.innerHTML = '+ Add';
  }

  updateCartBar();
  updateCartDrawer();
}

// ---- Bootstrap ----
document.addEventListener('DOMContentLoaded', initMenu);
