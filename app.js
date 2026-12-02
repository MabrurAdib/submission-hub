const STORAGE_KEY = 'submission_hub_data';

const DEFAULT_STUDENTS = [];

let state = loadState();
let activeAssignmentId = null;
let sortById = false;
let isFullScreen = false;
let selectedMatchStudent = null;
let ignorePopCount = 0;

function loadState() {
  try {
    // 1. Check permanent key first
    const primaryRaw = localStorage.getItem(STORAGE_KEY);
    if (primaryRaw) {
      const parsed = JSON.parse(primaryRaw);
      if (parsed && (Array.isArray(parsed.students) || Array.isArray(parsed.assignments))) {
        return {
          students: Array.isArray(parsed.students) ? parsed.students : [],
          assignments: Array.isArray(parsed.assignments) ? parsed.assignments : []
        };
      }
    }

    // 2. Auto-migrate from any older/legacy localStorage keys so updates never wipe user data
    const knownLegacyKeys = ['submission_hub_state_v2', 'submission_hub_state_v1', 'submissionHubData', 'submission_hub'];
    const allKeys = [...new Set([...knownLegacyKeys, ...Object.keys(localStorage)])];

    for (const key of allKeys) {
      if (key === STORAGE_KEY) continue;
      const val = localStorage.getItem(key);
      if (!val || !val.trim().startsWith('{')) continue;
      try {
        const candidate = JSON.parse(val);
        if (
          candidate &&
          typeof candidate === 'object' &&
          (Array.isArray(candidate.assignments) || Array.isArray(candidate.students))
        ) {
          const migrated = {
            students: Array.isArray(candidate.students) ? candidate.students : [],
            assignments: Array.isArray(candidate.assignments) ? candidate.assignments : []
          };
          localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          return migrated;
        }
      } catch (innerErr) {}
    }
  } catch (e) {}

  return {
    students: structuredClone(DEFAULT_STUDENTS),
    assignments: []
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    showToast('Storage full! Export a JSON backup.');
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function classifyBatch(studentId, explicitBatch = '') {
  const cleanBatch = (explicitBatch || '').trim();
  if (cleanBatch) return cleanBatch;
  const cleanId = (studentId || '').trim().toUpperCase();
  return cleanId.startsWith('N243') ? 'ELL-48' : 'Others';
}

function formatDateNow() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatTimeNow() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ===== INIT ===== */
document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    history.replaceState({ view: 'home' }, '');
  } catch (e) {}

  bindTabs();
  bindAssignmentEvents();
  bindStudentDatabaseEvents();
  bindBackupEvents();
  bindHistoryBackHandler();
  renderAll();
});

function renderAll() {
  document.getElementById('assignmentsBadge').textContent = state.assignments.length;
  document.getElementById('studentsBadge').textContent = state.students.length;
  renderAssignmentsList();
  renderStudentTable();
}

/* ===== TABS ===== */
function bindTabs() {
  document.querySelectorAll('.main-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.querySelectorAll('.main-tab').forEach((t) => t.classList.toggle('active', t === tab));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${target}`));
    });
  });
}

/* ===== BACK GESTURE / HARDWARE BACK BUTTON SUPPORT ===== */
function pushModalHistory(modalName) {
  try {
    if (!history.state || history.state.modal !== modalName) {
      history.pushState({ view: 'modal', modal: modalName }, '');
    }
  } catch (e) {}
}

function popModalHistoryIfActive(modalName) {
  try {
    if (history.state && history.state.modal === modalName) {
      ignorePopCount += 1;
      history.back();
    }
  } catch (e) {}
}

function bindHistoryBackHandler() {
  window.addEventListener('popstate', () => {
    if (ignorePopCount > 0) {
      ignorePopCount -= 1;
      return;
    }

    // 1. If Full-Screen Long Screenshot Mode is active, exit full-screen first
    if (isFullScreen) {
      setFullScreenMode(false);
      pushModalHistory('entryModal');
      return;
    }

    // 2. If autocomplete dropdown is open, dismiss it first
    const dropdown = document.getElementById('matchDropdown');
    if (dropdown && !dropdown.classList.contains('hidden')) {
      dropdown.classList.add('hidden');
      pushModalHistory('entryModal');
      return;
    }

    // 3. If Assignment Data Entry modal is open, close it and return to Home
    const entryModal = document.getElementById('entryModal');
    if (entryModal && !entryModal.classList.contains('hidden')) {
      closeEntryModal(true);
      return;
    }

    // 4. Close Student or Backup modals cleanly
    const studentModal = document.getElementById('studentModal');
    if (studentModal && !studentModal.classList.contains('hidden')) {
      studentModal.classList.add('hidden');
      return;
    }

    const backupModal = document.getElementById('backupModal');
    if (backupModal && !backupModal.classList.contains('hidden')) {
      backupModal.classList.add('hidden');
      return;
    }
  });
}

