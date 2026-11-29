/**
 * GitHub Contents API client for reading and writing todos.json
 * in a private GitHub repository.
 */
const GitHubSync = (() => {
  function encodeUtf8Base64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function decodeUtf8Base64(base64) {
    const clean = base64.replace(/\s/g, '');
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function apiUrl(cfg) {
    const path = (cfg.path || 'todos.json').replace(/^\/+/, '');
    return `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`;
  }

  function headers(token) {
    return {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  async function fetchTodos(cfg, token) {
    const branch = cfg.branch || 'main';
    const url = `${apiUrl(cfg)}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`;
    const res = await fetch(url, {
      headers: headers(token),
      cache: 'no-store',
    });

    if (res.status === 404) {
      return {
        sha: null,
        data: { version: 1, updatedAt: new Date().toISOString(), tasks: [] },
      };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `GitHub fetch failed (${res.status})`);
    }

    const json = await res.json();
    const rawText = decodeUtf8Base64(json.content || '');
    const parsed = rawText.trim() ? JSON.parse(rawText) : { version: 1, tasks: [] };

    return {
      sha: json.sha,
      data: {
        version: parsed.version || 1,
        updatedAt: parsed.updatedAt || new Date().toISOString(),
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      },
    };
  }

  function mergeTasks(remoteTasks, localTasks, removedIds = new Set()) {
    const map = new Map();
    for (const task of remoteTasks) {
      if (!removedIds.has(task.id)) {
        map.set(task.id, task);
      }
    }
    for (const task of localTasks) {
      if (removedIds.has(task.id)) continue;
      const existing = map.get(task.id);
      if (!existing || (task.updatedAt || '') >= (existing.updatedAt || '')) {
        map.set(task.id, task);
      }
    }
    return Array.from(map.values());
  }

  async function saveTodos(cfg, token, tasks, sha, commitMessage, removedIds = new Set()) {
    const branch = cfg.branch || 'main';
    const payloadData = {
      version: 1,
      updatedAt: new Date().toISOString(),
      tasks,
    };

    const body = {
      message: commitMessage || 'Update A & L to-do list',
      content: encodeUtf8Base64(JSON.stringify(payloadData, null, 2) + '\n'),
      branch,
    };
    if (sha) {
      body.sha = sha;
    }

    const res = await fetch(apiUrl(cfg), {
      method: 'PUT',
      headers: {
        ...headers(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (res.status === 409) {
      // Conflict: another device updated todos.json. Fetch latest, merge, and retry once.
      const latest = await fetchTodos(cfg, token);
      const merged = mergeTasks(latest.data.tasks, tasks, removedIds);
      const retryData = {
        version: 1,
        updatedAt: new Date().toISOString(),
        tasks: merged,
      };
      const retryBody = {
        message: `${commitMessage || 'Update A & L to-do list'} (merged)`,
        content: encodeUtf8Base64(JSON.stringify(retryData, null, 2) + '\n'),
        branch,
      };
      if (latest.sha) retryBody.sha = latest.sha;

      const retryRes = await fetch(apiUrl(cfg), {
        method: 'PUT',
        headers: {
          ...headers(token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(retryBody),
      });

      if (!retryRes.ok) {
        const errBody = await retryRes.json().catch(() => ({}));
        throw new Error(errBody.message || `GitHub save failed (${retryRes.status})`);
      }

      const retryJson = await retryRes.json();
      return {
        sha: retryJson.content?.sha || null,
        tasks: merged,
        merged: true,
      };
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `GitHub save failed (${res.status})`);
    }

    const savedJson = await res.json();
    return {
      sha: savedJson.content?.sha || null,
      tasks,
      merged: false,
    };
  }

  return { fetchTodos, saveTodos };
})();
