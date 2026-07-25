// ============================================
// Order Submission, Supabase DB & Email Automation
// ============================================

function showToast(message, type = 'success') {
  document.querySelectorAll('.toast').forEach(t => t.remove());

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${type === 'success' ? '✅' : '❌'}</span>
    <span>${message}</span>
  `;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 400);
  }, 5000);
}

function showLoading() {
  document.getElementById('loading-overlay').classList.add('visible');
}

function hideLoading() {
  document.getElementById('loading-overlay').classList.remove('visible');
}

function validateForm() {
  let valid = true;

  const nameInput = document.getElementById('customer-name');
  const emailInput = document.getElementById('customer-email');
  const sectionInput = document.getElementById('customer-section');
  const nameError = document.getElementById('name-error');
  const emailError = document.getElementById('email-error');
  const sectionError = document.getElementById('section-error');

  nameInput.classList.remove('error');
  emailInput.classList.remove('error');
  if (sectionInput) sectionInput.classList.remove('error');
  nameError.classList.remove('show');
  emailError.classList.remove('show');
  if (sectionError) sectionError.classList.remove('show');

  const name = nameInput.value.trim();
  if (!name) {
    nameInput.classList.add('error');
    nameError.textContent = 'Please enter your name';
    nameError.classList.add('show');
    valid = false;
  } else if (name.length < 2) {
    nameInput.classList.add('error');
    nameError.textContent = 'Name must be at least 2 characters';
    nameError.classList.add('show');
    valid = false;
  }

  const email = emailInput.value.trim();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i;
  if (!email) {
    emailInput.classList.add('error');
    emailError.textContent = 'Please enter your email address';
    emailError.classList.add('show');
    valid = false;
  } else if (!emailRegex.test(email)) {
    emailInput.classList.add('error');
    emailError.textContent = 'Please enter a valid email address (e.g., name@gmail.com)';
    emailError.classList.add('show');
    valid = false;
  }

  const section = sectionInput ? sectionInput.value.trim() : '';
  if (sectionInput && !section) {
    sectionInput.classList.add('error');
    sectionError.textContent = 'Please enter your section';
    sectionError.classList.add('show');
    valid = false;
  }

  if (getCartItemCount() === 0) {
    showToast('Please add at least one item to your cart', 'error');
    valid = false;
  }

  if (!valid) {
    closeCartDrawer();
    showToast('Please fill in your Name, Email and Section first!', 'error');
    if (!name) {
      nameInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameInput.focus();
    } else if (!email || !emailRegex.test(email)) {
      emailInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      emailInput.focus();
    } else if (sectionInput && !section) {
      sectionInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      sectionInput.focus();
    }
  }

  return valid;
}

let isOrderSubmitting = false;

// ---- Place Order Function ----
async function placeOrder() {
  if (isOrderSubmitting) return;
  if (!validateForm()) return;

  isOrderSubmitting = true;
  const name = document.getElementById('customer-name').value.trim();
  const email = document.getElementById('customer-email').value.trim();
  const sectionInput = document.getElementById('customer-section');
  const section = sectionInput ? sectionInput.value.trim() : '';

  const items = getCartItems();
  const totalAmount = getCartTotal();
  const orderDate = new Date();

  // Sequential Order ID starting at 1
  let currentSeq = parseInt(localStorage.getItem('order_counter') || '0', 10);
  if (isNaN(currentSeq) || currentSeq < 0) currentSeq = 0;
  currentSeq += 1;
  localStorage.setItem('order_counter', currentSeq.toString());
  let orderId = `ORD-${currentSeq}`;

  showLoading();
  closeCartDrawer();

  try {
    // 1. Insert order into Supabase
    const db = getSupabaseClient();
    if (db && typeof db.from === 'function') {
      const { data, error } = await db
        .from('orders')
        .insert([{
          name: name,
          email: email,
          items: items,
          total_amount: totalAmount,
          status: 'pending',
          section: section // Custom column
        }])
        .select();

      if (error) {
        console.error('Supabase DB Insert Error:', error);
        alert(`Supabase DB Error: ${error.message || JSON.stringify(error)}`);
      } else if (data && data.length > 0 && data[0].id) {
        orderId = data[0].id.toString();
        console.log('✅ Order saved to Supabase with ID:', orderId);
      }
    } else {
      console.warn('Supabase DB client not active.');
    }

    const localOrder = {
      orderId: orderId,
      id: orderId,
      name: name,
      email: email,
      section: section,
      items: items,
      totalAmount: totalAmount,
      total_amount: totalAmount,
      status: 'pending',
      timestamp: orderDate.toISOString(),
      created_at: orderDate.toISOString()
    };

    // Backup to local storage for multi-window sync
    const localOrders = JSON.parse(localStorage.getItem('local_orders') || '[]');
    localOrders.unshift(localOrder);
    localStorage.setItem('local_orders', JSON.stringify(localOrders));
    window.dispatchEvent(new Event('storage'));

    // 2. Dispatch Automated Receipt Email
    await dispatchOrderEmail({
      email: email,
      name: name,
      section: section,
      orderId: orderId,
      items: items,
      totalAmount: totalAmount,
      dateStr: orderDate.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    });

    // 3. Store order summary for receipt screen
    sessionStorage.setItem('lastOrder', JSON.stringify(localOrder));

    hideLoading();
    window.location.href = 'order-placed.html';

  } catch (error) {
    isOrderSubmitting = false;
    console.error('Error placing order:', error);
    hideLoading();
    showToast(`Order submission error: ${error.message || 'Please try again.'}`, 'error');
  }
}

// ---- Dispatch Email (EmailJS v4 Compliant & Resend API) ----
async function dispatchOrderEmail(orderData) {
  const itemsSummary = orderData.items.map(i => `${i.itemName} x${i.quantity} (₹${i.price * i.quantity})`).join('\n');
  const itemsHtml = orderData.items.map(i => `<div style="padding:4px 0;"><strong>${i.itemName}</strong> × ${i.quantity} — ₹${i.price * i.quantity}</div>`).join('');

  // A. EmailJS v4 SDK Integration
  const isEmailJSReady = typeof CONFIG !== 'undefined' && 
                         CONFIG.EMAILJS_PUBLIC_KEY && 
                         CONFIG.EMAILJS_PUBLIC_KEY !== 'YOUR_EMAILJS_PUBLIC_KEY' && 
                         typeof emailjs !== 'undefined';

  if (isEmailJSReady) {
    try {
      if (typeof emailjs.init === 'function') {
        emailjs.init({ publicKey: CONFIG.EMAILJS_PUBLIC_KEY });
      }

      const templateParams = {
        email: orderData.email,
        to_email: orderData.email,
        reply_to: orderData.email,
        recipient: orderData.email,
        user_email: orderData.email,
        name: orderData.name,
        to_name: orderData.name,
        user_name: orderData.name,
        customer_name: orderData.name,
        from_name: 'Crave Corner',
        section: orderData.section || '',
        order_id: orderData.orderId,
        items_summary: itemsSummary,
        items_html: itemsHtml,
        total_amount: `₹${orderData.totalAmount}`,
        total_price: `₹${orderData.totalAmount}`,
        order_date: orderData.dateStr
      };

      console.log('📧 Sending EmailJS to:', orderData.email, 'with params:', templateParams);

      const res = await emailjs.send(
        CONFIG.EMAILJS_SERVICE_ID,
        CONFIG.EMAILJS_TEMPLATE_ID,
        templateParams,
        CONFIG.EMAILJS_PUBLIC_KEY
      );

      console.log('✅ Receipt email dispatched via EmailJS to:', orderData.email, res);
      return;
    } catch (e) {
      console.warn('⚠️ EmailJS Notice:', e);
    }
  }

  // B. Resend API Backup
  if (typeof CONFIG !== 'undefined' && CONFIG.RESEND_API_KEY && CONFIG.RESEND_API_KEY !== 'YOUR_RESEND_API_KEY') {
    const itemRowsHtml = orderData.items.map(item => `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #f0e6de; font-size: 14px; font-weight: 600; color: #2b2623;">${item.itemName}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #f0e6de; font-size: 14px; text-align: center; color: #7a726a;">×${item.quantity}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #f0e6de; font-size: 14px; text-align: right; color: #7a726a;">₹${item.price}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #f0e6de; font-size: 14px; text-align: right; font-weight: 700; color: #ff6b35;">₹${item.price * item.quantity}</td>
      </tr>
    `).join('');

    const emailHtml = `
    <div style="font-family: 'Segoe UI', Helvetica, Arial, sans-serif; background-color: #f4efea; padding: 30px 15px; margin: 0;">
      <div style="max-width: 520px; margin: 0 auto; background-color: #faf6f0; border-radius: 24px; padding: 32px; box-shadow: 0 10px 30px rgba(0,0,0,0.08);">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; width: 60px; height: 60px; line-height: 60px; background: linear-gradient(145deg, #ff7b47, #e8551f); border-radius: 16px; font-size: 30px; color: white;">🍽️</div>
          <h1 style="color: #2b2623; margin: 16px 0 6px; font-size: 22px;">Crave Corner</h1>
          <p style="color: #7a726a; margin: 0; font-size: 14px; font-weight: 500;">Thank you for your order! 🎉</p>
        </div>

        <div style="background-color: #ffffff; border-radius: 16px; padding: 20px; margin-bottom: 24px; box-shadow: inset 2px 2px 5px rgba(0,0,0,0.03);">
          <p style="margin: 0 0 8px; font-size: 14px; color: #7a726a;">Hi <strong style="color: #2b2623;">${orderData.name}</strong> ${orderData.section ? `(Section: ${orderData.section})` : ''},</p>
          <p style="margin: 0; font-size: 13px; color: #7a726a; line-height: 1.5;">Your food order has been placed successfully and is being prepared!</p>
        </div>

        <div style="background-color: #ffffff; border-radius: 16px; padding: 20px; margin-bottom: 24px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 13px; color: #7a726a;">
            <span>Order ID: <strong style="color: #1b9aaa; font-family: monospace;">#${orderData.orderId}</strong></span>
            <span>${orderData.dateStr}</span>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-top: 14px;">
            <thead>
              <tr style="background-color: #f4efea;">
                <th style="padding: 8px 14px; text-align: left; font-size: 11px; text-transform: uppercase; color: #7a726a;">Item</th>
                <th style="padding: 8px 14px; text-align: center; font-size: 11px; text-transform: uppercase; color: #7a726a;">Qty</th>
                <th style="padding: 8px 14px; text-align: right; font-size: 11px; text-transform: uppercase; color: #7a726a;">Price</th>
                <th style="padding: 8px 14px; text-align: right; font-size: 11px; text-transform: uppercase; color: #7a726a;">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${itemRowsHtml}
            </tbody>
          </table>

          <div style="margin-top: 16px; padding-top: 14px; border-top: 2px solid #f4efea; text-align: right;">
            <span style="font-size: 14px; color: #7a726a; font-weight: 600; margin-right: 12px;">Total Paid</span>
            <span style="font-size: 20px; font-weight: 800; color: #ff6b35;">₹${orderData.totalAmount}</span>
          </div>
        </div>

        <div style="background-color: #fff6e5; border-radius: 16px; padding: 16px; text-align: center; border: 1px dashed #ffa62b;">
          <p style="margin: 0; font-size: 13px; color: #2b2623; font-weight: 600;">📋 Please present this email receipt at the food stall counter to pick up your order.</p>
        </div>

        <p style="text-align: center; margin: 24px 0 0; font-size: 12px; color: #b3aaa1;">Crave Corner — College Food Stall System</p>
      </div>
    </div>
    `;

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${CONFIG.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: 'onboarding@resend.dev',
          to: [orderData.email],
          subject: `Your Order Receipt #${orderData.orderId} — Crave Corner`,
          html: emailHtml
        })
      });

      const resData = await response.json();
      if (response.ok) {
        console.log('✅ Resend email delivered successfully:', resData);
      } else {
        console.error('❌ Resend API Error:', resData);
      }
    } catch (err) {
      console.error('Failed to dispatch email via Resend API:', err);
    }
  }
}

// Bind Order Button
document.addEventListener('DOMContentLoaded', () => {
  const orderBtn = document.getElementById('place-order-btn');
  if (orderBtn) {
    orderBtn.addEventListener('click', placeOrder);
  }
});
