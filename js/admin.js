// ============================================
// Admin Dashboard Module (Supabase Real-time + Delete Support)
// ============================================
// Note: Add Supabase Auth password protection later

let allOrders = [];
let currentFilter = 'all';
let searchQuery = '';
let supabaseSubscription = null;

// ---- Initialize ----
document.addEventListener('DOMContentLoaded', () => {
  initAdminListeners();
  loadOrders();
});

// ---- Event Listeners ----
function initAdminListeners() {
  // Filter tabs (All | Pending | Completed | Manage Menu)
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      currentFilter = tab.dataset.filter;

      const ordersTableWrapper = document.getElementById('table-wrapper');
      const searchBox = document.getElementById('search-box');
      const summaryBar = document.getElementById('summary-bar');
      const menuSection = document.getElementById('admin-menu-section');

      if (currentFilter === 'menu') {
        if (ordersTableWrapper) ordersTableWrapper.classList.add('hidden');
        if (searchBox) searchBox.classList.add('hidden');
        if (summaryBar) summaryBar.classList.add('hidden');
        if (menuSection) menuSection.classList.remove('hidden');
        loadMenuManagement();
      } else {
        if (ordersTableWrapper) ordersTableWrapper.classList.remove('hidden');
        if (searchBox) searchBox.classList.remove('hidden');
        if (summaryBar) summaryBar.classList.remove('hidden');
        if (menuSection) menuSection.classList.add('hidden');
        renderOrders();
      }
    });
  });

  // Search input
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderOrders();
    });
  }

  // Listen to LocalStorage updates for offline multi-window real-time updates
  window.addEventListener('storage', () => {
    const db = getSupabaseClient();
    if (!db) {
      loadOrdersFromLocalStorage();
    }
  });
}

// ---- Load Orders (Supabase or Local) ----
async function loadOrders() {
  const db = getSupabaseClient();
  if (db && typeof db.from === 'function') {
    try {
      // 1. Initial fetch from Supabase
      const { data, error } = await db
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        allOrders = data.map(normalizeOrder);
        renderOrders();
        updateSummary();
      } else {
        console.warn('Supabase fetch warning, using local orders:', error);
        loadOrdersFromLocalStorage();
      }

      // 2. Real-time Subscription via Supabase WebSockets
      if (!supabaseSubscription) {
        supabaseSubscription = db
          .channel('public:orders')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'orders' },
            (payload) => {
              console.log('Realtime payload received:', payload);
              if (payload.eventType === 'INSERT') {
                allOrders.unshift(normalizeOrder(payload.new));
              } else if (payload.eventType === 'UPDATE') {
                const index = allOrders.findIndex(o => o.id === payload.new.id.toString());
                if (index !== -1) {
                  allOrders[index] = normalizeOrder(payload.new);
                }
              } else if (payload.eventType === 'DELETE') {
                allOrders = allOrders.filter(o => o.id !== payload.old.id.toString());
              }
              renderOrders();
              updateSummary();
            }
          )
          .subscribe();
      }

    } catch (err) {
      console.error('Supabase connection error:', err);
      loadOrdersFromLocalStorage();
    }
  } else {
    loadOrdersFromLocalStorage();
  }
}

// Fallback when Supabase isn't configured yet
function loadOrdersFromLocalStorage() {
  const stored = JSON.parse(localStorage.getItem('local_orders') || '[]');
  allOrders = stored.map(normalizeOrder);
  renderOrders();
  updateSummary();
}

function normalizeOrder(raw) {
  return {
    id: (raw.id || raw.orderId || '').toString(),
    name: raw.name || '—',
    email: raw.email || '—',
    section: raw.section || '',
    items: raw.items || [],
    totalAmount: raw.total_amount !== undefined ? raw.total_amount : (raw.totalAmount || 0),
    status: raw.status || 'pending',
    timestamp: raw.created_at || raw.timestamp || new Date().toISOString()
  };
}

