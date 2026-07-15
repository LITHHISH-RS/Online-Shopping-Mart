const API_URL = '/api';

// Cart Logic
let cart = JSON.parse(localStorage.getItem('cart')) || [];

function updateCartCount() {
    const els = document.querySelectorAll('#cart-count');
    els.forEach(el => el.innerText = cart.length);
}

function addToCart(name, price) {
    cart.push({ name, price, id: Date.now() });
    localStorage.setItem('cart', JSON.stringify(cart));
    updateCartCount();

    // Show a nice toast instead of alert
    const toast = document.createElement('div');
    toast.className = 'toast-msg';
    toast.innerHTML = `✅ ${name} added to cart!`;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 2000);
}

function loadCart() {
    const container = document.getElementById('cart-items');
    if (!container) return;

    if (cart.length === 0) {
        container.innerHTML = '<p class="empty-msg">Your cart is currently empty. <a href="/shop" style="color:var(--primary-light);">Start shopping →</a></p>';
        return;
    }

    container.innerHTML = cart.map((item, index) => `
        <div class="cart-item">
            <span style="flex:2; font-weight:600;">${item.name}</span>
            <span style="flex:1; text-align:center; color:var(--secondary-color); font-weight:700;">$${item.price.toFixed(2)}</span>
            <button onclick="removeFromCart(${index})" style="background:#ef4444; border:none; color:white; padding:0.4rem 1rem; border-radius:6px; cursor:pointer;">Remove</button>
        </div>
    `).join('');

    const subtotal = cart.reduce((sum, item) => sum + item.price, 0);
    const hasDiscount = cart.length >= 10;
    const discountAmount = hasDiscount ? subtotal * 0.15 : 0;
    const finalTotal = subtotal - discountAmount;

    const subtotalEl = document.getElementById('subtotal');
    if (subtotalEl) subtotalEl.innerText = `$${subtotal.toFixed(2)}`;

    const discountEl = document.getElementById('discount');
    if (discountEl) {
        if (hasDiscount) {
            discountEl.innerText = `-$${discountAmount.toFixed(2)}`;
            discountEl.parentElement.style.display = 'flex';
        } else {
            discountEl.parentElement.style.display = 'none';
        }
    }

    const totalEl = document.getElementById('total');
    if (totalEl) totalEl.innerText = `$${finalTotal.toFixed(2)}`;

    const checkoutTotal = document.getElementById('checkout-total');
    if (checkoutTotal) checkoutTotal.innerText = `$${finalTotal.toFixed(2)}`;

    const checkoutItems = document.getElementById('checkout-items');
    if (checkoutItems) {
        let html = cart.map(item => `
            <div style="display:flex; justify-content:space-between; margin-bottom:0.8rem; padding-bottom:0.5rem; border-bottom:1px solid rgba(255,255,255,0.05);">
                <span>${item.name}</span>
                <span style="color:var(--secondary-color); font-weight:700;">$${item.price.toFixed(2)}</span>
            </div>
        `).join('');
        if (hasDiscount) {
            html += `<div style="display:flex; justify-content:space-between; color:#10b981; font-weight:700; margin-top:0.5rem;">
                <span>🎉 15% Bulk Discount</span><span>-$${discountAmount.toFixed(2)}</span>
            </div>`;
        }
        checkoutItems.innerHTML = html;
    }
}

function removeFromCart(index) {
    cart.splice(index, 1);
    localStorage.setItem('cart', JSON.stringify(cart));
    loadCart();
    updateCartCount();
}

// Modal Functions
function openModal(id) { document.getElementById(id).classList.add('active'); }
function closeModal(id) { document.getElementById(id).classList.remove('active'); }

async function openOrdersModal() {
    openModal('orders-modal');
    const list = document.getElementById('orders-list');
    list.innerHTML = '<p class="loading-msg">Fetching your order history...</p>';
    
    try {
        const res = await fetch(`${API_URL}/my-orders`, {
            headers: { 'x-auth-token': localStorage.getItem('token') }
        });
        const orders = await res.json();
        
        if (orders.length === 0) {
            list.innerHTML = '<p class="empty-msg">You haven\'t placed any orders yet.</p>';
            return;
        }

        list.innerHTML = orders.map(order => `
            <div class="order-item">
                <div class="order-header">
                    <span class="order-id">Order #${order._id.slice(-6).toUpperCase()}</span>
                    <span class="order-date">${new Date(order.createdAt).toLocaleDateString()}</span>
                </div>
                <div class="order-details">
                    <p><strong>Status:</strong> <span class="status-badge">${order.status}</span></p>
                    <p><strong>Items:</strong> ${order.items.map(i => i.name).join(', ')}</p>
                    <p><strong>Total:</strong> <span class="order-total">$${order.total.toFixed(2)}</span></p>
                </div>
            </div>
        `).join('');
    } catch (err) {
        list.innerHTML = '<p class="error-msg">Failed to load orders. Please try again later.</p>';
    }
}


