// ═══════════════════════════════════════════════════════════════
//  SPLITWISE CLONE — Main Application
//  Firebase Realtime Database + Vanilla JS
// ═══════════════════════════════════════════════════════════════

import { firebaseConfig } from './firebase-config.js';
import { initializeApp }  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getDatabase, ref, push, set, get, update, remove, onValue, off
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// ── Init Firebase ──────────────────────────────────────────────
let db;
try {
  const app = initializeApp(firebaseConfig);
  db = getDatabase(app);
} catch (e) {
  showConfigError();
}

// ══════════════════════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════════════════════
const state = {
  user:        null,  // { id, name }
  groups:      {},    // groupId → { name, members, ... }
  currentGroup: null, // { id, data }
  groupListener: null,
};

// ══════════════════════════════════════════════════════════════
//  UTILITIES
// ══════════════════════════════════════════════════════════════
function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function fmt(amount) {
  return '₹' + Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function fmtDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function expenseIcon(desc = '') {
  const d = desc.toLowerCase();
  if (/food|eat|dine|dinner|lunch|breakfast|restaurant|cafe|biryani|pizza|burger/.test(d)) return '🍽️';
  if (/drink|beer|wine|bar|pub/.test(d)) return '🍺';
  if (/cab|uber|ola|taxi|auto|bus|train|flight|travel|transport/.test(d)) return '🚗';
  if (/hotel|stay|hostel|airbnb|accommodation/.test(d)) return '🏨';
  if (/movie|film|cinema|show|concert|ticket/.test(d)) return '🎬';
  if (/shop|grocery|market|store|mall|amazon|flipkart/.test(d)) return '🛒';
  if (/medical|doctor|hospital|pharmacy|medicine/.test(d)) return '🏥';
  if (/rent|house|flat|apartment|electricity|wifi|water|gas|bill/.test(d)) return '🏠';
  if (/gift|present/.test(d)) return '🎁';
  return '💸';
}

let toastTimer;
function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show' + (type ? ' ' + type : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2800);
}

function showConfigError() {
  document.body.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f6f7f8;font-family:Nunito,sans-serif;padding:2rem;">
      <div style="background:#fff;border-radius:16px;padding:2rem;max-width:500px;box-shadow:0 8px 32px rgba(0,0,0,.12);text-align:center;">
        <div style="font-size:3rem;margin-bottom:1rem;">⚙️</div>
        <h2 style="color:#4c4c4c;margin-bottom:.5rem;">Firebase Not Configured</h2>
        <p style="color:#888;margin-bottom:1.25rem;">Please follow the setup instructions in <strong>SETUP.md</strong> to connect your Firebase project, then update <strong>firebase-config.js</strong>.</p>
        <a href="SETUP.md" style="background:#1cc29f;color:#fff;padding:.6rem 1.2rem;border-radius:8px;font-weight:700;text-decoration:none;">View Setup Guide</a>
      </div>
    </div>`;
}

// ══════════════════════════════════════════════════════════════
//  SCREEN NAVIGATION
// ══════════════════════════════════════════════════════════════
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

function openModal(id) {
  document.getElementById(id).hidden = false;
}

function closeModal(id) {
  document.getElementById(id).hidden = true;
}

// ══════════════════════════════════════════════════════════════
//  USER MANAGEMENT
// ══════════════════════════════════════════════════════════════
function loadUser() {
  const stored = localStorage.getItem('sw_user');
  if (stored) {
    state.user = JSON.parse(stored);
    enterApp();
  } else {
    showScreen('screen-login');
  }
}

function saveUser(name) {
  const user = { id: uid(), name: name.trim() };
  localStorage.setItem('sw_user', JSON.stringify(user));
  state.user = user;
}

function enterApp() {
  document.getElementById('header-user-name').textContent = state.user.name;
  document.getElementById('groups-greeting').textContent = `Hi, ${state.user.name} 👋`;
  loadMyGroups();
  showScreen('screen-groups');
}

// ══════════════════════════════════════════════════════════════
//  GROUPS
// ══════════════════════════════════════════════════════════════
async function loadMyGroups() {
  const myGroupIds = JSON.parse(localStorage.getItem('sw_my_groups') || '[]');
  const listEl = document.getElementById('groups-list');

  if (myGroupIds.length === 0) {
    listEl.innerHTML = '';
    listEl.appendChild(document.getElementById('groups-empty').cloneNode(true));
    document.getElementById('groups-empty').style.display = '';
    return;
  }

  listEl.innerHTML = '<div style="padding:1.5rem;text-align:center;color:#aaa;">Loading groups…</div>';

  const promises = myGroupIds.map(gid => get(ref(db, `groups/${gid}`)).then(snap => ({ gid, snap })));
  const results  = await Promise.allSettled(promises);

  const validIds = [];
  const groupDataList = [];

  results.forEach(r => {
    if (r.status === 'fulfilled' && r.value.snap.exists()) {
      validIds.push(r.value.gid);
      groupDataList.push({ id: r.value.gid, data: r.value.snap.val() });
    }
  });

  // Update stored list (remove deleted groups)
  localStorage.setItem('sw_my_groups', JSON.stringify(validIds));

  renderGroupsList(groupDataList);
}

function renderGroupsList(groupDataList) {
  const listEl = document.getElementById('groups-list');

  if (groupDataList.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">💸</div>
        <p>No groups yet.</p>
        <span>Create one or join an existing group with a Group ID.</span>
      </div>`;
    return;
  }

  listEl.innerHTML = '';

  groupDataList.forEach(({ id, data }) => {
    // Calculate my balance in this group
    const bal = getMyNetBalance(data);
    const card = document.createElement('div');
    card.className = 'group-card';
    card.dataset.gid = id;

    const memberCount  = Object.keys(data.members  || {}).length;
    const expenseCount = Object.keys(data.expenses  || {}).length;

    let balHtml = '';
    if (Math.abs(bal) < 0.01) {
      balHtml = `<div class="group-card-balance settled">Settled up</div>`;
    } else if (bal < 0) {
      balHtml = `
        <div class="group-card-balance owe">${fmt(-bal)}</div>
        <div class="group-card-balance-label">you owe</div>`;
    } else {
      balHtml = `
        <div class="group-card-balance owed">${fmt(bal)}</div>
        <div class="group-card-balance-label">owed to you</div>`;
    }

    card.innerHTML = `
      <div class="group-card-left">
        <div class="group-avatar">${(data.name || '?')[0].toUpperCase()}</div>
        <div class="group-card-info">
          <div class="group-card-name">${escHtml(data.name || 'Unnamed Group')}</div>
          <div class="group-card-meta">${memberCount} member${memberCount !== 1 ? 's' : ''} · ${expenseCount} expense${expenseCount !== 1 ? 's' : ''}</div>
        </div>
      </div>
      <div>${balHtml}</div>`;

    card.addEventListener('click', () => openGroup(id, data));
    listEl.appendChild(card);
  });
}

