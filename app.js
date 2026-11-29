(() => {
  'use strict';

  const DEMO_STORAGE_KEY = 'al-demo-tasks-v1';
  const THEME_STORAGE_KEY = 'al-color-scheme';
  const SESSION_STORAGE_KEY = 'al-unlocked-token';
  const DEVICE_USER_KEY = 'al-device-user';

  let savedDeviceUser = '';
  try {
    const u = localStorage.getItem(DEVICE_USER_KEY);
    if (u === 'A' || u === 'L') savedDeviceUser = u;
  } catch (_) {}

  const state = {
    isDemo: !window.AL_CONFIG,
    deviceUser: savedDeviceUser,
    token: null,
    sha: null,
    tasks: [],
    removedIds: new Set(),
    filter: 'all',
    tagFilter: null,
    search: '',
    sort: 'smart',
    expandedTaskId: null,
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
  const noDueFilterBtn = $('no-due-filter-btn');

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
  const editCreatedBy = $('edit-created-by');
  const editTags = $('edit-tags');
  const editNotes = $('edit-notes');
  const editNotesLinks = $('edit-notes-links');
  const editMoreOptions = $('edit-more-options');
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

  function formatFullDueDetail(dateStr) {
    if (!dateStr) return null;
    const todayDate = new Date(todayIso() + 'T12:00:00');
    const target = new Date(dateStr + 'T12:00:00');
    const diffDays = Math.round((target - todayDate) / 86400000);
    const formatted = target.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    let suffix = '';
    let cls = '';
    if (diffDays < 0) {
      const abs = Math.abs(diffDays);
      suffix = `${abs} day${abs === 1 ? '' : 's'} overdue`;
      cls = 'badge-overdue';
    } else if (diffDays === 0) {
      suffix = 'today';
      cls = 'badge-today';
    } else if (diffDays === 1) {
      suffix = 'tomorrow';
    } else {
      suffix = `in ${diffDays} days`;
    }
    return { text: `Due ${formatted} (${suffix})`, cls };
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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
    if (greetingText) greetingText.textContent = getGreeting();
    render();
  }

  function getGreeting() {
    const h = new Date().getHours();
    const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    return `${part}, A & L ♡`;
  }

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

  syncStatus.addEventListener('click', refreshFromGitHub);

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
      ...(state.deviceUser ? { createdBy: state.deviceUser } : {}),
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

    await persistTasks(`Added: ${title}`);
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
      if (state.expandedTaskId === taskId) state.expandedTaskId = null;

      // Schedule next occurrence for recurring tasks
      if (task.recurrence && task.recurrence !== 'none') {
        const nextTask = {
          ...task,
          id: uid(),
          dueDate: addRecurrence(task.dueDate || todayIso(), task.recurrence),
          completed: false,
          completedAt: undefined,
          createdAt: now,
          updatedAt: now,
          subtasks: (task.subtasks || []).map((st) => ({ ...st, id: uid(), done: false })),
        };
        state.tasks.unshift(nextTask);
        showToast(`Scheduled next ${task.recurrence} occurrence`);
      }
    } else {
      task.completedAt = undefined;
    }

    render();
    await persistTasks(
      `${task.completed ? 'Completed' : 'Reopened'}: ${task.title}`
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
    await persistTasks(`Cleared ${completed.length} completed tasks`);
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
    if (editCreatedBy) editCreatedBy.value = task.createdBy || '';
    editTags.value = (task.tags || []).join(', ');
    editNotes.value = task.notes || '';
    if (editMoreOptions) {
      editMoreOptions.open = !!(
        (task.priority && task.priority !== 'normal') ||
        (task.recurrence && task.recurrence !== 'none') ||
        (task.tags && task.tags.length) ||
        task.notes
      );
    }

    renderNotesLinks(task.notes || '');
    renderEditSubtasks();
    taskDialog.showModal();
    const body = taskDialog.querySelector('.dialog-body');
    if (body) body.scrollTop = 0;
  }

  function appendNotesLinks(container, notesText) {
    container.replaceChildren();
    const urls = (notesText || '').match(/https?:\/\/[^\s]+/g);
    if (!urls || !urls.length) {
      container.hidden = true;
      return false;
    }
    container.hidden = false;
    for (const url of urls) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'notes-link-pill';
      a.textContent = url.replace(/^https?:\/\//, '').slice(0, 36);
      container.appendChild(a);
    }
    return true;
  }

  function renderNotesLinks(notesText) {
    appendNotesLinks(editNotesLinks, notesText);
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
    if (editCreatedBy) {
      if (editCreatedBy.value) task.createdBy = editCreatedBy.value;
      else delete task.createdBy;
    }
    task.tags = parseTags(editTags.value);
    task.notes = editNotes.value.trim();
    task.subtasks = state.editingSubtasks
      .map((s) => ({ ...s, text: s.text.trim() }))
      .filter((s) => s.text);
    task.updatedAt = new Date().toISOString();

    taskDialog.close();
    render();
    await persistTasks(`Updated: ${task.title}`);
  });

  async function deleteTaskById(taskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (state.expandedTaskId === taskId) state.expandedTaskId = null;
    state.removedIds.add(task.id);
    state.tasks = state.tasks.filter((t) => t.id !== task.id);
    render();
    await persistTasks(`Deleted: ${task.title}`);
  }

  deleteTaskBtn.addEventListener('click', async () => {
    const id = state.editingTaskId;
    taskDialog.close();
    await deleteTaskById(id);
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
    noDueFilterBtn.classList.toggle('active', filter === 'nodue');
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

  noDueFilterBtn.addEventListener('click', () => {
    setActiveFilter(state.filter === 'nodue' ? 'all' : 'nodue');
  });

  document.querySelectorAll('[data-clear-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = $(btn.dataset.clearDate);
      if (target) target.value = '';
    });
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
    $('summary-text').textContent = `${open.length} to do · ${done.length} done`;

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

  async function toggleSubtask(taskId, subtaskId) {
    const task = state.tasks.find((t) => t.id === taskId);
    if (!task || !task.subtasks) return;
    const sub = task.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return;
    sub.done = !sub.done;
    task.updatedAt = new Date().toISOString();
    render();
    await persistTasks(`Updated subtask on: ${task.title}`);
  }

  function buildTaskCard(task) {
    const isExpanded = state.expandedTaskId === task.id;
    const li = document.createElement('li');
    li.className = `task-card ${task.completed ? 'is-done' : ''} ${isExpanded ? 'is-expanded' : ''}`.trim();
    li.dataset.assignee = task.assignee || 'Both';

    const mainRow = document.createElement('div');
    mainRow.className = 'task-main';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'task-checkbox';
    cb.checked = !!task.completed;
    cb.setAttribute('aria-label', `Mark "${task.title}" as ${task.completed ? 'incomplete' : 'complete'}`);
    cb.addEventListener('change', () => toggleTaskComplete(task.id));

    const toggleExpand = () => {
      state.expandedTaskId = isExpanded ? null : task.id;
      render();
    };

    const content = document.createElement('div');
    content.className = 'task-content';
    content.setAttribute('role', 'button');
    content.tabIndex = 0;
    content.setAttribute('aria-expanded', String(isExpanded));
    content.addEventListener('click', toggleExpand);
    content.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleExpand();
      }
    });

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

    const chevron = document.createElement('span');
    chevron.className = 'task-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = '▾';
    meta.appendChild(chevron);

    content.appendChild(meta);
    mainRow.append(cb, content);
    li.appendChild(mainRow);

    if (isExpanded) {
      const details = document.createElement('div');
      details.className = 'task-details';

      const fullDue = !task.completed ? formatFullDueDetail(task.dueDate) : null;
      const hasExtraBadges =
        !!fullDue ||
        (task.priority && task.priority !== 'normal') ||
        (task.recurrence && task.recurrence !== 'none') ||
        (task.tags && task.tags.length);

      if (hasExtraBadges) {
        const extraMeta = document.createElement('div');
        extraMeta.className = 'task-details-meta';

        if (fullDue) {
          const dueDetailBadge = document.createElement('span');
          dueDetailBadge.className = `badge ${fullDue.cls}`.trim();
          dueDetailBadge.textContent = fullDue.text;
          extraMeta.appendChild(dueDetailBadge);
        }

        if (task.priority === 'high') {
          const pBadge = document.createElement('span');
          pBadge.className = 'badge badge-high';
          pBadge.textContent = 'High Priority';
          extraMeta.appendChild(pBadge);
        } else if (task.priority === 'low') {
          const pBadge = document.createElement('span');
          pBadge.className = 'badge';
          pBadge.textContent = 'Low Priority';
          extraMeta.appendChild(pBadge);
        }

        if (task.recurrence && task.recurrence !== 'none') {
          const rBadge = document.createElement('span');
          rBadge.className = 'badge';
          rBadge.textContent = `↻ ${task.recurrence[0].toUpperCase()}${task.recurrence.slice(1)}`;
          extraMeta.appendChild(rBadge);
        }

        for (const tag of task.tags || []) {
          const tBadge = document.createElement('span');
          tBadge.className = 'badge badge-tag';
          tBadge.textContent = `#${tag}`;
          extraMeta.appendChild(tBadge);
        }

        details.appendChild(extraMeta);
      }

      if (task.notes) {
        const notesP = document.createElement('p');
        notesP.className = 'task-notes';
        notesP.textContent = task.notes;
        details.appendChild(notesP);

        const linksDiv = document.createElement('div');
        linksDiv.className = 'notes-links';
        if (appendNotesLinks(linksDiv, task.notes)) {
          details.appendChild(linksDiv);
        }
      }

      if (task.subtasks && task.subtasks.length) {
        const doneSub = task.subtasks.filter((s) => s.done).length;
        const pct = Math.round((doneSub / task.subtasks.length) * 100);

        const subProgress = document.createElement('div');
        subProgress.className = 'subtask-progress';

        const subLabel = document.createElement('span');
        subLabel.textContent = `${doneSub} of ${task.subtasks.length} step${task.subtasks.length === 1 ? '' : 's'} done`;

        const subTrack = document.createElement('div');
        subTrack.className = 'subtask-progress-track';
        subTrack.setAttribute('aria-hidden', 'true');
        const subFill = document.createElement('div');
        subFill.className = 'subtask-progress-fill';
        subFill.style.width = `${pct}%`;
        subTrack.appendChild(subFill);

        subProgress.append(subLabel, subTrack);
        details.appendChild(subProgress);

        const subList = document.createElement('ul');
        subList.className = 'task-subtasks';
        for (const st of task.subtasks) {
          const subLi = document.createElement('li');
          const label = document.createElement('label');
          label.className = `task-subtask-item ${st.done ? 'is-sub-done' : ''}`.trim();

          const subCb = document.createElement('input');
          subCb.type = 'checkbox';
          subCb.checked = !!st.done;
          subCb.addEventListener('change', () => toggleSubtask(task.id, st.id));

          const subText = document.createElement('span');
          subText.textContent = st.text;

          label.append(subCb, subText);
          subLi.appendChild(label);
          subList.appendChild(subLi);
        }
        details.appendChild(subList);
      }

      if (!task.notes && !(task.tags && task.tags.length) && !(task.subtasks && task.subtasks.length)) {
        const emptyHint = document.createElement('p');
        emptyHint.className = 'task-empty-details';
        emptyHint.textContent = 'No notes or subtasks yet.';
        details.appendChild(emptyHint);
      }

      const dateParts = [];
      const createdLbl = formatShortDate(task.createdAt);
      if (createdLbl) dateParts.push(`Added ${createdLbl}`);
      const updatedLbl = formatShortDate(task.updatedAt);
      if (updatedLbl && task.updatedAt !== task.createdAt && updatedLbl !== createdLbl) {
        dateParts.push(`Updated ${updatedLbl}`);
      }
      if (task.completed && task.completedAt) {
        const doneLbl = formatShortDate(task.completedAt);
        if (doneLbl) dateParts.push(`Completed ${doneLbl}`);
      }

      const stamps = document.createElement('div');
      stamps.className = 'task-timestamps';
      if (dateParts.length) {
        const dateSpan = document.createElement('span');
        dateSpan.textContent = dateParts.join(' · ');
        stamps.appendChild(dateSpan);
      }
      const bySpan = document.createElement('span');
      bySpan.className = 'task-created-by';
      bySpan.textContent = `Created by ${task.createdBy || '—'}`;
      stamps.appendChild(bySpan);
      details.appendChild(stamps);

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const completeBtn = document.createElement('button');
      completeBtn.type = 'button';
      completeBtn.className = task.completed ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm';
      completeBtn.textContent = task.completed ? '↺ Reopen' : '✓ Mark Complete';
      completeBtn.addEventListener('click', () => toggleTaskComplete(task.id));

      const rightActions = document.createElement('div');
      rightActions.className = 'task-actions-right';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openTaskDialog(task.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger-ghost btn-sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        if (confirm(`Delete "${task.title}"?`)) {
          deleteTaskById(task.id);
        }
      });

      rightActions.append(editBtn, delBtn);
      actions.append(completeBtn, rightActions);
      details.appendChild(actions);
      li.appendChild(details);
    }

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
      } else if (state.filter === 'nodue') {
        if (t.dueDate) return false;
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
      if (saved === 'system') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch (_) {}
    return 'light';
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
    let current = 'light';
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') current = saved;
    } catch (_) {}
    const radio = settingsDialog.querySelector(`input[name="theme"][value="${current}"]`);
    if (radio) radio.checked = true;
    updateCornerThemeButton();
  }

  function applyThemeChoice(val) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (val === 'dark') {
      meta.content = 'dark';
      try { localStorage.setItem(THEME_STORAGE_KEY, 'dark'); } catch (_) {}
    } else if (val === 'system') {
      meta.content = 'light dark';
      try { localStorage.setItem(THEME_STORAGE_KEY, 'system'); } catch (_) {}
    } else {
      meta.content = 'light';
      try { localStorage.setItem(THEME_STORAGE_KEY, 'light'); } catch (_) {}
    }
    updateCornerThemeButton();
  }

  function toggleQuickTheme() {
    const target = getRenderedScheme() === 'dark' ? 'light' : 'dark';
    applyThemeChoice(target);
    syncThemeRadios();
  }

  cornerThemeBtn.addEventListener('click', toggleQuickTheme);
  if (headerThemeBtn) headerThemeBtn.addEventListener('click', toggleQuickTheme);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateCornerThemeButton);

  function syncDeviceUserRadios() {
    const radio = settingsDialog.querySelector(`input[name="device-user"][value="${state.deviceUser}"]`);
    if (radio) radio.checked = true;
  }

  settingsDialog.addEventListener('change', (e) => {
    if (e.target.name === 'theme') {
      applyThemeChoice(e.target.value);
    } else if (e.target.name === 'device-user') {
      const val = e.target.value;
      state.deviceUser = val === 'A' || val === 'L' ? val : '';
      try {
        if (state.deviceUser) localStorage.setItem(DEVICE_USER_KEY, state.deviceUser);
        else localStorage.removeItem(DEVICE_USER_KEY);
      } catch (_) {}
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyThemeChoice(e.newValue || 'light');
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
  syncDeviceUserRadios();
  initLockScreen();
  restoreSession();
})();
