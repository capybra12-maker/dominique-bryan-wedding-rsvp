(() => {
  const TOKEN_KEY = 'db_wedding_host_token';
  const STORAGE_KEY = 'db_wedding_rsvps_v1';
  const STATIC_TOKEN = 'static-local-host-session';
  const DEFAULT_PASSCODE = 'DB2027';

  let allRsvps = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let isStaticMode = false;

  const loginView = document.getElementById('login-view');
  const dashboardView = document.getElementById('dashboard-view');
  const headerActions = document.getElementById('header-actions');
  const logoutBtn = document.getElementById('logout-btn');
  const loginForm = document.getElementById('login-form');
  const loginError = document.getElementById('login-error');
  const portalAlert = document.getElementById('portal-alert');
  const tbody = document.getElementById('rsvp-tbody');
  const emptyState = document.getElementById('empty-state');

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
  }

  function showPortalAlert(msg, isError = false) {
    portalAlert.textContent = msg;
    portalAlert.className = `alert ${isError ? 'alert-error' : 'alert-success'}`;
    portalAlert.classList.remove('hidden');
    setTimeout(() => portalAlert.classList.add('hidden'), 5000);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text ?? '');
    return div.innerHTML;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function readLocalRsvps() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeLocalRsvps(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function computeLocalStats(rsvps) {
    let attendingResponses = 0;
    let decliningResponses = 0;
    let totalAttendingGuests = 0;
    let dietaryCount = 0;
    for (const r of rsvps) {
      if (r.attendance === 'attending') {
        attendingResponses += 1;
        totalAttendingGuests += Number(r.partySize) || 1;
        if (r.dietaryNotes) dietaryCount += 1;
      } else {
        decliningResponses += 1;
      }
    }
    return {
      totalResponses: rsvps.length,
      attendingResponses,
      decliningResponses,
      totalAttendingGuests,
      dietaryCount,
      seatLimit: null
    };
  }

  async function apiFetch(url, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(url, { ...options, headers });
    if (res.status === 404 || res.status === 405) {
      const err = new Error('STATIC_MODE');
      err.isStatic = true;
      throw err;
    }
    if (res.status === 401) {
      setToken('');
      showLogin();
      throw new Error('Session expired. Please sign in again.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  function showLogin() {
    loginView.classList.remove('hidden');
    dashboardView.classList.add('hidden');
    headerActions.classList.add('hidden');
    logoutBtn.classList.add('hidden');
  }

  function showDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    headerActions.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
  }

  function updateStats(stats) {
    document.getElementById('kpi-total-guests').textContent = String(stats.totalAttendingGuests ?? 0);
    document.getElementById('kpi-attending').textContent = String(stats.attendingResponses ?? 0);
    document.getElementById('kpi-declining').textContent = String(stats.decliningResponses ?? 0);
    document.getElementById('kpi-total').textContent = String(stats.totalResponses ?? 0);
    document.getElementById('kpi-dietary').textContent = String(stats.dietaryCount ?? 0);

    document.getElementById('count-all').textContent = String(stats.totalResponses ?? 0);
    document.getElementById('count-attending').textContent = String(stats.attendingResponses ?? 0);
    document.getElementById('count-declining').textContent = String(stats.decliningResponses ?? 0);
  }

  function renderTable() {
    const q = searchQuery.toLowerCase();
    const filtered = allRsvps.filter((r) => {
      if (activeFilter !== 'all' && r.attendance !== activeFilter) return false;
      if (!q) return true;
      const haystack = [
        r.fullName,
        r.email,
        r.phone,
        r.dietaryNotes,
        r.message,
        ...(r.companions || [])
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');
    tbody.innerHTML = filtered.map((r) => {
      const isAttending = r.attendance === 'attending';
      const companionsHtml = r.companions && r.companions.length
        ? `<div style="margin-top:0.25rem; font-size:0.82rem; color:var(--ink-muted);">+ ${escapeHtml(r.companions.join(', '))}</div>`
        : '';

      const contactParts = [];
      if (r.email) contactParts.push(`<div>${escapeHtml(r.email)}</div>`);
      if (r.phone) contactParts.push(`<div style="color:var(--ink-muted); font-size:0.84rem;">${escapeHtml(r.phone)}</div>`);
      const contactHtml = contactParts.length ? contactParts.join('') : '<span style="color:var(--ink-muted);">—</span>';

      const notesParts = [];
      if (r.dietaryNotes) notesParts.push(`<div><strong>Dietary:</strong> ${escapeHtml(r.dietaryNotes)}</div>`);
      if (r.message) notesParts.push(`<div style="color:var(--ink-muted); margin-top:0.2rem;">“${escapeHtml(r.message)}”</div>`);
      const notesHtml = notesParts.length ? notesParts.join('') : '<span style="color:var(--ink-muted);">—</span>';

      return `
        <tr data-id="${escapeHtml(r.id)}">
          <td>
            <div style="font-weight:700; color:var(--emerald-950);">${escapeHtml(r.fullName)}</div>
            ${companionsHtml}
          </td>
          <td>
            <span class="status-pill ${isAttending ? 'status-attending' : 'status-declining'}">
              ${isAttending ? '&#10003; Willing to Join' : '&times; Not Attending'}
            </span>
          </td>
          <td>
            <strong>${isAttending ? escapeHtml(r.partySize) : '0'}</strong>
          </td>
          <td>${contactHtml}</td>
          <td style="max-width:260px;">${notesHtml}</td>
          <td style="white-space:nowrap; color:var(--ink-muted); font-size:0.84rem;">${formatDate(r.submittedAt)}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn-outline-emerald btn-xs js-toggle-status">
                ${isAttending ? 'Mark Declined' : 'Mark Attending'}
              </button>
              <button type="button" class="btn btn-danger-outline btn-xs js-delete">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  async function loadRsvps() {
    if (getToken() === STATIC_TOKEN) {
      isStaticMode = true;
      allRsvps = readLocalRsvps();
      updateStats(computeLocalStats(allRsvps));
      renderTable();
      return;
    }

    try {
      const data = await apiFetch('./api/host/rsvps');
      isStaticMode = false;
      allRsvps = data.rsvps || [];
      updateStats(data.stats || {});
      renderTable();
    } catch (err) {
      if (err.isStatic || err instanceof TypeError) {
        isStaticMode = true;
        allRsvps = readLocalRsvps();
        updateStats(computeLocalStats(allRsvps));
        renderTable();
      } else {
        throw err;
      }
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    const passcode = document.getElementById('passcode').value.trim();

    try {
      let token = '';
      try {
        const res = await fetch('./api/host/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode })
        });
        if (res.status === 404 || res.status === 405) {
          isStaticMode = true;
          if (passcode !== DEFAULT_PASSCODE) {
            throw new Error('Incorrect host passcode.');
          }
          token = STATIC_TOKEN;
        } else {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Incorrect passcode.');
          isStaticMode = false;
          token = data.token;
        }
      } catch (networkErr) {
        if (networkErr instanceof TypeError) {
          isStaticMode = true;
          if (passcode !== DEFAULT_PASSCODE) {
            throw new Error('Incorrect host passcode.');
          }
          token = STATIC_TOKEN;
        } else {
          throw networkErr;
        }
      }

      setToken(token);
      document.getElementById('passcode').value = '';
      showDashboard();
      await loadRsvps();
      if (isStaticMode) {
        showPortalAlert('Static Preview Mode (GitHub Pages): viewing RSVPs saved in this browser. Run server.js for shared multi-device RSVPs.');
      }
    } catch (err) {
      loginError.textContent = err.message;
      loginError.classList.remove('hidden');
    }
  });

  logoutBtn.addEventListener('click', () => {
    setToken('');
    showLogin();
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFilter = btn.dataset.filter || 'all';
      renderTable();
    });
  });

  document.getElementById('search-input').addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderTable();
  });

  document.getElementById('refresh-btn').addEventListener('click', async () => {
    try {
      await loadRsvps();
      showPortalAlert('Guest list refreshed.');
    } catch (err) {
      showPortalAlert(err.message, true);
    }
  });

  function csvEscape(value) {
    const str = String(value ?? '');
    return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  }

  document.getElementById('export-csv-btn').addEventListener('click', () => {
    const token = getToken();
    if (!token) return;
    if (isStaticMode) {
      const headers = ['Full Name', 'Status', 'Party Size', 'Companion Names', 'Email', 'Phone', 'Dietary Notes', 'Message', 'Submitted At'];
      const rows = allRsvps.map((r) => [
        r.fullName,
        r.attendance === 'attending' ? 'Willing to Join (Attending)' : 'Unable to Attend (Declining)',
        r.partySize,
        (r.companions || []).join('; '),
        r.email,
        r.phone,
        r.dietaryNotes,
        r.message,
        r.submittedAt
      ]);
      const csv = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dominique-bryan-rsvps.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return;
    }
    window.location.href = `./api/host/export.csv?token=${encodeURIComponent(token)}`;
  });

  // Add Guest Panel
  const addPanel = document.getElementById('add-guest-panel');
  const addForm = document.getElementById('add-guest-form');
  const addError = document.getElementById('add-error');
  const addStatusSelect = document.getElementById('add-status');
  const addPartyInput = document.getElementById('add-party');

  document.getElementById('toggle-add-btn').addEventListener('click', () => {
    addPanel.classList.toggle('hidden');
  });

  document.getElementById('close-add-btn').addEventListener('click', () => {
    addPanel.classList.add('hidden');
  });

  addStatusSelect.addEventListener('change', () => {
    addPartyInput.disabled = addStatusSelect.value === 'declining';
  });

  addForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    addError.classList.add('hidden');

    const fullName = document.getElementById('add-name').value.trim();
    const attendance = addStatusSelect.value;
    const partySize = attendance === 'attending'
      ? Math.max(1, parseInt(addPartyInput.value, 10) || 1)
      : 0;
    const contactRaw = document.getElementById('add-phone').value.trim();
    const email = contactRaw.includes('@') ? contactRaw : '';
    const phone = contactRaw.includes('@') ? '' : contactRaw;
    const companions = document.getElementById('add-companions').value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const dietaryNotes = document.getElementById('add-dietary').value.trim();
    const message = document.getElementById('add-message').value.trim();

    if (!fullName) {
      addError.textContent = 'Please enter the guest name.';
      addError.classList.remove('hidden');
      return;
    }

    try {
      const payload = { fullName, email, phone, attendance, partySize, companions, dietaryNotes, message };
      let addedName = fullName;

      if (isStaticMode) {
        const now = new Date().toISOString();
        const list = readLocalRsvps();
        list.unshift({
          id: (crypto.randomUUID ? crypto.randomUUID() : `rsvp-${Date.now()}`),
          ...payload,
          submittedAt: now,
          updatedAt: now
        });
        writeLocalRsvps(list);
      } else {
        const res = await fetch('./api/rsvps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not add guest.');
        addedName = data.rsvp.fullName;
      }

      addForm.reset();
      addPartyInput.disabled = false;
      addPanel.classList.add('hidden');
      await loadRsvps();
      showPortalAlert(`Added ${addedName} to the guest list.`);
    } catch (err) {
      addError.textContent = err.message;
      addError.classList.remove('hidden');
    }
  });

  // Table Row Actions
  tbody.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const id = tr.dataset.id;
    const record = allRsvps.find((r) => r.id === id);
    if (!record) return;

    if (e.target.closest('.js-toggle-status')) {
      const nextAttendance = record.attendance === 'attending' ? 'declining' : 'attending';
      const nextPartySize = nextAttendance === 'attending' ? Math.max(1, record.partySize || 1) : 0;
      try {
        if (isStaticMode) {
          const list = readLocalRsvps().map((item) => item.id === id
            ? { ...item, attendance: nextAttendance, partySize: nextPartySize, updatedAt: new Date().toISOString() }
            : item);
          writeLocalRsvps(list);
        } else {
          await apiFetch(`./api/host/rsvps/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ attendance: nextAttendance, partySize: nextPartySize })
          });
        }
        await loadRsvps();
        showPortalAlert(`Updated ${record.fullName}'s attendance status.`);
      } catch (err) {
        showPortalAlert(err.message, true);
      }
    }

    if (e.target.closest('.js-delete')) {
      if (!window.confirm(`Remove ${record.fullName}'s RSVP from the list?`)) return;
      try {
        if (isStaticMode) {
          const list = readLocalRsvps().filter((item) => item.id !== id);
          writeLocalRsvps(list);
        } else {
          await apiFetch(`./api/host/rsvps/${encodeURIComponent(id)}`, { method: 'DELETE' });
        }
        await loadRsvps();
        showPortalAlert(`Removed ${record.fullName}.`);
      } catch (err) {
        showPortalAlert(err.message, true);
      }
    }
  });

  // Init
  if (getToken()) {
    showDashboard();
    loadRsvps().catch(() => {});
  } else {
    showLogin();
  }
})();