// ---- Filter Orders ----
function getFilteredOrders() {
  let filtered = [...allOrders];

  if (currentFilter !== 'all') {
    filtered = filtered.filter(order => order.status === currentFilter);
  }

  if (searchQuery) {
    filtered = filtered.filter(order => {
      const nameMatch = (order.name || '').toLowerCase().includes(searchQuery);
      const emailMatch = (order.email || '').toLowerCase().includes(searchQuery);
      const sectionMatch = (order.section || '').toLowerCase().includes(searchQuery);
      const idMatch = (order.id || '').toLowerCase().includes(searchQuery);
      return nameMatch || emailMatch || sectionMatch || idMatch;
    });
  }

  return filtered;
}

// ---- Render Orders Table ----
function renderOrders() {
  const tbody = document.getElementById('orders-table-body');
  if (!tbody) return;

  const filtered = getFilteredOrders();

  if (filtered.length === 0) {
    const emptyMessage = searchQuery
      ? 'Try a different search term'
      : currentFilter !== 'all'
        ? `No ${currentFilter} orders`
        : 'Orders will appear here in real-time';

    tbody.innerHTML = `
      <tr>
        <td colspan="8">
          <div class="empty-state">
            <div class="empty-state-icon">📭</div>
            <h3>No orders found</h3>
            <p>${emptyMessage}</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(order => {
    let formattedDate = 'Just now';
    if (order.timestamp) {
      try {
        formattedDate = new Date(order.timestamp).toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short'
        });
      } catch (e) {
        formattedDate = order.timestamp;
      }
    }

    const itemsList = (order.items || []).map(item =>
      `<li>${escapeHtml(item.itemName)} <span>×${item.quantity}</span></li>`
    ).join('');

    const statusClass = order.status === 'completed' ? 'completed' : 'pending';
    const statusLabel = order.status === 'completed' ? 'Completed' : 'Pending';

    const statusBtn = order.status === 'completed'
      ? `<span class="btn-completed-label">✅ Done</span>`
      : `<button class="btn-complete" onclick="markCompleted('${order.id}')" id="btn-${order.id}">✓ Complete</button>`;

    const deleteBtn = `<button class="btn-delete" onclick="deleteOrder('${order.id}')" id="del-${order.id}">🗑️ Delete</button>`;

    const displayId = order.id.length > 10 ? `${order.id.substring(0, 8)}…` : order.id;

    return `
      <tr>
        <td class="order-id-cell" title="${order.id}">${displayId}</td>
        <td>
          <strong>${escapeHtml(order.name)}</strong>
          ${order.section ? `<div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 4px;">Sec: ${escapeHtml(order.section)}</div>` : ''}
        </td>
        <td>${escapeHtml(order.email)}</td>
        <td class="items-cell"><ul class="items-list">${itemsList}</ul></td>
        <td class="amount-cell">₹${order.totalAmount}</td>
        <td><span class="status-badge ${statusClass}"><span class="status-dot"></span>${statusLabel}</span></td>
        <td class="timestamp-cell">${formattedDate}</td>
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            ${statusBtn}
            ${deleteBtn}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// ---- Mark Order as Completed ----
async function markCompleted(orderId) {
  const btn = document.getElementById(`btn-${orderId}`);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '⏳ ...';
  }

  const order = allOrders.find(o => o.id === orderId);
  if (order) {
    order.status = 'completed';
  }

  const db = getSupabaseClient();
  if (db) {
    try {
      await db
        .from('orders')
        .update({ status: 'completed' })
        .eq('id', orderId);
    } catch (err) {
      console.error('Failed to update order status on Supabase:', err);
    }
  }

  const localOrders = JSON.parse(localStorage.getItem('local_orders') || '[]');
  const localTarget = localOrders.find(o => (o.id === orderId || o.orderId === orderId));
  if (localTarget) {
    localTarget.status = 'completed';
    localStorage.setItem('local_orders', JSON.stringify(localOrders));
  }

  renderOrders();
  updateSummary();
}

// ---- Delete Order ----
async function deleteOrder(orderId) {
  if (!confirm(`Are you sure you want to delete Order #${orderId}? This action cannot be undone.`)) {
    return;
  }

  const btn = document.getElementById(`del-${orderId}`);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '⏳ ...';
  }

  // 1. Remove from local array
  allOrders = allOrders.filter(o => o.id !== orderId);
  renderOrders();
  updateSummary();

  // 2. Delete from Supabase
  const db = getSupabaseClient();
  if (db) {
    try {
      const { error } = await db
        .from('orders')
        .delete()
        .eq('id', orderId);

      if (error) {
        console.error('Failed to delete order from Supabase:', error);
      } else {
        console.log('✅ Order deleted from Supabase:', orderId);
      }
    } catch (err) {
      console.error('Supabase delete error:', err);
    }
  }

  // 3. Remove from LocalStorage backup
  try {
    const localOrders = JSON.parse(localStorage.getItem('local_orders') || '[]');
    const updated = localOrders.filter(o => (o.id !== orderId && o.orderId !== orderId));
    localStorage.setItem('local_orders', JSON.stringify(updated));
    window.dispatchEvent(new Event('storage'));
  } catch (e) {
    console.warn('LocalStorage update error:', e);
  }
}

