// ============================================
// Order Placed Page — Display Order Summary
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  const orderData = sessionStorage.getItem('lastOrder');

  if (!orderData) {
    // No order data found — redirect to home page
    window.location.href = 'index.html';
    return;
  }

  const order = JSON.parse(orderData);

  // Populate order details
  document.getElementById('order-id').textContent = order.orderId;
  document.getElementById('detail-name').textContent = order.name;
  document.getElementById('detail-email').textContent = order.email;
  
  if (order.section) {
    document.getElementById('section-row').style.display = 'flex';
    document.getElementById('detail-section').textContent = order.section;
  }

  // Format date
  const date = new Date(order.timestamp);
  document.getElementById('detail-date').textContent = date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });

  // Render items table
  const tbody = document.getElementById('order-items-body');
  if (tbody) {
    tbody.innerHTML = '';
    order.items.forEach(item => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${item.itemName}</td>
        <td style="text-align: center;">×${item.quantity}</td>
        <td style="text-align: right;">₹${item.price}</td>
        <td class="item-total" style="text-align: right;">₹${item.price * item.quantity}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Grand total
  document.getElementById('order-total').textContent = `₹${order.totalAmount}`;
});