/* ===== FULL-SCREEN LONG SCREENSHOT TOGGLE ===== */
function setFullScreenMode(enabled) {
  isFullScreen = enabled;
  const modal = document.getElementById('entryModal');
  const btn = document.getElementById('toggleFullScreenBtn');

  modal.classList.toggle('fullscreen-mode', enabled);
  document.body.classList.toggle('fullscreen-ss-active', enabled);
  btn.classList.toggle('active', enabled);
  btn.innerHTML = enabled ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>' : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>';
  btn.title = enabled ? 'Exit Full-Screen View' : 'Full-Screen View (Long Screenshot Mode)';

  if (enabled) {
    document.getElementById('matchDropdown').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });
    showToast('Full-screen mode: ready for scrolling screenshot');
  }
}

/* ===== ASSIGNMENTS LIST & DATA ENTRY MODAL ===== */
function bindAssignmentEvents() {
  document.getElementById('assignmentSearch').addEventListener('input', renderAssignmentsList);

  document.getElementById('newAssignmentFab').addEventListener('click', () => {
    const newItem = {
      id: uid(),
      title: 'Untitled Assignment',
      createdAt: formatDateNow(),
      entries: []
    };
    state.assignments.unshift(newItem);
    saveState();
    renderAll();
    openEntryModal(newItem.id, true);
  });

  document.getElementById('entryNoteTitle').addEventListener('input', (e) => {
    const a = getActiveAssignment();
    if (!a) return;
    a.title = e.target.value;
    saveState();
    renderAssignmentsList();
  });

  // Full-screen toggle button
  document.getElementById('toggleFullScreenBtn').addEventListener('click', () => {
    setFullScreenMode(!isFullScreen);
  });

  // Close controls
  document.getElementById('closeEntryModalBtn').addEventListener('click', () => closeEntryModal(false));
  document.getElementById('doneEntryModalBtn').addEventListener('click', () => closeEntryModal(false));
  document.getElementById('entryModalBackdrop').addEventListener('click', () => closeEntryModal(false));

  // Dual ID + Name input & live database matching
  const entryInput = document.getElementById('entryInput');
  entryInput.addEventListener('input', () => {
    selectedMatchStudent = null;
    updateLiveMatchUI(entryInput.value);
  });

  entryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddSubmission();
    } else if (e.key === 'Escape') {
      document.getElementById('matchDropdown').classList.add('hidden');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.autocomplete-wrap')) {
      document.getElementById('matchDropdown').classList.add('hidden');
    }
  });

  document.getElementById('addEntryBtn').addEventListener('click', handleAddSubmission);

  document.getElementById('toggleSortBtn').addEventListener('click', () => {
    sortById = !sortById;
    document.getElementById('toggleSortBtn').textContent = sortById ? 'Sort: Student ID' : 'Sort: Entry Order';
    renderSubmissionTable();
  });

  document.getElementById('exportXlsxBtn').addEventListener('click', exportCurrentAssignmentXlsx);

  document.getElementById('deleteNoteBtn').addEventListener('click', () => {
    const a = getActiveAssignment();
    if (!a) return;
    if (!confirm(`Delete "${a.title || 'Untitled Assignment'}"?`)) return;
    state.assignments = state.assignments.filter((item) => item.id !== a.id);
    saveState();
    closeEntryModal(false);
    renderAll();
    showToast('Assignment deleted.');
  });
}

function getActiveAssignment() {
  return state.assignments.find((a) => a.id === activeAssignmentId) || null;
}

function openEntryModal(assignmentId, focusTitle = false) {
  activeAssignmentId = assignmentId;
  const a = getActiveAssignment();
  if (!a) return;

  sortById = false;
  selectedMatchStudent = null;
  setFullScreenMode(false);
  document.getElementById('toggleSortBtn').textContent = 'Sort: Entry Order';
  document.getElementById('entryNoteTitle').value = a.title;
  document.getElementById('entryInput').value = '';
  document.getElementById('matchDropdown').classList.add('hidden');
  resetMatchPreview();
  renderSubmissionTable();

  document.getElementById('entryModal').classList.remove('hidden');
  pushModalHistory('entryModal');

  setTimeout(() => {
    if (focusTitle) {
      const t = document.getElementById('entryNoteTitle');
      t.focus();
      t.select();
    } else {
      document.getElementById('entryInput').focus();
    }
  }, 50);
}

