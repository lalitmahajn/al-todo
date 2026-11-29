(() => {
  'use strict';

  const DEMO_STORAGE_KEY = 'al-demo-tasks-v1';
  const WHO_STORAGE_KEY = 'al-active-partner';
  const THEME_STORAGE_KEY = 'al-color-scheme';
  const SESSION_STORAGE_KEY = 'al-unlocked-token';

  const state = {
    isDemo: !window.AL_CONFIG,
    token: null,
    sha: null,
    partner: loadSavedPartner(),
    tasks: [],
    removedIds: new Set(),
    filter: 'all',
    tagFilter: null,
    search: '',
    sort: 'smart',
    editingTaskId: null,
    editingSubtasks: [],
  };

  // ==================== DOM REFS ====================
  const $ = (id) => document.getElementById(id);
  const lockScreen = $('lock-screen');
  const appShell = $('app-shell');
  const demoNotice = $('demo-notice');
  const appDemoBanner = $('app-demo-banner');
  const passphraseGroup = $('passphrase-group');
  const passphraseInput = $('passphrase-input');
  const togglePassphraseBtn = $('toggle-passphrase');
  const unlockForm = $('unlock-form');
  const unlockError = $('unlock-error');
  const unlockBtn = $('unlock-btn');

  const syncStatus = $('sync-status');
  const switchPartnerBtn = $('switch-partner-btn');
  const activeAvatar = $('active-avatar');
  const greetingText = $('greeting-text');
  const headerThemeBtn = $('header-theme-btn');
  const syncBtn = $('sync-btn');
  const settingsBtn = $('settings-btn');
  const lockBtn = $('lock-btn');

  const viewList = $('view-list');
  const viewAdd = $('view-add');
  const fabAddBtn = $('fab-add-btn');
  const emptyAddBtn = $('empty-add-btn');
  const backToListBtn = $('back-to-list-btn');
  const cancelAddBtn = $('cancel-add-btn');
  const saveAnotherBtn = $('save-another-btn');
  const toggleSearchBtn = $('toggle-search-btn');
  const searchDrawer = $('search-drawer');
  const dueFilterBtn = $('due-filter-btn');

  const addTaskForm = $('add-task-form');
  const newTitle = $('new-title');
  const newDue = $('new-due');
  const newPriority = $('new-priority');
  const newRecur = $('new-recur');
  const newTags = $('new-tags');
  const newNotes = $('new-notes');
  const newSubtasks = $('new-subtasks');

  const assigneeFilters = $('assignee-filters');
  const tagFilters = $('tag-filters');
  const searchInput = $('search-input');
  const sortSelect = $('sort-select');
  const activeList = $('active-list');
  const emptyState = $('empty-state');
  const completedSection = $('completed-section');
  const completedCount = $('completed-count');
  const completedList = $('completed-list');
  const clearCompletedBtn = $('clear-completed-btn');

  const taskDialog = $('task-dialog');
  const editTaskForm = $('edit-task-form');
  const closeTaskDialogBtn = $('close-task-dialog');
  const cancelTaskDialogBtn = $('cancel-task-dialog');
  const deleteTaskBtn = $('delete-task-btn');
  const editTitle = $('edit-title');
  const editAssignee = $('edit-assignee');
  const editDue = $('edit-due');
  const editPriority = $('edit-priority');
  const editRecur = $('edit-recur');
  const editTags = $('edit-tags');
  const editNotes = $('edit-notes');
  const editNotesLinks = $('edit-notes-links');
  const editSubtasksList = $('edit-subtasks-list');
  const newSubtaskInline = $('new-subtask-inline');
  const addSubtaskInlineBtn = $('add-subtask-inline-btn');

  const settingsDialog = $('settings-dialog');
  const closeSettingsDialogBtn = $('close-settings-dialog');
  const doneSettingsDialogBtn = $('done-settings-dialog');
  const settingsRepoInfo = $('settings-repo-info');
  const cornerThemeBtn = $('corner-theme-btn');
  const cornerThemeIcon = $('corner-theme-icon');
  const toastEl = $('toast');

  let toastTimer = null;

  // ==================== UTILITIES ====================
  function loadSavedPartner() {
    try {
      const val = localStorage.getItem(WHO_STORAGE_KEY);
      return val === 'L' ? 'L' : 'A';
    } catch (_) {
      return 'A';
    }
  }

  function savePartner(who) {
    state.partner = who;
    try {
      localStorage.setItem(WHO_STORAGE_KEY, who);
    } catch (_) {}
  }

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 't-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addRecurrence(dateStr, recur) {
    const base = dateStr ? new Date(dateStr + 'T12:00:00') : new Date();
    if (recur === 'daily') base.setDate(base.getDate() + 1);
    else if (recur === 'weekly') base.setDate(base.getDate() + 7);
    else if (recur === 'monthly') base.setMonth(base.getMonth() + 1);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const day = String(base.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDueLabel(dateStr) {
    if (!dateStr) return null;
    const today = todayIso();
    if (dateStr < today) return { text: `Overdue · ${dateStr}`, cls: 'badge-overdue' };
    if (dateStr === today) return { text: 'Due Today', cls: 'badge-today' };
    const d = new Date(dateStr + 'T12:00:00');
    const formatted = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return { text: `Due ${formatted}`, cls: '' };
  }

  function parseTags(raw) {
    return raw
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  function updateSyncStatus(text) {
    syncStatus.textContent = text;
  }

  // ==================== DEMO SEED ====================
  function loadDemoTasks() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}

    const today = todayIso();
    const seed = [
      {
        id: uid(),
        title: 'Send out remaining wedding thank-you cards',
        assignee: 'Both',
        dueDate: today,
        priority: 'high',
        recurrence: 'none',
        tags: ['wedding', 'family'],
        notes: 'Check guest spreadsheet for aunt & uncle addresses.',
        subtasks: [
          { id: uid(), text: 'Print extra photos', done: true },
          { id: uid(), text: 'Write personal notes', done: false },
          { id: uid(), text: 'Buy stamps & mail', done: false },
        ],
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'A',
      },
      {
        id: uid(),
        title: 'Set up joint savings & bill-split account',
        assignee: 'L',
        dueDate: addRecurrence(today, 'weekly'),
        priority: 'high',
        recurrence: 'none',
        tags: ['finances'],
        notes: '',
        subtasks: [],
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'L',
      },
      {
        id: uid(),
        title: 'Weekly grocery & meal-prep run',
        assignee: 'A',
        dueDate: today,
        priority: 'normal',
        recurrence: 'weekly',
        tags: ['home', 'groceries'],
        notes: 'Coffee beans, olive oil, sparkling water.',
        subtasks: [],
        completed: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: 'A',
      },
    ];
    saveDemoTasks(seed);
    return seed;
  }

  function saveDemoTasks(tasks) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(tasks));
    } catch (_) {}
  }

  // ==================== PERSISTENCE ====================
  async function persistTasks(commitMessage) {
    if (state.isDemo) {
      saveDemoTasks(state.tasks);
      updateSyncStatus('Saved locally (Preview)');
      return;
    }

    updateSyncStatus('Saving to GitHub…');
    try {
      const result = await GitHubSync.saveTodos(
        window.AL_CONFIG,
        state.token,
        state.tasks,
        state.sha,
        commitMessage,
        state.removedIds
      );
      state.sha = result.sha;
      state.tasks = result.tasks;
      state.removedIds.clear();
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updateSyncStatus(`Synced at ${now}`);
      if (result.merged) {
        showToast('Merged with recent changes from your partner');
        render();
      }
    } catch (err) {
      updateSyncStatus('Sync error');
      showToast(`Save failed: ${err.message}`);
    }
  }

  async function refreshFromGitHub() {
    if (state.isDemo) {
      state.tasks = loadDemoTasks();
      render();
      showToast('Refreshed preview data');
      return;
    }

    updateSyncStatus('Refreshing…');
    try {
      const res = await GitHubSync.fetchTodos(window.AL_CONFIG, state.token);
      state.sha = res.sha;
      state.tasks = res.data.tasks;
      state.removedIds.clear();
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updateSyncStatus(`Synced at ${now}`);
      render();
      showToast('List synced');
    } catch (err) {
      updateSyncStatus('Sync error');
      showToast(`Sync failed: ${err.message}`);
    }
  }

  // ==================== LOCK / UNLOCK ====================
  function initLockScreen() {
    const radio = unlockForm.querySelector(`input[name="who"][value="${state.partner}"]`);
    if (radio) radio.checked = true;

    if (state.isDemo) {
      demoNotice.hidden = false;
      passphraseGroup.hidden = true;
      passphraseInput.required = false;
      unlockBtn.textContent = 'Open Preview List';
    } else {
      demoNotice.hidden = true;
      passphraseGroup.hidden = false;
      passphraseInput.required = true;
      unlockBtn.textContent = 'Unlock Our List';
    }
  }

  togglePassphraseBtn.addEventListener('click', () => {
    const isPwd = passphraseInput.type === 'password';
    passphraseInput.type = isPwd ? 'text' : 'password';
    togglePassphraseBtn.setAttribute('aria-label', isPwd ? 'Hide passphrase' : 'Show passphrase');
  });

  unlockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    unlockError.hidden = true;
    const selectedWho = unlockForm.querySelector('input[name="who"]:checked')?.value || 'A';
    savePartner(selectedWho);

    if (state.isDemo) {
      state.tasks = loadDemoTasks();
      try { localStorage.setItem(SESSION_STORAGE_KEY, 'demo'); } catch (_) {}
      enterApp();
      return;
    }

    const passphrase = passphraseInput.value;
    if (!passphrase) return;

    unlockBtn.disabled = true;
    unlockBtn.textContent = 'Unlocking…';

    try {
      const token = await ALCrypto.decryptToken(window.AL_CONFIG.encryptedToken, passphrase);
      const res = await GitHubSync.fetchTodos(window.AL_CONFIG, token);
      state.token = token;
      state.sha = res.sha;
      state.tasks = res.data.tasks;
      state.removedIds.clear();
      try { localStorage.setItem(SESSION_STORAGE_KEY, token); } catch (_) {}
      passphraseInput.value = '';
      enterApp();
    } catch (err) {
      unlockError.textContent =
        err.name === 'OperationError'
          ? 'Incorrect passphrase. Please try again.'
          : `Could not connect: ${err.message}`;
      unlockError.hidden = false;
    } finally {
      unlockBtn.disabled = false;
      unlockBtn.textContent = 'Unlock Our List';
    }
  });

  function enterApp() {
    lockScreen.hidden = true;
    appShell.hidden = false;
    appDemoBanner.hidden = !state.isDemo;
    if (!state.isDemo && window.AL_CONFIG) {
      settingsRepoInfo.textContent = `Connected to ${window.AL_CONFIG.owner}/${window.AL_CONFIG.repo} (${window.AL_CONFIG.path || 'todos.json'})`;
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updateSyncStatus(`Synced at ${now}`);
    } else {
      updateSyncStatus('Preview Mode (local)');
    }
    updatePartnerUI();
    render();
  }

  function getGreeting() {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    return `${part}, ${state.partner} ♡`;
  }

  function updatePartnerUI() {
    activeAvatar.textContent = state.partner;
    activeAvatar.className = `avatar ${state.partner === 'A' ? 'avatar-a' : 'avatar-l'}`;
    if (greetingText) greetingText.textContent = getGreeting();
  }

  switchPartnerBtn.addEventListener('click', () => {
    const next = state.partner === 'A' ? 'L' : 'A';
    savePartner(next);
    updatePartnerUI();
    showToast(`Switched to ${next}`);
  });

  lockBtn.addEventListener('click', () => {
    state.token = null;
    state.sha = null;
    state.tasks = [];
    try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch (_) {}
    settingsDialog.close();
    appShell.hidden = true;
    lockScreen.hidden = false;
    passphraseInput.value = '';
  });

  syncBtn.addEventListener('click', async () => {
    settingsDialog.close();
    await refreshFromGitHub();
  });

  // ==================== VIEW NAVIGATION & TASK OPERATIONS ====================
  function switchView(view) {
    const isAdd = view === 'add';
    viewList.hidden = isAdd;
    viewAdd.hidden = !isAdd;
    if (isAdd) {
      newTitle.focus();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  fabAddBtn.addEventListener('click', () => switchView('add'));
  emptyAddBtn.addEventListener('click', () => switchView('add'));
  backToListBtn.addEventListener('click', () => switchView('list'));
  cancelAddBtn.addEventListener('click', () => switchView('list'));

  toggleSearchBtn.addEventListener('click', () => {
    const open = !searchDrawer.hidden;
    searchDrawer.hidden = open;
    toggleSearchBtn.setAttribute('aria-expanded', String(!open));
    toggleSearchBtn.classList.toggle('active', !open);
    if (!open) searchInput.focus();
  });

  async function createTaskFromForm(stayOnAddScreen) {
    const title = newTitle.value.trim();
    if (!title) {
      newTitle.reportValidity();
      return;
    }

    const assignee = addTaskForm.querySelector('input[name="new-assignee"]:checked')?.value || 'Both';
    const subtasks = newSubtasks.value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((text) => ({ id: uid(), text, done: false }));

    const now = new Date().toISOString();
    const task = {
      id: uid(),
      title,
      assignee,
      dueDate: newDue.value || '',
      priority: newPriority.value,
      recurrence: newRecur.value,
      tags: parseTags(newTags.value),
      notes: newNotes.value.trim(),
      subtasks,
      completed: false,
      createdAt: now,
      updatedAt: now,
      createdBy: state.partner,
    };

    state.tasks.unshift(task);
    newTitle.value = '';
    newDue.value = '';
    newTags.value = '';
    newNotes.value = '';
    newSubtasks.value = '';
    newPriority.value = 'normal';
    newRecur.value = 'none';
    render();

    if (stayOnAddScreen) {
      showToast('Added! Ready for the next one ♡');
      newTitle.focus();
    } else {
      switchView('list');
      showToast('Added to Our List ♡');
    }

    await persistTasks(`${state.partner} added: ${title}`);
  }

  addTaskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await createTaskFromForm(false);
  });

  saveAnotherBtn.addEventListener('click', async () => {
    await createTaskFromForm(true);
  });

  async function toggleTaskComplete(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const now = new Date().toISOString();
    task.completed = !task.completed;
    task.updatedAt = now;

    if (task.completed) {
      task.completedAt = now;
      task.completedBy = state.partner;

      // Schedule next occurrence for recurring tasks
      if (task.recurrence && task.recurrence !== 'none') {
        const nextTask = {
          ...task,
          id: uid(),
          dueDate: addRecurrence(task.dueDate || todayIso(), task.recurrence),
          completed: false,
          completedAt: undefined,
          completedBy: undefined,
          createdAt: now,
          updatedAt: now,
          subtasks: (task.subtasks || []).map((st) => ({ ...st, id: uid(), done: false })),
        };
        state.tasks.unshift(nextTask);
        showToast(`Scheduled next ${task.recurrence} occurrence`);
      }
    } else {
      task.completedAt = undefined;
      task.completedBy = undefined;
    }

    render();
    await persistTasks(
      `${state.partner} ${task.completed ? 'completed' : 'reopened'}: ${task.title}`
    );
  }

  clearCompletedBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const completed = state.tasks.filter((t) => t.completed);
    if (!completed.length) return;
    for (const t of completed) state.removedIds.add(t.id);
    state.tasks = state.tasks.filter((t) => !t.completed);
    render();
    await persistTasks(`${state.partner} cleared ${completed.length} completed tasks`);
  });

  // ==================== EDIT DIALOG ====================
  function openTaskDialog(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    state.editingTaskId = taskId;
    state.editingSubtasks = (task.subtasks || []).map((st) => ({ ...st }));

    editTitle.value = task.title;
    editAssignee.value = task.assignee || 'Both';
    editDue.value = task.dueDate || '';
    editPriority.value = task.priority || 'normal';
    editRecur.value = task.recurrence || 'none';
    editTags.value = (task.tags || []).join(', ');
    editNotes.value = task.notes || '';

    renderNotesLinks(task.notes || '');
    renderEditSubtasks();
    taskDialog.showModal();
  }

  function renderNotesLinks(notesText) {
    editNotesLinks.replaceChildren();
    const urls = notesText.match(/https?:\/\/[^\s]+/g);
    if (!urls || !urls.length) {
      editNotesLinks.hidden = true;
      return;
    }
    editNotesLinks.hidden = false;
    for (const url of urls) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'notes-link-pill';
      a.textContent = url.replace(/^https?:\/\//, '').slice(0, 36);
      editNotesLinks.appendChild(a);
    }
  }

  editNotes.addEventListener('input', () => renderNotesLinks(editNotes.value));

  function renderEditSubtasks() {
    editSubtasksList.replaceChildren();
    state.editingSubtasks.forEach((st, idx) => {
      const li = document.createElement('li');
      li.className = 'subtask-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!st.done;
      cb.addEventListener('change', () => {
        st.done = cb.checked;
      });

      const input = document.createElement('input');
      input.type = 'text';
      input.value = st.text;
      input.addEventListener('input', () => {
        st.text = input.value;
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn';
      delBtn.setAttribute('aria-label', 'Remove subtask');
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        state.editingSubtasks.splice(idx, 1);
        renderEditSubtasks();
      });

      li.append(cb, input, delBtn);
      editSubtasksList.appendChild(li);
    });
  }

  addSubtaskInlineBtn.addEventListener('click', () => {
    const text = newSubtaskInline.value.trim();
    if (!text) return;
    state.editingSubtasks.push({ id: uid(), text, done: false });
    newSubtaskInline.value = '';
    renderEditSubtasks();
  });

  editTaskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const task = state.tasks.find((t) => t.id === state.editingTaskId);
    if (!task) return;

    task.title = editTitle.value.trim() || task.title;
    task.assignee = editAssignee.value;
    task.dueDate = editDue.value || '';
    task.priority = editPriority.value;
    task.recurrence = editRecur.value;
    task.tags = parseTags(editTags.value);
    task.notes = editNotes.value.trim();
    task.subtasks = state.editingSubtasks
      .map((s) => ({ ...s, text: s.text.trim() }))
      .filter((s) => s.text);
    task.updatedAt = new Date().toISOString();

    taskDialog.close();
    render();
    await persistTasks(`${state.partner} updated: ${task.title}`);
  });

  deleteTaskBtn.addEventListener('click', async () => {
    const task = state.tasks.find((t) => t.id === state.editingTaskId);
    if (!task) return;
    state.removedIds.add(task.id);
    state.tasks = state.tasks.filter((t) => t.id !== task.id);
    taskDialog.close();
    render();
    await persistTasks(`${state.partner} deleted: ${task.title}`);
  });

  closeTaskDialogBtn.addEventListener('click', () => taskDialog.close());
  cancelTaskDialogBtn.addEventListener('click', () => taskDialog.close());

  // ==================== FILTERING & RENDERING ====================
  function setActiveFilter(filter) {
    state.filter = filter;
    assigneeFilters.querySelectorAll('.pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.filter === filter);
    });
    dueFilterBtn.classList.toggle('active', filter === 'due');
    render();
  }

  assigneeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn) return;
    setActiveFilter(btn.dataset.filter);
  });

  dueFilterBtn.addEventListener('click', () => {
    setActiveFilter(state.filter === 'due' ? 'all' : 'due');
  });

  searchInput.addEventListener('input', () => {
    state.search = searchInput.value.trim().toLowerCase();
    render();
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    render();
  });

  function sortTasks(list) {
    const priorityRank = { high: 0, normal: 1, low: 2 };
    const copy = [...list];
    copy.sort((a, b) => {
      if (state.sort === 'due') {
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
      } else if (state.sort === 'priority') {
        const pa = priorityRank[a.priority || 'normal'];
        const pb = priorityRank[b.priority || 'normal'];
        if (pa !== pb) return pa - pb;
      } else if (state.sort === 'smart') {
        const today = todayIso();
        const aOver = a.dueDate && a.dueDate <= today ? 0 : 1;
        const bOver = b.dueDate && b.dueDate <= today ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;
        const pa = priorityRank[a.priority || 'normal'];
        const pb = priorityRank[b.priority || 'normal'];
        if (pa !== pb) return pa - pb;
        const da = a.dueDate || '9999-12-31';
        const db = b.dueDate || '9999-12-31';
        if (da !== db) return da.localeCompare(db);
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
    return copy;
  }

  function renderSummary() {
    const open = state.tasks.filter((t) => !t.completed);
    const done = state.tasks.filter((t) => t.completed);
    $('summary-text').textContent = `${open.length} to do · ${done.length} done ♡`;

    const total = state.tasks.length;
    const pct = total ? Math.round((done.length / total) * 100) : 0;
    $('progress-fill').style.width = `${pct}%`;
  }

  function renderTagFilters() {
    const tagSet = new Set();
    for (const t of state.tasks) {
      if (!t.completed) {
        for (const tag of t.tags || []) tagSet.add(tag);
      }
    }
    tagFilters.replaceChildren();
    if (!tagSet.size) {
      tagFilters.hidden = true;
      state.tagFilter = null;
      return;
    }
    tagFilters.hidden = false;
    for (const tag of Array.from(tagSet).sort()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tag-chip ${state.tagFilter === tag ? 'active' : ''}`;
      btn.textContent = `#${tag}`;
      btn.addEventListener('click', () => {
        state.tagFilter = state.tagFilter === tag ? null : tag;
        render();
      });
      tagFilters.appendChild(btn);
    }
  }

  function buildTaskCard(task) {
    const li = document.createElement('li');
    li.className = `task-card ${task.completed ? 'is-done' : ''}`;
    li.dataset.assignee = task.assignee || 'Both';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'task-checkbox';
    cb.checked = !!task.completed;
    cb.setAttribute('aria-label', `Mark "${task.title}" as ${task.completed ? 'incomplete' : 'complete'}`);
    cb.addEventListener('change', () => toggleTaskComplete(task.id));

    const content = document.createElement('div');
    content.className = 'task-content';
    content.addEventListener('click', () => openTaskDialog(task.id));

    const titleRow = document.createElement('div');
    titleRow.className = 'task-title-row';

    const title = document.createElement('p');
    title.className = 'task-title';
    title.textContent = task.title;
    titleRow.appendChild(title);
    content.appendChild(titleRow);

    const meta = document.createElement('div');
    meta.className = 'task-meta';

    const assigneeBadge = document.createElement('span');
    const aVal = task.assignee || 'Both';
    assigneeBadge.className = `badge ${aVal === 'A' ? 'badge-a' : aVal === 'L' ? 'badge-l' : 'badge-both'}`;
    assigneeBadge.textContent = aVal === 'Both' ? 'A & L' : aVal;
    meta.appendChild(assigneeBadge);

    const dueInfo = formatDueLabel(task.dueDate);
    if (dueInfo && !task.completed) {
      const dueBadge = document.createElement('span');
      dueBadge.className = `badge ${dueInfo.cls}`;
      dueBadge.textContent = dueInfo.text;
      meta.appendChild(dueBadge);
    }

    if (task.subtasks && task.subtasks.length) {
      const doneSub = task.subtasks.filter((s) => s.done).length;
      const sBadge = document.createElement('span');
      sBadge.className = 'badge';
      sBadge.textContent = `☑ ${doneSub}/${task.subtasks.length}`;
      meta.appendChild(sBadge);
    } else if (task.notes || (task.tags && task.tags.length)) {
      const dBadge = document.createElement('span');
      dBadge.className = 'badge';
      dBadge.textContent = '•••';
      meta.appendChild(dBadge);
    }

    if (task.completed && task.completedBy) {
      const cBadge = document.createElement('span');
      cBadge.className = 'badge';
      cBadge.textContent = `Done by ${task.completedBy}`;
      meta.appendChild(cBadge);
    }

    content.appendChild(meta);
    li.append(cb, content);
    return li;
  }

  function render() {
    renderSummary();
    renderTagFilters();

    const today = todayIso();
    const filteredOpen = state.tasks.filter((t) => {
      if (t.completed) return false;
      if (state.filter === 'A' || state.filter === 'L' || state.filter === 'Both') {
        if ((t.assignee || 'Both') !== state.filter) return false;
      } else if (state.filter === 'due') {
        if (!t.dueDate || t.dueDate > today) return false;
      }
      if (state.tagFilter && !(t.tags || []).includes(state.tagFilter)) return false;
      if (state.search) {
        const hay = `${t.title} ${t.notes || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(state.search)) return false;
      }
      return true;
    });

    const sortedOpen = sortTasks(filteredOpen);
    activeList.replaceChildren(...sortedOpen.map(buildTaskCard));
    emptyState.hidden = sortedOpen.length > 0;

    const doneTasks = state.tasks
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
    completedCount.textContent = doneTasks.length;
    completedSection.hidden = doneTasks.length === 0;
    completedList.replaceChildren(...doneTasks.map(buildTaskCard));
  }

  // ==================== SETTINGS & THEME ====================
  function getRenderedScheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch (_) {}
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function updateCornerThemeButton() {
    const rendered = getRenderedScheme();
    const isDark = rendered === 'dark';
    cornerThemeIcon.textContent = isDark ? '☀' : '☾';
    cornerThemeBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
    if (headerThemeBtn) {
      headerThemeBtn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      headerThemeBtn.replaceChildren();
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'ui-icon');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      if (isDark) {
        path.setAttribute('d', 'M12 3v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.05 16.95l-1.41 1.41m12.72 0-1.42-1.41M7.05 7.05 5.64 5.64M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z');
      } else {
        path.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z');
      }
      svg.appendChild(path);
      headerThemeBtn.appendChild(svg);
    }
  }

  function syncThemeRadios() {
    let current = 'system';
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') current = saved;
    } catch (_) {}
    const radio = settingsDialog.querySelector(`input[name="theme"][value="${current}"]`);
    if (radio) radio.checked = true;
    updateCornerThemeButton();
  }

  function applyThemeChoice(val) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (val === 'light' || val === 'dark') {
      meta.content = val;
      try { localStorage.setItem(THEME_STORAGE_KEY, val); } catch (_) {}
    } else {
      meta.content = 'light dark';
      try { localStorage.removeItem(THEME_STORAGE_KEY); } catch (_) {}
    }
    updateCornerThemeButton();
  }

  function toggleQuickTheme() {
    const systemScheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
    applyThemeChoice(target === systemScheme ? 'system' : target);
    syncThemeRadios();
  }

  cornerThemeBtn.addEventListener('click', toggleQuickTheme);
  if (headerThemeBtn) headerThemeBtn.addEventListener('click', toggleQuickTheme);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateCornerThemeButton);

  settingsDialog.addEventListener('change', (e) => {
    if (e.target.name === 'theme') {
      applyThemeChoice(e.target.value);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyThemeChoice(e.newValue || 'system');
      syncThemeRadios();
    }
  });

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    settingsBtn.addEventListener('click', () => settingsDialog.showModal());
  }
  closeSettingsDialogBtn.addEventListener('click', () => settingsDialog.close());
  doneSettingsDialogBtn.addEventListener('click', () => settingsDialog.close());

  // Fallback for browsers without <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  // ==================== INIT ====================
  async function restoreSession() {
    let savedToken = null;
    try {
      savedToken = localStorage.getItem(SESSION_STORAGE_KEY);
    } catch (_) {}
    if (!savedToken) return;

    if (state.isDemo && savedToken === 'demo') {
      state.tasks = loadDemoTasks();
      enterApp();
      return;
    }

    if (!state.isDemo && savedToken && savedToken !== 'demo') {
      try {
        unlockBtn.disabled = true;
        unlockBtn.textContent = 'Restoring…';
        const res = await GitHubSync.fetchTodos(window.AL_CONFIG, savedToken);
        state.token = savedToken;
        state.sha = res.sha;
        state.tasks = res.data.tasks;
        state.removedIds.clear();
        enterApp();
      } catch (_) {
        try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch (_) {}
      } finally {
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Unlock Our List';
      }
    }
  }

  syncThemeRadios();
  initLockScreen();
  restoreSession();
})();