function getMyNetBalance(groupData) {
  if (!state.user) return 0;
  const members     = groupData.members     || {};
  const expenses    = groupData.expenses    || {};
  const settlements = groupData.settlements || {};
  const bals = calculateBalances(members, expenses, settlements);
  return bals[state.user.id] || 0;
}

async function createGroup(name) {
  const groupRef = push(ref(db, 'groups'));
  const gid      = groupRef.key;
  const now      = Date.now();

  const groupData = {
    name,
    createdAt: now,
    createdBy: state.user.id,
    members: {
      [state.user.id]: { name: state.user.name, joinedAt: now }
    }
  };

  await set(groupRef, groupData);
  addGroupToMyList(gid);
  toast('Group created!', 'success');
  openGroup(gid, groupData);
}

async function joinGroup(gid) {
  gid = gid.trim();
  if (!gid) { toast('Please enter a Group ID', 'error'); return; }

  const snap = await get(ref(db, `groups/${gid}`));
  if (!snap.exists()) {
    toast('Group not found. Check the ID.', 'error');
    return;
  }

  const groupData = snap.val();

  // Already a member?
  if (groupData.members && groupData.members[state.user.id]) {
    addGroupToMyList(gid);
    toast('You\'re already in this group!');
    closeModal('modal-join-group');
    openGroup(gid, groupData);
    return;
  }

  await update(ref(db, `groups/${gid}/members/${state.user.id}`), {
    name:     state.user.name,
    joinedAt: Date.now()
  });

  addGroupToMyList(gid);
  toast(`Joined "${groupData.name}"!`, 'success');
  closeModal('modal-join-group');
  openGroup(gid, groupData);
}

function addGroupToMyList(gid) {
  const list = JSON.parse(localStorage.getItem('sw_my_groups') || '[]');
  if (!list.includes(gid)) {
    list.push(gid);
    localStorage.setItem('sw_my_groups', JSON.stringify(list));
  }
}