function closeEntryModal(viaPopstate = false) {
  const modal = document.getElementById('entryModal');
  if (modal.classList.contains('hidden')) return;

  if (isFullScreen) {
    setFullScreenMode(false);
  }

  const a = getActiveAssignment();
  if (a && !a.title.trim()) {
    a.title = 'Untitled Assignment';
    saveState();
  }

  document.getElementById('matchDropdown').classList.add('hidden');
  modal.classList.add('hidden');
  activeAssignmentId = null;
  renderAll();

  if (!viaPopstate) {
    popModalHistoryIfActive('entryModal');
  }
}

function resetMatchPreview() {
  const pill = document.getElementById('matchPreviewPill');
  pill.className = 'match-preview';
  pill.textContent = 'Type a Student ID or Name to match with local database...';
}

function findMatchingStudents(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  return state.students.filter((s) =>
    s.id.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
  );
}

function updateLiveMatchUI(rawQuery) {
  const q = rawQuery.trim();
  const dropdown = document.getElementById('matchDropdown');
  const pill = document.getElementById('matchPreviewPill');

  if (!q) {
    dropdown.classList.add('hidden');
    resetMatchPreview();
    return;
  }

  const matches = findMatchingStudents(q);
  const exactMatch = state.students.find(
    (s) => s.id.toLowerCase() === q.toLowerCase() || s.name.toLowerCase() === q.toLowerCase()
  );

  if (exactMatch) {
    selectedMatchStudent = exactMatch;
    pill.className = 'match-preview matched';
    pill.innerHTML = `✅ Matched: <strong>${escapeHtml(exactMatch.name)}</strong> (${escapeHtml(exactMatch.id)} • ${escapeHtml(classifyBatch(exactMatch.id, exactMatch.batch))})`;
  } else if (matches.length > 0) {
    pill.className = 'match-preview matched';
    pill.innerHTML = `🔍 ${matches.length} match${matches.length > 1 ? 'es' : ''} found — tap a suggestion below or press Add`;
  } else {
    pill.className = 'match-preview';
    const looksLikeId = /^[A-Za-z0-9-]{4,12}$/.test(q) && /\d/.test(q);
    pill.textContent = looksLikeId
      ? `No database match for ID "${q.toUpperCase()}". Tapping Add will log it as Unlisted.`
      : `No database match for "${q}". Tapping Add will log this custom name directly.`;
  }

  if (matches.length > 0) {
    dropdown.innerHTML = matches.slice(0, 8).map((s) => {
      const batch = classifyBatch(s.id, s.batch);
      return `
        <button type="button" class="match-option" data-stu-id="${escapeHtml(s.id)}">
          <div class="match-option-main">
            <span class="match-option-name">${escapeHtml(s.name)}</span>
            <span class="match-option-id">${escapeHtml(s.id)}</span>
          </div>
          <span class="batch-badge ${batch === 'Others' ? 'others' : ''}">${escapeHtml(batch)}</span>
        </button>
      `;
    }).join('');
    dropdown.classList.remove('hidden');

    dropdown.querySelectorAll('.match-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stu = state.students.find((x) => x.id === btn.dataset.stuId);
        if (stu) {
          selectedMatchStudent = stu;
          handleAddSubmission();
        }
      });
    });
  } else {
    dropdown.classList.add('hidden');
  }
}