// ---- Update Summary Cards ----
function updateSummary() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const todayOrders = allOrders.filter(order => {
    if (!order.timestamp) return false;
    const d = new Date(order.timestamp);
    return d >= todayStart;
  });

  const pendingOrders = allOrders.filter(order => order.status === 'pending');
  const todayRevenue = todayOrders.reduce((sum, order) => sum + Number(order.totalAmount || 0), 0);

  const totalEl = document.getElementById('summary-total-orders');
  const pendingEl = document.getElementById('summary-pending');
  const revenueEl = document.getElementById('summary-revenue');

  if (totalEl) totalEl.textContent = todayOrders.length;
  if (pendingEl) pendingEl.textContent = pendingOrders.length;
  if (revenueEl) revenueEl.textContent = `₹${todayRevenue}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function resetOrderCounter() {
  if (confirm("Reset order ID counter to 1? The next order placed will start at Order ID: ORD-1.")) {
    localStorage.setItem('order_counter', '0');
    alert("✅ Order ID counter has been reset to 1!");
  }
}

// ============================================
// Menu Management Module
// ============================================

const DEFAULT_ADMIN_MENU_ITEMS = [
  { id: 'item-1', name: 'Brownie Bowl', price: 89, emoji: '🥣', available: true },
  { id: 'item-combo-1', name: 'Special Combo (Brownie Bowl + Cake Pop + Cupcake)', price: 169, emoji: '🎁', available: true },
  { id: 'item-combo-2', name: 'Double Delight (Brownie Bowl + Cake Pop)', price: 119, emoji: '✨', available: true },
];

function getStoredMenu() {
  const stored = localStorage.getItem('custom_menu');
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch(e) {}
  }
  return DEFAULT_ADMIN_MENU_ITEMS;
}

function saveStoredMenu(items) {
  localStorage.setItem('custom_menu', JSON.stringify(items));
  window.dispatchEvent(new Event('storage'));
}

// ---- Switch Admin Tabs ----
function switchAdminTab(tab) {
  const ordersBtn = document.getElementById('tab-orders-btn');
  const menuBtn = document.getElementById('tab-menu-btn');
  const ordersSec = document.getElementById('admin-orders-section');
  const menuSec = document.getElementById('admin-menu-section');

  if (!ordersSec || !menuSec) return;

  if (tab === 'orders') {
    if (ordersBtn) ordersBtn.classList.add('active');
    if (menuBtn) menuBtn.classList.remove('active');
    ordersSec.classList.remove('hidden');
    menuSec.classList.add('hidden');
  } else {
    if (menuBtn) menuBtn.classList.add('active');
    if (ordersBtn) ordersBtn.classList.remove('active');
    menuSec.classList.remove('hidden');
    ordersSec.classList.add('hidden');
    loadMenuManagement();
  }
}

// ---- Render Menu Table in Admin ----
function loadMenuManagement() {
  const tbody = document.getElementById('menu-table-body');
  if (!tbody) return;

  const items = getStoredMenu();

  if (items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <div class="empty-state-icon">🍽️</div>
            <h3>No menu items found</h3>
            <p>Click "Add New Menu Item" to create items.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = items.map(item => {
    const isAvailable = item.available !== false;
    const stockBtnClass = isAvailable ? 'in-stock' : 'out-stock';
    const stockBtnLabel = isAvailable ? '🟢 In Stock' : '🔴 Out of Stock';

    return `
      <tr>
        <td style="font-size: 1.6rem;">${item.emoji || '🍽️'}</td>
        <td><strong>${escapeHtml(item.name)}</strong></td>
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            <strong style="color: var(--primary);">₹${item.price}</strong>
            <button class="btn-edit-price" onclick="editItemPrice('${item.id}')" title="Edit Price">✏️ Edit Price</button>
          </div>
        </td>
        <td>
          <button class="btn-stock-toggle ${stockBtnClass}" onclick="toggleItemStock('${item.id}')">
            ${stockBtnLabel}
          </button>
        </td>
        <td>
          <button class="btn-delete" onclick="deleteMenuItem('${item.id}')">
            🗑️ Delete
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ---- Toggle Out of Stock ----
function toggleItemStock(itemId) {
  const items = getStoredMenu();
  const target = items.find(i => i.id === itemId);
  if (target) {
    target.available = !target.available;
    saveStoredMenu(items);
    loadMenuManagement();
  }
}

