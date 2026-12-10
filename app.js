const state = { type: '', items: [] };

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function iconName(category) {
  return ({ Electronics: 'laptop', Accessories: 'watch', Documents: 'file-text', Clothing: 'shirt', Keys: 'key-round', Books: 'book-open' })[category] || 'package';
}

function formatDate(date) {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T12:00:00`));
}

async function loadItems() {
  const params = new URLSearchParams();
  if (state.type) params.set('type', state.type);
  const category = document.querySelector('#categoryFilter').value;
  const status = document.querySelector('#statusFilter').value;
  const query = document.querySelector('#searchInput').value.trim();
  if (category) params.set('category', category);
  if (status) params.set('status', status);
  if (query) params.set('q', query);

  try {
    state.items = await api(`/api/items?${params}`);
    renderItems();
  } catch (error) {
    showToast(error.message);
  }
}

function renderItems() {
  const grid = document.querySelector('#itemsGrid');
  const empty = document.querySelector('#emptyState');
  grid.innerHTML = '';
  empty.hidden = state.items.length !== 0;

  state.items.forEach(item => {
    const card = document.createElement('article');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-image">
        ${item.imageUrl ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.title)}" onerror="this.remove()">` : `<i data-lucide="${iconName(item.category)}"></i>`}
        <span class="type-badge ${item.type}">${item.type}</span>
      </div>
      <div class="item-body">
        <div class="item-meta"><span>${escapeHtml(item.category)}</span><span>${formatDate(item.date)}</span></div>
        <h3>${escapeHtml(item.title)}</h3>
        <div class="item-location"><i data-lucide="map-pin"></i><span>${escapeHtml(item.location)}</span></div>
        <div class="item-footer"><span class="status">${escapeHtml(item.status)}</span>${item.status === 'open' ? `<button class="claim-btn" data-claim="${item.id}">Make a claim</button>` : ''}</div>
      </div>`;
    grid.appendChild(card);
  });
  lucide.createIcons();
}

async function loadStats() {
  try {
    const stats = await api('/api/stats');
    document.querySelector('#totalStat').textContent = stats.total;
    document.querySelector('#resolvedStat').textContent = stats.resolved;
  } catch (_) {}
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function openModal(modal) { modal.hidden = false; document.body.style.overflow = 'hidden'; }
function closeModal(modal) { modal.hidden = true; document.body.style.overflow = ''; }

const reportModal = document.querySelector('#reportModal');
const claimModal = document.querySelector('#claimModal');
document.querySelector('#openReport').addEventListener('click', () => openModal(reportModal));
document.querySelector('#closeReport').addEventListener('click', () => closeModal(reportModal));
document.querySelector('#closeClaim').addEventListener('click', () => closeModal(claimModal));
[reportModal, claimModal].forEach(modal => modal.addEventListener('click', event => { if (event.target === modal) closeModal(modal); }));

document.querySelector('#reportForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  try {
    await api('/api/items', { method: 'POST', body: JSON.stringify(payload) });
    closeModal(reportModal); form.reset();
    document.querySelector('[name="date"]').value = new Date().toISOString().slice(0, 10);
    showToast('Your report has been published');
    await Promise.all([loadItems(), loadStats()]);
  } catch (error) { showToast(error.message); }
});

document.querySelector('#claimForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  const itemId = payload.itemId;
  delete payload.itemId;
  try {
    await api(`/api/items/${itemId}/claims`, { method: 'POST', body: JSON.stringify(payload) });
    closeModal(claimModal); form.reset();
    showToast('Claim submitted for verification');
  } catch (error) { showToast(error.message); }
});

document.querySelector('#itemsGrid').addEventListener('click', event => {
  const button = event.target.closest('[data-claim]');
  if (!button) return;
  document.querySelector('#claimForm [name="itemId"]').value = button.dataset.claim;
  openModal(claimModal);
});

document.querySelectorAll('[data-type]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-type]').forEach(entry => entry.classList.remove('active'));
  button.classList.add('active'); state.type = button.dataset.type; loadItems();
}));

['categoryFilter', 'statusFilter'].forEach(id => document.querySelector(`#${id}`).addEventListener('change', loadItems));
document.querySelector('#searchButton').addEventListener('click', loadItems);
document.querySelector('#searchInput').addEventListener('keydown', event => { if (event.key === 'Enter') loadItems(); });
document.querySelector('#clearFilters').addEventListener('click', () => {
  document.querySelector('#searchInput').value = ''; document.querySelector('#categoryFilter').value = ''; document.querySelector('#statusFilter').value = '';
  state.type = ''; document.querySelectorAll('[data-type]').forEach(entry => entry.classList.toggle('active', entry.dataset.type === ''));
  loadItems();
});

document.querySelectorAll('.nav-link').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.nav-link').forEach(entry => entry.classList.remove('active')); button.classList.add('active');
  const browse = button.dataset.view === 'browse';
  document.querySelector('#browseSection').hidden = !browse; document.querySelector('#howSection').hidden = browse;
}));

const dateInput = document.querySelector('[name="date"]');
dateInput.value = new Date().toISOString().slice(0, 10);
lucide.createIcons();
loadItems();
loadStats();