function handleAddSubmission() {
  const a = getActiveAssignment();
  if (!a) return;

  const inputEl = document.getElementById('entryInput');
  const raw = inputEl.value.trim();
  if (!raw && !selectedMatchStudent) {
    showToast('Enter a Student ID or Name first.');
    return;
  }

  let stu = selectedMatchStudent;
  if (!stu) {
    const matches = findMatchingStudents(raw);
    stu = state.students.find(
      (s) => s.id.toLowerCase() === raw.toLowerCase() || s.name.toLowerCase() === raw.toLowerCase()
    ) || (matches.length === 1 ? matches[0] : null);
  }

  let entryId = '';
  let entryName = '';
  let entryBatch = 'Others';

  if (stu) {
    entryId = stu.id.toUpperCase();
    entryName = stu.name;
    entryBatch = classifyBatch(stu.id, stu.batch);
  } else {
    const looksLikeId = /^[A-Za-z0-9-]{4,12}$/.test(raw) && /\d/.test(raw);
    if (looksLikeId) {
      entryId = raw.toUpperCase();
      entryName = 'Unlisted Student';
      entryBatch = classifyBatch(entryId);
    } else {
      entryId = 'MANUAL';
      entryName = raw;
      entryBatch = 'Others';
    }
  }

  const isDuplicate = a.entries.some((item) =>
    entryId !== 'MANUAL'
      ? item.studentId.toUpperCase() === entryId
      : item.name.trim().toLowerCase() === entryName.trim().toLowerCase()
  );

  if (isDuplicate) {
    showToast(`${entryName} (${entryId}) is already in this list!`);
    document.getElementById('matchDropdown').classList.add('hidden');
    return;
  }

  a.entries.push({
    entryUid: uid(),
    studentId: entryId,
    name: entryName,
    batch: entryBatch,
    date: formatDateNow(),
    time: formatTimeNow()
  });

  saveState();
  selectedMatchStudent = null;
  inputEl.value = '';
  document.getElementById('matchDropdown').classList.add('hidden');
  resetMatchPreview();
  renderSubmissionTable();
  inputEl.focus();
  showToast(`Added ${entryName}`);
}