// ══════════════════════════════════════════════════════════════
//  GROUP DETAIL
// ══════════════════════════════════════════════════════════════
function openGroup(gid, initialData) {
  // Clean up previous listener
  if (state.groupListener) {
    off(ref(db, `groups/${state.currentGroup?.id}`), 'value', state.groupListener);
    state.groupListener = null;
  }

  state.currentGroup = { id: gid, data: initialData };
  showScreen('screen-group');
  renderGroupHeader();

  // Subscribe to real-time updates
  const groupRef     = ref(db, `groups/${gid}`);
  state.groupListener = onValue(groupRef, snap => {
    if (!snap.exists()) {
      toast('This group no longer exists.', 'error');
      goBack();
      return;
    }
    state.currentGroup.data = snap.val();
    renderGroupHeader();
    renderActiveTab();
    loadMyGroups(); // refresh group card balance
  });
}

function renderGroupHeader() {
  const { id, data } = state.currentGroup;
  document.getElementById('header-group-name').textContent = data.name || 'Group';
  document.getElementById('group-id-display').textContent  = id;

  // Members chips
  const membersEl = document.getElementById('group-members-preview');
  membersEl.innerHTML = '';
  Object.entries(data.members || {}).forEach(([mid, m]) => {
    const chip  = document.createElement('span');
    chip.className = 'member-chip' + (mid === state.user.id ? ' you' : '');
    chip.textContent = mid === state.user.id ? `${m.name} (you)` : m.name;
    membersEl.appendChild(chip);
  });
}

function goBack() {
  if (state.groupListener) {
    off(ref(db, `groups/${state.currentGroup?.id}`), 'value', state.groupListener);
    state.groupListener = null;
  }
  state.currentGroup = null;
  loadMyGroups();
  showScreen('screen-groups');
}

// ── Tabs ────────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  document.getElementById(`tab-${tab}`).classList.add('active');
  state.activeTab = tab;
  renderActiveTab();
}

function renderActiveTab() {
  const tab = state.activeTab || 'expenses';
  if (tab === 'expenses')    renderExpenses();
  if (tab === 'balances')    renderBalances();
  if (tab === 'settlements') renderSettlements();
}

