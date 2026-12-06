(() => {
  const WEDDING_START = new Date('2027-09-18T17:00:00+08:00');

  // Countdown timer
  function updateCountdown() {
    const now = new Date();
    const diff = Math.max(0, WEDDING_START.getTime() - now.getTime());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);

    document.getElementById('cd-days').textContent = String(days);
    document.getElementById('cd-hours').textContent = String(hours).padStart(2, '0');
    document.getElementById('cd-mins').textContent = String(mins).padStart(2, '0');
    document.getElementById('cd-secs').textContent = String(secs).padStart(2, '0');
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);

  // Calendar .ics download helper
  function downloadIcs() {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Dominique & Bryan//Wedding RSVP//EN',
      'BEGIN:VEVENT',
      'UID:dominique-bryan-20270918@wedding-rsvp',
      'DTSTAMP:20261206T000000Z',
      'DTSTART;TZID=Asia/Manila:20270918T170000',
      'DTEND;TZID=Asia/Manila:20270918T200000',
      'SUMMARY:Wedding of Dominique & Bryan',
      'LOCATION:Lola Café at S Maison, Mall of Asia Complex, Pasay',
      'DESCRIPTION:Theme: Emerald Green & Champagne Beige. No seat limit.',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dominique-bryan-wedding.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  document.getElementById('hero-calendar-btn')?.addEventListener('click', downloadIcs);
  document.getElementById('confirm-calendar-btn')?.addEventListener('click', downloadIcs);

  // Form interactivity
  const form = document.getElementById('rsvp-form');
  const formContainer = document.getElementById('rsvp-form-container');
  const confirmationView = document.getElementById('rsvp-confirmation');
  const attendingFields = document.getElementById('attending-fields');
  const partySizeInput = document.getElementById('partySize');
  const companionsWrapper = document.getElementById('companions-wrapper');
  const companionsList = document.getElementById('companions-list');
  const errorBox = document.getElementById('form-error');
  const submitBtn = document.getElementById('submit-btn');

  function getAttendance() {
    const checked = form.querySelector('input[name="attendance"]:checked');
    return checked ? checked.value : 'attending';
  }

  function renderCompanions() {
    const count = Math.max(1, parseInt(partySizeInput.value, 10) || 1);
    const extraCount = count - 1;
    const existingValues = Array.from(companionsList.querySelectorAll('input')).map((el) => el.value);

    if (extraCount <= 0) {
      companionsWrapper.classList.add('hidden');
      companionsList.innerHTML = '';
      return;
    }

    companionsWrapper.classList.remove('hidden');
    const renderCount = Math.min(extraCount, 12);
    companionsList.innerHTML = '';

    for (let i = 0; i < renderCount; i++) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'input companion-input';
      input.placeholder = `Guest ${i + 2} Name`;
      input.value = existingValues[i] || '';
      companionsList.appendChild(input);
    }

    if (extraCount > 12) {
      const note = document.createElement('input');
      note.type = 'text';
      note.className = 'input companion-input';
      note.style.gridColumn = '1 / -1';
      note.placeholder = `+ ${extraCount - 12} more guest names (comma-separated, optional)`;
      note.value = existingValues[12] || '';
      companionsList.appendChild(note);
    }
  }

  function toggleAttendanceFields() {
    const isAttending = getAttendance() === 'attending';
    attendingFields.classList.toggle('hidden', !isAttending);
  }

  form.querySelectorAll('input[name="attendance"]').forEach((radio) => {
    radio.addEventListener('change', toggleAttendanceFields);
  });

  document.getElementById('qty-minus').addEventListener('click', () => {
    const current = Math.max(1, parseInt(partySizeInput.value, 10) || 1);
    partySizeInput.value = String(Math.max(1, current - 1));
    renderCompanions();
  });

  document.getElementById('qty-plus').addEventListener('click', () => {
    const current = Math.max(1, parseInt(partySizeInput.value, 10) || 1);
    partySizeInput.value = String(current + 1);
    renderCompanions();
  });

  partySizeInput.addEventListener('input', renderCompanions);

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError() {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearError();

    const attendance = getAttendance();
    const fullName = document.getElementById('fullName').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const message = document.getElementById('message').value.trim();
    const dietaryNotes = document.getElementById('dietaryNotes').value.trim();
    const partySize = attendance === 'attending'
      ? Math.max(1, parseInt(partySizeInput.value, 10) || 0)
      : 0;

    if (!fullName) {
      showError('Please enter your full name.');
      return;
    }
    if (attendance === 'attending' && partySize < 1) {
      showError('Please enter a valid number of guests (at least 1).');
      return;
    }

    const companions = attendance === 'attending'
      ? Array.from(companionsList.querySelectorAll('.companion-input'))
          .map((el) => el.value.trim())
          .filter(Boolean)
      : [];

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending RSVP...';

    const STORAGE_KEY = 'db_wedding_rsvps_v1';

    function saveLocalRsvp(payload) {
      const now = new Date().toISOString();
      const record = {
        id: (crypto.randomUUID ? crypto.randomUUID() : `rsvp-${Date.now()}`),
        ...payload,
        submittedAt: now,
        updatedAt: now
      };
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      existing.unshift(record);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
      return record;
    }

    try {
      const payload = {
        fullName,
        email,
        phone,
        attendance,
        partySize,
        companions,
        dietaryNotes,
        message
      };

      let r;
      try {
        const res = await fetch('./api/rsvps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.status === 404 || res.status === 405) {
          r = saveLocalRsvp(payload);
        } else {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Unable to save your RSVP.');
          }
          r = data.rsvp;
        }
      } catch (networkErr) {
        if (networkErr instanceof TypeError) {
          r = saveLocalRsvp(payload);
        } else {
          throw networkErr;
        }
      }
      const isAttending = r.attendance === 'attending';

      document.getElementById('confirm-heading').textContent = isAttending
        ? `We can't wait to celebrate with you, ${r.fullName}!`
        : `Thank you for letting us know, ${r.fullName}`;

      document.getElementById('confirm-sub').textContent = isAttending
        ? 'Your seat(s) are confirmed for September 18, 2027 (5:00 PM – 8:00 PM) at Lola Café at S Maison.'
        : 'We will miss you on September 18, 2027, and we appreciate your warm thoughts.';

      const summaryParts = [
        `<div><strong>Guest:</strong> ${escapeHtml(r.fullName)}</div>`,
        `<div><strong>Response:</strong> ${isAttending ? 'Joyfully Attending' : 'Regretfully Declining'}</div>`
      ];

      if (isAttending) {
        summaryParts.push(`<div><strong>Party Size:</strong> ${r.partySize} ${r.partySize === 1 ? 'guest' : 'guests'} (No seat limit)</div>`);
        if (r.companions && r.companions.length) {
          summaryParts.push(`<div><strong>Additional Guests:</strong> ${escapeHtml(r.companions.join(', '))}</div>`);
        }
        if (r.dietaryNotes) {
          summaryParts.push(`<div><strong>Dietary Notes:</strong> ${escapeHtml(r.dietaryNotes)}</div>`);
        }
      }
      if (r.message) {
        summaryParts.push(`<div><strong>Note to Couple:</strong> ${escapeHtml(r.message)}</div>`);
      }

      document.getElementById('confirm-summary').innerHTML = summaryParts.join('');
      formContainer.classList.add('hidden');
      confirmationView.classList.remove('hidden');
      confirmationView.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      showError(err.message || 'Something went wrong while sending your RSVP.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Wedding RSVP';
    }
  });

  document.getElementById('submit-another-btn').addEventListener('click', () => {
    form.reset();
    partySizeInput.value = '1';
    renderCompanions();
    toggleAttendanceFields();
    clearError();
    confirmationView.classList.add('hidden');
    formContainer.classList.remove('hidden');
  });

  toggleAttendanceFields();
  renderCompanions();
})();