function renderSubmissionTable() {
  const a = getActiveAssignment();
  if (!a) return;

  document.getElementById('totalSubmittedCount').textContent = a.entries.length;
  const tbody = document.getElementById('submissionTableBody');

  if (!a.entries.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="muted" style="text-align:center; padding: 20px;">
          No submissions logged yet. Type a Student ID or Name above to add.
        </td>
      </tr>
    `;
    return;
  }

  const list = sortById
    ? [...a.entries].sort((x, y) => x.studentId.localeCompare(y.studentId))
    : a.entries;

  tbody.innerHTML = list.map((item, idx) => {
    const batchClass = item.batch === 'Others' ? 'batch-badge others' : 'batch-badge';
    return `
      <tr>
        <td>${idx + 1}</td>
        <td>
          <div class="id-stack">
            <span class="id-text">${escapeHtml(item.studentId)}</span>
            <span class="${batchClass}">${escapeHtml(item.batch)}</span>
          </div>
        </td>
        <td class="name-cell">${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.date)}</td>
        <td>${escapeHtml(item.time)}</td>
        <td class="action-col">
          <button class="row-del-btn" title="Remove entry" onclick="removeSubmissionEntry('${escapeHtml(item.entryUid)}')">✕</button>
        </td>
      </tr>
    `;
  }).join('');
}

window.removeSubmissionEntry = function(entryUid) {
  const a = getActiveAssignment();
  if (!a) return;
  a.entries = a.entries.filter((e) => e.entryUid !== entryUid);
  saveState();
  renderSubmissionTable();
};

function renderAssignmentsList() {
  const q = document.getElementById('assignmentSearch').value.trim().toLowerCase();
  const container = document.getElementById('assignmentsList');
  const empty = document.getElementById('assignmentsEmpty');

  const filtered = state.assignments.filter((a) => {
    if (!q) return true;
    if ((a.title || '').toLowerCase().includes(q)) return true;
    return a.entries.some((e) =>
      e.studentId.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)
    );
  });

  if (!filtered.length) {
    container.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  container.innerHTML = filtered.map((a) => `
    <div class="assignment-card" onclick="openEntryModal('${escapeHtml(a.id)}')">
      <div class="assignment-card-top">
        <h3>${escapeHtml(a.title || 'Untitled Assignment')}</h3>
        <span class="count-pill">${a.entries.length} Submitted</span>
      </div>
      <div class="assignment-card-meta">
        <span>Created: ${escapeHtml(a.createdAt || '')}</span>
        <span>Tap to open →</span>
      </div>
    </div>
  `).join('');
}

function exportCurrentAssignmentXlsx() {
  const a = getActiveAssignment();
  if (!a || !a.entries.length) {
    showToast('No entries to export.');
    return;
  }
  if (!window.XLSX) {
    showToast('Excel exporter still loading. Connect online once.');
    return;
  }

  const rows = a.entries.map((e, i) => ({
    'SL.': i + 1,
    'Student ID': e.studentId,
    'Batch': e.batch,
    'Name': e.name,
    'Submitted Date': e.date,
    'Time': e.time
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Submissions');
  const safeName = (a.title || 'Assignment').replace(/[^a-z0-9]+/gi, '_');
  XLSX.writeFile(wb, `${safeName}_Submissions.xlsx`);
  showToast('Exported XLSX!');
}

/* ===== STUDENT DATABASE ===== */
function bindStudentDatabaseEvents() {
  document.getElementById('studentSearch').addEventListener('input', renderStudentTable);

  document.getElementById('addStudentBtn').addEventListener('click', () => {
    document.getElementById('studentForm').reset();
    document.getElementById('studentModal').classList.remove('hidden');
    pushModalHistory('studentModal');
  });

  document.getElementById('studentForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('stuIdInput').value.trim().toUpperCase();
    const name = document.getElementById('stuNameInput').value.trim();
    const batch = classifyBatch(id, document.getElementById('stuBatchInput').value);

    if (!id || !name) return;
    const existing = state.students.find((s) => s.id.toUpperCase() === id);
    if (existing) {
      existing.name = name;
      existing.batch = batch;
    } else {
      state.students.push({ id, name, batch });
    }

    saveState();
    renderAll();
    document.getElementById('studentModal').classList.add('hidden');
    popModalHistoryIfActive('studentModal');
    showToast(`Saved ${name} (${id})`);
  });

  document.getElementById('excelRosterInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!window.XLSX) {
      showToast('SheetJS not loaded yet.');
      return;
    }

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data);
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

      let count = 0;
      rows.forEach((r) => {
        const keys = Object.keys(r);
        const idKey = keys.find((k) => /id|roll|matric/i.test(k)) || keys[0];
        const nameKey = keys.find((k) => /name|student/i.test(k)) || keys[1];
        const batchKey = keys.find((k) => /batch|section|group/i.test(k));

        const id = String(r[idKey] || '').trim().toUpperCase();
        const name = String(r[nameKey] || '').trim();
        if (!id || !name || id === 'STUDENT ID') return;

        const batch = classifyBatch(id, batchKey ? String(r[batchKey] || '') : '');
        const existing = state.students.find((s) => s.id.toUpperCase() === id);
        if (existing) {
          existing.name = name;
          existing.batch = batch;
        } else {
          state.students.push({ id, name, batch });
        }
        count++;
      });

      saveState();
      renderAll();
      showToast(`Imported ${count} students!`);
    } catch (err) {
      showToast('Could not read Excel file.');
    }
    e.target.value = '';
  });

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      const mId = el.dataset.closeModal;
      document.getElementById(mId).classList.add('hidden');
      popModalHistoryIfActive(mId);
    });
  });
}

function renderStudentTable() {
  const q = document.getElementById('studentSearch').value.trim().toLowerCase();
  const tbody = document.getElementById('studentTableBody');

  const filtered = state.students.filter((s) =>
    !q ||
    s.id.toLowerCase().includes(q) ||
    s.name.toLowerCase().includes(q) ||
    (s.batch || '').toLowerCase().includes(q)
  );

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="muted" style="text-align:center; padding:16px;">No matching students found.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map((s) => {
    const batch = classifyBatch(s.id, s.batch);
    return `
      <tr>
        <td><strong>${escapeHtml(s.id)}</strong></td>
        <td>${escapeHtml(s.name)}</td>
        <td><span class="batch-badge ${batch === 'Others' ? 'others' : ''}">${escapeHtml(batch)}</span></td>
        <td><button class="row-del-btn" onclick="deleteStudent('${escapeHtml(s.id)}')">✕</button></td>
      </tr>
    `;
  }).join('');
}

window.deleteStudent = function(id) {
  if (!confirm(`Remove ${id} from Student Database?`)) return;
  state.students = state.students.filter((s) => s.id !== id);
  saveState();
  renderAll();
};

/* ===== BACKUP & RESTORE ===== */
function bindBackupEvents() {
  document.getElementById('backupBtn').addEventListener('click', () => {
    document.getElementById('backupModal').classList.remove('hidden');
    pushModalHistory('backupModal');
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Submission_Hub_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup exported!');
  });

  document.getElementById('importJsonInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = JSON.parse(ev.target.result);
        if (Array.isArray(imported.students)) state.students = imported.students;
        if (Array.isArray(imported.assignments)) state.assignments = imported.assignments;
        saveState();
        renderAll();
        document.getElementById('backupModal').classList.add('hidden');
        popModalHistoryIfActive('backupModal');
        showToast('Backup restored!');
      } catch (err) {
        showToast('Invalid JSON backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}