// ══════════════════════════════════════════════════════════════
//  EXPENSES
// ══════════════════════════════════════════════════════════════
function renderExpenses() {
  const { data } = state.currentGroup;
  const expenses  = data.expenses  || {};
  const members   = data.members   || {};
  const listEl    = document.getElementById('expenses-list');

  const sorted = Object.entries(expenses).sort((a, b) => {
    const da = new Date(b[1].date || 0);
    const db_ = new Date(a[1].date || 0);
    return da - db_;
  });

  if (sorted.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🧾</div>
        <p>No expenses yet.</p>
        <span>Add your first expense to start splitting!</span>
      </div>`;
    return;
  }

  listEl.innerHTML = '';
  sorted.forEach(([eid, exp]) => {
    const card   = document.createElement('div');
    card.className = 'exp-card';

    const myShare  = exp.splits?.[state.user.id] || 0;
    const iPaid    = exp.paidBy === state.user.id;
    const iWasHere = myShare > 0;

    let youLabel = '', youClass = 'neutral';
    if (iPaid && myShare > 0) {
      const youAreOwed = exp.amount - myShare;
      if (youAreOwed > 0.01) {
        youLabel = `you paid · owed ${fmt(youAreOwed)}`;
        youClass = 'owed';
      } else {
        youLabel = 'you paid (for yourself)';
        youClass = 'paid';
      }
    } else if (iPaid) {
      youLabel = `you paid ${fmt(exp.amount)}`;
      youClass = 'paid';
    } else if (iWasHere) {
      youLabel = `you owe ${fmt(myShare)}`;
      youClass = 'owe';
    } else {
      youLabel = 'not involved';
      youClass = 'neutral';
    }

    card.innerHTML = `
      <div class="exp-left">
        <div class="exp-icon">${expenseIcon(exp.description)}</div>
        <div class="exp-info">
          <div class="exp-desc">${escHtml(exp.description)}</div>
          <div class="exp-meta">${fmtDate(exp.date)} · paid by ${escHtml(exp.paidByName || 'Unknown')}</div>
        </div>
      </div>
      <div class="exp-right">
        <div class="exp-amount">${fmt(exp.amount)}</div>
        <div class="exp-you ${youClass}">${youLabel}</div>
      </div>`;

    card.addEventListener('click', () => showExpenseDetail(eid, exp));
    listEl.appendChild(card);
  });
}

function showExpenseDetail(eid, exp) {
  const members = state.currentGroup.data.members || {};
  const body    = document.getElementById('expense-detail-body');

  const splitsRows = Object.entries(exp.splits || {}).map(([mid, amt]) => {
    const name = members[mid]?.name || mid;
    const isYou = mid === state.user.id;
    return `<tr>
      <td>${escHtml(name)}${isYou ? ' <em>(you)</em>' : ''}</td>
      <td>${fmt(amt)}</td>
    </tr>`;
  }).join('');

  body.innerHTML = `
    <div class="expense-detail-grid">
      <div class="expense-detail-item">
        <div class="expense-detail-label">Description</div>
        <div class="expense-detail-value">${escHtml(exp.description)}</div>
      </div>
      <div class="expense-detail-item">
        <div class="expense-detail-label">Amount</div>
        <div class="expense-detail-value">${fmt(exp.amount)}</div>
      </div>
      <div class="expense-detail-item">
        <div class="expense-detail-label">Date</div>
        <div class="expense-detail-value">${fmtDate(exp.date)}</div>
      </div>
      <div class="expense-detail-item">
        <div class="expense-detail-label">Paid by</div>
        <div class="expense-detail-value">${escHtml(exp.paidByName || 'Unknown')}</div>
      </div>
      <div class="expense-detail-item">
        <div class="expense-detail-label">Split type</div>
        <div class="expense-detail-value">${exp.splitType === 'equal' ? 'Split equally' : 'Custom split'}</div>
      </div>
    </div>
    <div style="margin-top:1rem;">
      <div class="expense-detail-label" style="margin-bottom:.5rem;">Split breakdown</div>
      <table class="splits-table">
        <thead><tr><th>Member</th><th>Owes</th></tr></thead>
        <tbody>${splitsRows}</tbody>
      </table>
    </div>`;

  document.getElementById('btn-delete-expense').onclick = () => deleteExpense(eid);
  openModal('modal-expense-detail');
}

async function deleteExpense(eid) {
  if (!confirm('Delete this expense? This cannot be undone.')) return;
  await remove(ref(db, `groups/${state.currentGroup.id}/expenses/${eid}`));
  closeModal('modal-expense-detail');
  toast('Expense deleted', 'success');
}

// ── Add Expense Modal ──────────────────────────────────────────
function openAddExpenseModal() {
  const members = state.currentGroup.data.members || {};
  const paidByEl = document.getElementById('expense-paid-by');
  paidByEl.innerHTML = '';

  Object.entries(members).forEach(([mid, m]) => {
    const opt = document.createElement('option');
    opt.value = mid;
    opt.textContent = mid === state.user.id ? `${m.name} (you)` : m.name;
    if (mid === state.user.id) opt.selected = true;
    paidByEl.appendChild(opt);
  });

  document.getElementById('expense-date').value        = today();
  document.getElementById('expense-description').value = '';
  document.getElementById('expense-amount').value      = '';
  document.getElementById('expense-modal-title').textContent = 'Add an Expense';
  document.getElementById('split-equal-preview').textContent = '';
  document.getElementById('split-custom-inputs').classList.add('hidden');
  document.getElementById('split-custom-inputs').innerHTML = '';
  document.getElementById('custom-split-error').classList.add('hidden');

  // Reset split tabs
  document.querySelectorAll('.split-tab').forEach(t => t.classList.toggle('active', t.dataset.split === 'equal'));
  state.activeSplit = 'equal';

  buildCustomSplitInputs();
  updateEqualPreview();

  openModal('modal-add-expense');
}

function buildCustomSplitInputs() {
  const members  = state.currentGroup.data.members || {};
  const container = document.getElementById('split-custom-inputs');
  container.innerHTML = '';
  Object.entries(members).forEach(([mid, m]) => {
    const row = document.createElement('div');
    row.className = 'split-custom-row';
    row.innerHTML = `
      <span class="split-custom-name">${escHtml(m.name)}${mid === state.user.id ? ' <em>(you)</em>' : ''}</span>
      <input type="number" min="0" step="0.01" placeholder="0.00" data-mid="${mid}" class="custom-split-input" />`;
    container.appendChild(row);
  });
}

function updateEqualPreview() {
  const members = state.currentGroup.data.members || {};
  const count   = Object.keys(members).length;
  const amount  = parseFloat(document.getElementById('expense-amount').value) || 0;
  const each    = count > 0 ? amount / count : 0;
  document.getElementById('split-equal-preview').textContent =
    count > 0
      ? `${fmt(amount)} ÷ ${count} members = ${fmt(each)} each`
      : 'No members yet';
}

async function saveExpense() {
  const description = document.getElementById('expense-description').value.trim();
  const amountRaw   = parseFloat(document.getElementById('expense-amount').value);
  const date        = document.getElementById('expense-date').value;
  const paidBy      = document.getElementById('expense-paid-by').value;
  const members     = state.currentGroup.data.members || {};
  const paidByName  = members[paidBy]?.name || '';

  if (!description) { toast('Enter a description', 'error'); return; }
  if (!amountRaw || amountRaw <= 0) { toast('Enter a valid amount', 'error'); return; }
  if (!date) { toast('Pick a date', 'error'); return; }

  const amount    = Math.round(amountRaw * 100) / 100;
  const splitType = state.activeSplit || 'equal';
  let splits      = {};

  const memberIds = Object.keys(members);

  if (splitType === 'equal') {
    const each = Math.round((amount / memberIds.length) * 100) / 100;
    memberIds.forEach((mid, i) => {
      // Last person absorbs rounding difference
      splits[mid] = i === memberIds.length - 1
        ? Math.round((amount - each * (memberIds.length - 1)) * 100) / 100
        : each;
    });
  } else {
    // Custom
    let total = 0;
    const inputs = document.querySelectorAll('.custom-split-input');
    const errEl  = document.getElementById('custom-split-error');
    errEl.classList.add('hidden');

    inputs.forEach(inp => {
      const v = parseFloat(inp.value) || 0;
      splits[inp.dataset.mid] = Math.round(v * 100) / 100;
      total += v;
    });

    total = Math.round(total * 100) / 100;
    if (Math.abs(total - amount) > 0.02) {
      errEl.textContent = `Custom splits total ${fmt(total)} but expense is ${fmt(amount)}. They must match.`;
      errEl.classList.remove('hidden');
      return;
    }
  }

  const expenseData = {
    description,
    amount,
    date,
    paidBy,
    paidByName,
    splitType,
    splits,
    createdAt: Date.now(),
    createdBy: state.user.id
  };

  await push(ref(db, `groups/${state.currentGroup.id}/expenses`), expenseData);
  closeModal('modal-add-expense');
  toast('Expense added!', 'success');
}

// ══════════════════════════════════════════════════════════════
//  BALANCES
// ══════════════════════════════════════════════════════════════
function calculateBalances(members, expenses, settlements) {
  const balances = {};
  Object.keys(members).forEach(mid => { balances[mid] = 0; });

  Object.values(expenses || {}).forEach(exp => {
    balances[exp.paidBy] = (balances[exp.paidBy] || 0) + Number(exp.amount);
    Object.entries(exp.splits || {}).forEach(([mid, amt]) => {
      balances[mid] = (balances[mid] || 0) - Number(amt);
    });
  });

  Object.values(settlements || {}).forEach(s => {
    balances[s.from] = (balances[s.from] || 0) - Number(s.amount); // they paid
    balances[s.to]   = (balances[s.to]   || 0) + Number(s.amount); // they received
  });

  // Round to 2 dp
  Object.keys(balances).forEach(mid => {
    balances[mid] = Math.round(balances[mid] * 100) / 100;
  });

  return balances;
}

function simplifyDebts(balances, members) {
  const debts     = [];
  const owers     = [];
  const receivers = [];

  Object.entries(balances).forEach(([mid, bal]) => {
    if (bal < -0.01)  owers.push({ id: mid, amount: -bal });
    else if (bal > 0.01) receivers.push({ id: mid, amount: bal });
  });

  while (owers.length > 0 && receivers.length > 0) {
    const ower     = owers[0];
    const receiver = receivers[0];
    const amount   = Math.round(Math.min(ower.amount, receiver.amount) * 100) / 100;

    debts.push({
      from:     ower.id,
      fromName: members[ower.id]?.name || ower.id,
      to:       receiver.id,
      toName:   members[receiver.id]?.name || receiver.id,
      amount
    });

    ower.amount     = Math.round((ower.amount - amount) * 100) / 100;
    receiver.amount = Math.round((receiver.amount - amount) * 100) / 100;

    if (ower.amount < 0.01)     owers.shift();
    if (receiver.amount < 0.01) receivers.shift();
  }

  return debts;
}

function renderBalances() {
  const { data }    = state.currentGroup;
  const members     = data.members     || {};
  const expenses    = data.expenses    || {};
  const settlements = data.settlements || {};
  const balances    = calculateBalances(members, expenses, settlements);
  const debts       = simplifyDebts(balances, members);
  const container   = document.getElementById('balances-content');

  let html = '';

  // ── Total expense summary ──────────────────────
  const totalExpenses = Object.values(expenses).reduce((s, e) => s + Number(e.amount), 0);
  const totalSettled  = Object.values(settlements).reduce((s, st) => s + Number(st.amount), 0);

  html += `
    <div class="balance-summary-card">
      <div class="balance-section-title">Group Summary</div>
      <div class="member-balance-row">
        <span class="member-balance-name">Total expenses</span>
        <span class="member-balance-val" style="color:var(--text-dark)">${fmt(totalExpenses)}</span>
      </div>
      <div class="member-balance-row">
        <span class="member-balance-name">Total settled</span>
        <span class="member-balance-val pos">${fmt(totalSettled)}</span>
      </div>
    </div>`;

  // ── Individual net balances ──────────────────────
  html += `
    <div class="balance-summary-card">
      <div class="balance-section-title">Individual Balances</div>`;

  Object.entries(balances).forEach(([mid, bal]) => {
    const name  = members[mid]?.name || mid;
    const isYou = mid === state.user.id;
    const cls   = Math.abs(bal) < 0.01 ? 'zero' : bal > 0 ? 'pos' : 'neg';
    const label = Math.abs(bal) < 0.01 ? 'settled up'
                : bal > 0 ? `is owed ${fmt(bal)}`
                : `owes ${fmt(-bal)}`;
    html += `
      <div class="member-balance-row">
        <span class="member-balance-name">${escHtml(name)}${isYou ? ' <em>(you)</em>' : ''}</span>
        <span class="member-balance-val ${cls}">${label}</span>
      </div>`;
  });

  html += `</div>`;

  // ── Simplified debts ──────────────────────
  html += `<div class="balance-section-title" style="margin-top:.5rem;">Who Owes Whom (Simplified)</div>`;

  if (debts.length === 0) {
    html += `
      <div class="balance-card settled-all">
        <span>🎉 All settled up! No outstanding debts.</span>
      </div>`;
  } else {
    debts.forEach(d => {
      const isYouFrom = d.from === state.user.id;
      const isYouTo   = d.to   === state.user.id;
      const cardClass = isYouFrom ? 'debt' : isYouTo ? 'credit' : '';
      html += `
        <div class="balance-card ${cardClass}">
          <div class="balance-names">
            <span class="balance-from">${escHtml(d.fromName)}${isYouFrom ? ' <em>(you)</em>' : ''}</span>
            <span class="balance-arrow">→</span>
            <span class="balance-to">${escHtml(d.toName)}${isYouTo ? ' <em>(you)</em>' : ''}</span>
            <div class="balance-sub">${escHtml(d.fromName)} owes ${escHtml(d.toName)}</div>
          </div>
          <span class="balance-amount ${isYouFrom ? 'debt' : isYouTo ? 'credit' : ''}">${fmt(d.amount)}</span>
        </div>`;
    });
  }

  container.innerHTML = html;
}

// ══════════════════════════════════════════════════════════════
//  SETTLEMENTS
// ══════════════════════════════════════════════════════════════
function renderSettlements() {
  const settlements = state.currentGroup.data.settlements || {};
  const members     = state.currentGroup.data.members     || {};
  const listEl      = document.getElementById('settlements-list');

  const sorted = Object.entries(settlements).sort((a, b) => {
    return new Date(b[1].date || 0) - new Date(a[1].date || 0);
  });

  if (sorted.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✅</div>
        <p>No payments recorded yet.</p>
        <span>Record a payment when someone settles up.</span>
      </div>`;
    return;
  }

  listEl.innerHTML = '';
  sorted.forEach(([sid, s]) => {
    const isYouFrom = s.from === state.user.id;
    const isYouTo   = s.to   === state.user.id;
    const card = document.createElement('div');
    card.className = 'settle-card';
    card.innerHTML = `
      <div class="settle-icon">💳</div>
      <div class="settle-info">
        <div class="settle-desc">
          ${escHtml(s.fromName || 'Someone')}${isYouFrom ? ' <em>(you)</em>' : ''}
          → ${escHtml(s.toName || 'Someone')}${isYouTo ? ' <em>(you)</em>' : ''}
        </div>
        <div class="settle-meta">${fmtDate(s.date)} · ${escHtml(s.method || '')}${s.notes ? ' · ' + escHtml(s.notes) : ''}</div>
      </div>
      <div class="settle-amount">${fmt(s.amount)}</div>`;
    listEl.appendChild(card);
  });
}