// Init
document.addEventListener('DOMContentLoaded', () => {
    updateCartCount();
    loadCart();

    // Auth Check
    const username = localStorage.getItem('username');
    const token = localStorage.getItem('token');
    const currentPage = window.location.pathname.split('/').pop();

    // Protected Pages: If not logged in and trying to access shop, cart or checkout
    const protectedPages = ['shop.html', 'cart.html', 'checkout.html'];
    if (protectedPages.includes(currentPage) && !token) {
        // Redirect to index and show login
        localStorage.setItem('redirect_reason', 'auth_required');
        window.location.href = 'index.html';
        return;
    }

    if (username) updateAuthUI(username);
    
    // Check if we were redirected for auth
    if (localStorage.getItem('redirect_reason') === 'auth_required') {
        localStorage.removeItem('redirect_reason');
        setTimeout(() => {
            openModal('login-modal');
            const loginMsg = document.querySelector('#login-modal .modal-content h2');
            if (loginMsg) loginMsg.innerText = 'Please Login to Shop';
        }, 500);
    }

    // Registration
    const regForm = document.getElementById('register-form');
    if (regForm) {
        regForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('reg-username').value;
            const email = document.getElementById('reg-email').value;
            const password = document.getElementById('reg-password').value;
            try {
                const res = await fetch(`${API_URL}/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    closeModal('register-modal');
                    openModal('login-modal');
                } else { alert(data.message); }
            } catch (err) { alert('Server error. Make sure backend is running.'); }
        });
    }

    // Login
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const password = document.getElementById('login-password').value;
            try {
                const res = await fetch(`${API_URL}/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('username', data.username);
                    localStorage.setItem('userId', data.userId);
                    closeModal('login-modal');
                    updateAuthUI(data.username);
                } else { alert(data.message); }
            } catch (err) { alert('Server error. Make sure backend is running.'); }
        });
    }

    // Checkout Form - Save order to MongoDB
    const checkoutForm = document.getElementById('checkout-form');
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const shipName = document.getElementById('ship-name').value;
            const shipPhone = document.getElementById('ship-phone').value;
            const shipAddress = document.getElementById('ship-address').value;
            const paymentMethod = document.querySelector('input[name="payment"]:checked').value;

            const subtotal = cart.reduce((sum, item) => sum + item.price, 0);
            const hasDiscount = cart.length >= 10;
            const discountAmount = hasDiscount ? subtotal * 0.15 : 0;
            const finalTotal = subtotal - discountAmount;

            try {
                const res = await fetch(`${API_URL}/orders`, {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'x-auth-token': localStorage.getItem('token')
                    },
                    body: JSON.stringify({
                        customerName: shipName,
                        phone: shipPhone,
                        address: shipAddress,
                        paymentMethod: paymentMethod,
                        items: cart.map(item => ({ name: item.name, price: item.price })),
                        subtotal: subtotal,
                        discount: discountAmount,
                        total: finalTotal,
                        userId: localStorage.getItem('userId') || null
                    })
                });
                const data = await res.json();

                if (res.ok) {

                    // Show success screen
                    document.getElementById('checkout-content').style.display = 'none';
                    document.getElementById('success-screen').style.display = 'block';
                    document.getElementById('final-name').innerText = shipName;
                    document.getElementById('final-address').innerText = shipAddress;

                    // Clear cart
                    localStorage.removeItem('cart');
                    cart = [];
                    updateCartCount();
                } else {
                    alert('Order failed: ' + data.message);
                }
            } catch (err) {
                alert('Server error. Please try again.');
            }
        });
    }
});

function updateAuthUI(username) {
    const authContainer = document.getElementById('auth-container');
    if (authContainer) {
        authContainer.innerHTML = `
            <div class="user-profile">
                <span class="user-welcome">Welcome, <strong>${username}</strong>!</span>
                <button class="btn btn-outline btn-sm" onclick="logout()">Logout</button>
            </div>
        `;
    }
    const ordersLink = document.getElementById('my-orders-link');
    if (ordersLink) ordersLink.style.display = 'block';
}


function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('userId');
    window.location.reload();
}