// ---- Edit Price ----
function editItemPrice(itemId) {
  const items = getStoredMenu();
  const target = items.find(i => i.id === itemId);
  if (!target) return;

  const newPriceStr = prompt(`Enter new price (₹) for "${target.name}":`, target.price);
  if (newPriceStr !== null) {
    const newPrice = parseInt(newPriceStr.trim(), 10);
    if (!isNaN(newPrice) && newPrice > 0) {
      target.price = newPrice;
      saveStoredMenu(items);
      loadMenuManagement();
    } else {
      alert("Invalid price entered. Please enter a valid number greater than 0.");
    }
  }
}

// ---- Delete Menu Item ----
function deleteMenuItem(itemId) {
  const items = getStoredMenu();
  const target = items.find(i => i.id === itemId);
  if (!target) return;

  if (confirm(`Are you sure you want to delete "${target.name}" from the menu?`)) {
    const updated = items.filter(i => i.id !== itemId);
    saveStoredMenu(updated);
    loadMenuManagement();
  }
}

// ---- Add Item Modal & Emoji Picker ----
function selectEmoji(emoji) {
  const input = document.getElementById('new-item-emoji');
  if (input) input.value = emoji;
  document.querySelectorAll('.emoji-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.textContent.trim() === emoji);
  });
}

function openAddItemModal() {
  const modal = document.getElementById('add-item-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('open');
  }
}

function closeAddItemModal() {
  const modal = document.getElementById('add-item-modal');
  if (modal) {
    modal.classList.remove('open');
    modal.classList.add('hidden');
  }
  const form = document.getElementById('add-item-form');
  if (form) form.reset();
}

function handleAddItemSubmit(event) {
  event.preventDefault();
  const name = document.getElementById('new-item-name').value.trim();
  const price = parseInt(document.getElementById('new-item-price').value.trim(), 10);
  const emoji = document.getElementById('new-item-emoji').value.trim() || '🧁';
  const available = document.getElementById('new-item-stock').value === 'true';

  if (!name || isNaN(price) || price <= 0) {
    alert("Please fill in a valid name and price.");
    return;
  }

  const items = getStoredMenu();
  const newItem = {
    id: `item-custom-${Date.now()}`,
    name: name,
    price: price,
    emoji: emoji,
    available: available
  };

  items.push(newItem);
  saveStoredMenu(items);
  closeAddItemModal();
  loadMenuManagement();
}