function openAddSettlementModal() {
  const members = state.currentGroup.data.members || {};
  const fromEl  = document.getElementById('settlement-from');
  const toEl    = document.getElementById('settlement-to');
  fromEl.innerHTML = '';
  toEl.innerHTML   = '';

  Object.entries(members).forEach(([mid, m]) => {
    [fromEl, toEl].forEach(sel => {
      const opt = document.createElement('option');
      opt.value = mid;
      opt.textContent = mid === state.user.id ? `${m.name} (you)` : m.name;
      sel.appendChild(opt);
    });
  });

  // Pre-fill from = current user
  fromEl.value = state.user.id;
  // Pre-fill to = first other member
  const others = Object.keys(members).filter(m => m !== state.user.id);
  if (others.length > 0) toEl.value = others[0];

  // Pre-fill amount from simplified debts
  const balances = calculateBalances(members, state.currentGroup.data.expenses || {}, state.currentGroup.data.settlements || {});
  const debts    = simplifyDebts(balances, members);
  const myDebt   = debts.find(d => d.from === state.user.id);
  if (myDebt) {
    document.getElementById('settlement-amount').value = myDebt.amount;
    toEl.value = myDebt.to;
  } else {
    document.getElementById('settlement-amount').value = '';
  }

  document.getElementById('settlement-date').value  = today();
  document.getElementById('settlement-notes').value = '';
  openModal('modal-add-settlement');
}

async function saveSettlement() {
  const from    = document.getElementById('settlement-from').value;
  const to      = document.getElementById('settlement-to').value;
  const amount  = parseFloat(document.getElementById('settlement-amount').value);
  const method  = document.getElementById('settlement-method').value;
  const date    = document.getElementById('settlement-date').value;
  const notes   = document.getElementById('settlement-notes').value.trim();
  const members = state.currentGroup.data.members || {};

  if (from === to)     { toast('Payer and recipient cannot be the same', 'error'); return; }
  if (!amount || amount <= 0) { toast('Enter a valid amount', 'error'); return; }
  if (!date)           { toast('Pick a date', 'error'); return; }

  await push(ref(db, `groups/${state.currentGroup.id}/settlements`), {
    from,
    fromName: members[from]?.name || '',
    to,
    toName:   members[to]?.name   || '',
    amount:   Math.round(amount * 100) / 100,
    method,
    date,
    notes,
    createdAt: Date.now(),
    createdBy: state.user.id
  });

  closeModal('modal-add-settlement');
  toast('Payment recorded!', 'success');
  switchTab('settlements');
}

// ══════════════════════════════════════════════════════════════
//  PRINT
// ══════════════════════════════════════════════════════════════
function preparePrint() {
  const { id, data } = state.currentGroup;
  const members      = data.members     || {};
  const expenses     = data.expenses    || {};
  const settlements  = data.settlements || {};
  const balances     = calculateBalances(members, expenses, settlements);
  const debts        = simplifyDebts(balances, members);

  // Header
  document.getElementById('print-group-title').textContent = data.name || 'Group';
  document.getElementById('print-date').textContent        = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById('print-members-line').textContent =
    'Members: ' + Object.values(members).map(m => m.name).join(', ');

  // ── Balance Summary ──────────────────────────────────────────
  const balHtml = debts.length === 0
    ? '<div class="print-balance-row"><span class="print-balance-settled">🎉 All settled up! No outstanding debts.</span></div>'
    : debts.map(d => `
        <div class="print-balance-row">
          <span><strong>${escHtml(d.fromName)}</strong> <span class="print-balance-arrow">→</span> <strong>${escHtml(d.toName)}</strong></span>
          <span class="print-balance-amt owe">${fmt(d.amount)}</span>
        </div>`).join('');
  document.getElementById('print-balances').innerHTML = balHtml;

  // ── Expenses Table ───────────────────────────────────────────
  const sortedExp = Object.entries(expenses).sort((a, b) => new Date(a[1].date || 0) - new Date(b[1].date || 0));
  let totalAmt    = 0;

  const expRows = sortedExp.map(([eid, exp]) => {
    totalAmt += Number(exp.amount);
    const splitStr = exp.splitType === 'equal'
      ? `Equal (${Object.keys(exp.splits || {}).length} members)`
      : Object.entries(exp.splits || {})
          .map(([mid, amt]) => `${members[mid]?.name || mid}: ${fmt(amt)}`)
          .join(', ');
    return `<tr>
      <td>${fmtDate(exp.date)}</td>
      <td>${escHtml(exp.description)}</td>
      <td>${escHtml(exp.paidByName || '')}</td>
      <td style="text-align:right;font-weight:700">${fmt(exp.amount)}</td>
      <td style="font-size:9pt">${escHtml(splitStr)}</td>
    </tr>`;
  }).join('');

  document.getElementById('print-expenses-body').innerHTML = expRows ||
    '<tr><td colspan="5" style="color:#aaa;text-align:center">No expenses</td></tr>';
  document.getElementById('print-expenses-foot').innerHTML =
    `<tr><td colspan="3" style="text-align:right">Total</td><td style="text-align:right">${fmt(totalAmt)}</td><td></td></tr>`;

  // ── Settlements Table ────────────────────────────────────────
  const sortedSet = Object.entries(settlements).sort((a, b) => new Date(a[1].date || 0) - new Date(b[1].date || 0));

  const setRows = sortedSet.map(([, s]) => `<tr>
    <td>${fmtDate(s.date)}</td>
    <td>${escHtml(s.fromName || '')}</td>
    <td>${escHtml(s.toName   || '')}</td>
    <td style="text-align:right;font-weight:700;color:#1cc29f">${fmt(s.amount)}</td>
    <td>${escHtml(s.method || '')}</td>
    <td style="font-size:9pt">${escHtml(s.notes || '')}</td>
  </tr>`).join('');

  document.getElementById('print-settlements-body').innerHTML = setRows ||
    '<tr><td colspan="6" style="color:#aaa;text-align:center">No settlements recorded</td></tr>';

  window.print();
}

// ══════════════════════════════════════════════════════════════
//  SECURITY HELPER
// ══════════════════════════════════════════════════════════════
function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ══════════════════════════════════════════════════════════════
//  EVENT LISTENERS
// ══════════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', () => {
  if (!db) return; // Firebase not configured

  // ── Login ──
  document.getElementById('btn-continue').addEventListener('click', () => {
    const name = document.getElementById('user-name-input').value.trim();
    if (!name) { toast('Please enter your name', 'error'); return; }
    saveUser(name);
    enterApp();
  });
  document.getElementById('user-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-continue').click();
  });

  // ── Change name ──
  document.getElementById('btn-change-name').addEventListener('click', () => {
    localStorage.removeItem('sw_user');
    state.user = null;
    showScreen('screen-login');
    document.getElementById('user-name-input').value = '';
  });

  // ── Groups screen ──
  document.getElementById('btn-create-group').addEventListener('click', () => {
    document.getElementById('new-group-name').value = '';
    openModal('modal-create-group');
  });
  document.getElementById('btn-join-group').addEventListener('click', () => {
    document.getElementById('join-group-id').value = '';
    openModal('modal-join-group');
  });

  // ── Create group modal ──
  document.getElementById('btn-create-group-confirm').addEventListener('click', () => {
    const name = document.getElementById('new-group-name').value.trim();
    if (!name) { toast('Enter a group name', 'error'); return; }
    closeModal('modal-create-group');
    createGroup(name);
  });
  document.getElementById('new-group-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-create-group-confirm').click();
  });

  // ── Join group modal ──
  document.getElementById('btn-join-group-confirm').addEventListener('click', () => {
    const gid = document.getElementById('join-group-id').value.trim();
    joinGroup(gid);
  });
  document.getElementById('join-group-id').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btn-join-group-confirm').click();
  });

  // ── Group detail ──
  document.getElementById('btn-back').addEventListener('click', goBack);

  document.getElementById('btn-copy-id').addEventListener('click', () => {
    const gid = state.currentGroup?.id || '';
    navigator.clipboard.writeText(gid).then(() => toast('Group ID copied!', 'success'));
  });

  document.getElementById('btn-print').addEventListener('click', preparePrint);

  // ── Tabs ──
  document.querySelectorAll('.tab').forEach(t => {
    t.addEventListener('click', () => switchTab(t.dataset.tab));
  });

  // ── Add Expense ──
  document.getElementById('btn-add-expense').addEventListener('click', openAddExpenseModal);
  document.getElementById('btn-save-expense').addEventListener('click', saveExpense);

  document.getElementById('expense-amount').addEventListener('input', () => {
    if (state.activeSplit === 'equal') updateEqualPreview();
  });

  document.querySelectorAll('.split-tab').forEach(t => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.split-tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      state.activeSplit = t.dataset.split;
      const isCustom = state.activeSplit === 'custom';
      document.getElementById('split-custom-inputs').classList.toggle('hidden', !isCustom);
      document.getElementById('split-equal-preview').style.display = isCustom ? 'none' : '';
      if (!isCustom) updateEqualPreview();
    });
  });

  // ── Add Settlement ──
  document.getElementById('btn-add-settlement').addEventListener('click', openAddSettlementModal);
  document.getElementById('btn-save-settlement').addEventListener('click', saveSettlement);

  // ── Modal closes ──
  document.querySelectorAll('.modal-close, .modal-cancel').forEach(btn => {
    btn.addEventListener('click', () => {
      const overlay = btn.closest('.modal-overlay');
      if (overlay) overlay.hidden = true;
    });
  });

  // Close modal on backdrop click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.hidden = true;
    });
  });

  // ── Keyboard Escape ──
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay:not([hidden])').forEach(m => { m.hidden = true; });
    }
  });

  // ── Bootstrap ──
  loadUser();
});
