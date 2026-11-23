/**
 * AGENT TERMINAL INITIATIVE — Live Execution Console Controller
 * Project SELF Autonomous Technology Organization
 */

(function () {
  const EMPLOYEES = [
    { id: 'mgr-ava', name: 'Ava Stone', role: 'Chief of Staff & GM', department: 'Executive', avatar: '👑' },
    { id: 'lead-alex', name: 'Alex Chen', role: 'VP Engineering', department: 'Engineering & Automation', avatar: '💻' },
    { id: 'dev-devon', name: 'Devon Brooks', role: 'Senior Systems Engineer', department: 'Engineering & Automation', avatar: '⚡' },
    { id: 'worker-designer', name: 'Liam Rossi', role: 'UI/UX & 3D Specialist', department: 'Engineering & Automation', avatar: '🎨' },
    { id: 'ops-mira', name: 'Mira Lin', role: 'DevOps & Infra Lead', department: 'IT & Operations', avatar: '🔧' },
    { id: 'lead-elena', name: 'Dr. Elena Rostova', role: 'VP Research & AI', department: 'Research & Threat Intelligence', avatar: '🔬' },
    { id: 'res-zara', name: 'Zara Bloom', role: 'Staff AI Researcher', department: 'Research & Threat Intelligence', avatar: '📚' },
    { id: 'res-leo', name: 'Leo Vance', role: 'Threat Intelligence Lead', department: 'Research & Threat Intelligence', avatar: '🛡️' },
    { id: 'lead-marcus', name: 'Marcus Brody', role: 'VP Security Ops', department: 'Security Operations', avatar: '🔒' },
    { id: 'qa-chloe', name: 'Chloe Bennett', role: 'Lead QA Engineer', department: 'Security Operations', avatar: '🧪' },
    { id: 'arch-mason', name: 'Mason Vance', role: 'Lead Environment Architect', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🏛️' },
    { id: 'recon-kai', name: 'Kai Thorne', role: '3D Reconstruction Engineer', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🏗️' },
    { id: 'spatial-orion', name: 'Orion Cruz', role: 'Spatial Systems & Physics', department: 'Environment Reconstruction & Spatial Engineering', avatar: '📐' },
    { id: 'qa-talia', name: 'Talia Ramos', role: 'Lead Environment QA', department: 'Environment Reconstruction & Spatial Engineering', avatar: '🔍' }
  ];

  let currentEmployeeId = 'dev-devon';
  let currentFilter = 'all';
  let searchQuery = '';
  let autoScrollEnabled = true;
  let activeEventSource = null;
  let overviewInterval = null;
  let timerInterval = null;
  let localEvents = [];
  let currentMetadata = null;
  let runStartTime = null;

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toTimeString().split(' ')[0] + '.' + String(d.getMilliseconds()).padStart(3, '0');
  }

  function formatElapsed(seconds) {
    if (!seconds || seconds < 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return [
      String(h).padStart(2, '0'),
      String(m).padStart(2, '0'),
      String(s).padStart(2, '0')
    ].join(':');
  }

  function renderEmployeeTabs(overviewEmployees) {
    const container = document.getElementById('terminal-employee-tabs');
    if (!container) return;

    const empMap = new Map();
    if (overviewEmployees && Array.isArray(overviewEmployees)) {
      for (const e of overviewEmployees) {
        empMap.set(e.employeeId, e);
      }
    }

    container.innerHTML = EMPLOYEES.map(emp => {
      const live = empMap.get(emp.id);
      const state = live ? live.state : 'idle';
      const isActive = emp.id === currentEmployeeId;

      return `
        <button class="term-emp-tab ${isActive ? 'active' : ''}"
                id="term-tab-${emp.id}"
                onclick="switchTerminalEmployee('${emp.id}')"
                role="tab"
                aria-selected="${isActive ? 'true' : 'false'}"
                title="${escapeHtml(emp.name)} — ${escapeHtml(emp.role)} (${state.toUpperCase()})">
          <span>${emp.avatar}</span>
          <span>${escapeHtml(emp.name.split(' ')[0])}</span>
          <span class="term-status-pill ${state}" id="term-pill-${emp.id}"></span>
        </button>
      `;
    }).join('');
  }

  function updateOverview() {
    fetch('/api/terminal/overview')
      .then(res => res.json())
      .then(data => {
        if (!data || !data.success) return;
        renderEmployeeTabs(data.employees);

        const currentSummary = data.employees?.find(e => e.employeeId === currentEmployeeId);
        if (currentSummary) {
          updateContextDrawer(currentSummary);
        }
      })
      .catch(() => {});
  }

  function updateContextDrawer(summary) {
    const emp = EMPLOYEES.find(e => e.id === (summary.employeeId || currentEmployeeId)) || {
      id: currentEmployeeId,
      name: currentEmployeeId,
      role: 'Specialist',
      department: 'General',
      avatar: '🧑‍💻'
    };

    // Title Bar
    const titleEl = document.getElementById('term-win-title');
    if (titleEl) {
      titleEl.textContent = `Agent Terminal — ${emp.name} (${emp.role})`;
    }

    const state = summary.state || 'idle';
    const statusBadge = document.getElementById('term-win-status-badge');
    if (statusBadge) {
      statusBadge.textContent = `● ${state.toUpperCase()}`;
      if (state === 'running') {
        statusBadge.style.color = '#38bdf8';
        statusBadge.style.background = 'rgba(56, 189, 248, 0.2)';
        statusBadge.style.borderColor = 'rgba(56, 189, 248, 0.5)';
      } else if (state === 'blocked' || state === 'failed') {
        statusBadge.style.color = '#ef4444';
        statusBadge.style.background = 'rgba(239, 68, 68, 0.2)';
        statusBadge.style.borderColor = 'rgba(239, 68, 68, 0.5)';
      } else if (state === 'completed') {
        statusBadge.style.color = '#4ade80';
        statusBadge.style.background = 'rgba(74, 222, 128, 0.2)';
        statusBadge.style.borderColor = 'rgba(74, 222, 128, 0.5)';
      } else {
        statusBadge.style.color = '#94a3b8';
        statusBadge.style.background = 'rgba(100, 116, 139, 0.2)';
        statusBadge.style.borderColor = 'rgba(100, 116, 139, 0.4)';
      }
    }

    // Sidebar Identity
    const avatarEl = document.getElementById('term-ctx-avatar');
    if (avatarEl) avatarEl.textContent = emp.avatar;

    const nameEl = document.getElementById('term-ctx-name');
    if (nameEl) nameEl.textContent = emp.name;

    const roleEl = document.getElementById('term-ctx-role');
    if (roleEl) roleEl.textContent = emp.role;

    const deptEl = document.getElementById('term-ctx-dept');
    if (deptEl) deptEl.textContent = (emp.department || '').toUpperCase();

    const stateEl = document.getElementById('term-ctx-state');
    if (stateEl) {
      stateEl.textContent = state.toUpperCase();
      stateEl.style.color = state === 'running' ? '#38bdf8' : (state === 'completed' ? '#4ade80' : (state === 'blocked' ? '#ef4444' : '#94a3b8'));
    }

    // Timer
    if (summary.startTime && state === 'running') {
      runStartTime = new Date(summary.startTime).getTime();
    } else if (state !== 'running') {
      runStartTime = null;
      const elapEl = document.getElementById('term-ctx-elapsed');
      if (elapEl) elapEl.textContent = '00:00:00';
    }

    // Active Task
    const taskIdEl = document.getElementById('term-ctx-task-id');
    const taskTitleEl = document.getElementById('term-ctx-task-title');
    const viewTaskBtn = document.getElementById('term-ctx-view-task-btn');

    if (summary.activeTaskId) {
      if (taskIdEl) taskIdEl.textContent = summary.activeTaskId;
      if (taskTitleEl) taskTitleEl.textContent = summary.activeTaskTitle || 'Subtask In Progress';
      if (viewTaskBtn) {
        viewTaskBtn.style.display = 'block';
        viewTaskBtn.setAttribute('data-task-id', summary.activeTaskId);
      }
    } else {
      if (taskIdEl) taskIdEl.textContent = 'None';
      if (taskTitleEl) taskTitleEl.textContent = 'Standing by for task assignment';
      if (viewTaskBtn) viewTaskBtn.style.display = 'none';
    }

    // Model & Provider
    const provEl = document.getElementById('term-ctx-provider');
    const modEl = document.getElementById('term-ctx-model');
    if (provEl) provEl.textContent = summary.currentProvider ? summary.currentProvider.toUpperCase() : 'Google Antigravity';
    if (modEl) modEl.textContent = summary.currentModel || 'gemini-2.5-flash';

    // Sandbox Process
    const procEl = document.getElementById('term-ctx-process');
    const cmdEl = document.getElementById('term-ctx-command');
    if (procEl) procEl.textContent = summary.activeProcessId || 'sandbox-runner';
    if (cmdEl) cmdEl.textContent = summary.lastCommand ? `$ ${summary.lastCommand}` : '';

    // Artifacts Count
    const artCountEl = document.getElementById('term-ctx-artifact-count');
    if (artCountEl) artCountEl.textContent = String(summary.artifactCount || 0);
  }

  function renderEventLine(evt) {
    const isVisible = checkEventVisibility(evt);
    if (!isVisible) return '';

    const time = formatTime(evt.timestamp);
    const stream = evt.stream || 'stdout';
    const tagClass = `term-tag-${stream}`;
    const tagLabel = stream.toUpperCase();

    let metaBadge = '';
    if (evt.exit_code !== undefined) {
      const codeColor = evt.exit_code === 0 ? '#4ade80' : '#ef4444';
      metaBadge += ` <span style="color:${codeColor}; font-size:10px;">[exit: ${evt.exit_code}]</span>`;
    }
    if (evt.duration_ms !== undefined) {
      metaBadge += ` <span style="color:#64748b; font-size:10px;">(${evt.duration_ms}ms)</span>`;
    }

    let artifactHtml = '';
    if (evt.artifact_references && evt.artifact_references.length > 0) {
      artifactHtml = `<div style="margin-top:2px; font-size:10px; color:#4ade80;">📁 Artifacts: ${evt.artifact_references.map(a => `<code style="background:rgba(74,222,128,0.15); padding:1px 4px; border-radius:3px;">${escapeHtml(a)}</code>`).join(' ')}</div>`;
    }

    return `
      <div class="term-line" data-stream="${stream}" data-event-type="${evt.event_type || ''}">
        <span class="term-time">${time}</span>
        <span class="term-tag ${tagClass}">${tagLabel}</span>
        <div class="term-content ${stream}">
          <span>${escapeHtml(evt.output || '')}</span>
          ${metaBadge}
          ${artifactHtml}
        </div>
      </div>
    `;
  }

  function checkEventVisibility(evt) {
    // 1. Stream Filter
    if (currentFilter !== 'all') {
      if (currentFilter === 'tool' && evt.stream !== 'tool' && !evt.event_type?.startsWith('tool_')) return false;
      if (currentFilter === 'model' && evt.stream !== 'model' && !evt.event_type?.startsWith('model_')) return false;
      if (currentFilter === 'system' && evt.stream !== 'system' && !evt.event_type?.startsWith('task_') && evt.event_type !== 'qa_cert_issued') return false;
      if (currentFilter === 'stdout' && evt.stream !== 'stdout') return false;
      if (currentFilter === 'stderr' && evt.stream !== 'stderr') return false;
    }

    // 2. Search Query
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match = (evt.output || '').toLowerCase().includes(q) ||
                    (evt.command || '').toLowerCase().includes(q) ||
                    (evt.event_type || '').toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  }

  function renderAllEvents() {
    const screen = document.getElementById('terminal-screen');
    if (!screen) return;

    if (localEvents.length === 0) {
      const emp = EMPLOYEES.find(e => e.id === currentEmployeeId);
      screen.innerHTML = `
        <div style="padding: 24px; text-align: center; color: #64748b; font-family: sans-serif;">
          <div style="font-size: 28px; margin-bottom: 8px;">${emp ? emp.avatar : '💻'}</div>
          <div style="font-size: 13px; color: #cbd5e1; font-weight: 600;">${emp ? emp.name : currentEmployeeId} is standing by</div>
          <div style="font-size: 11px; margin-top: 4px;">Live process stdout, stderr, model tokens, and tool invocations will stream here in real time.</div>
        </div>
      `;
      return;
    }

    const html = localEvents.map(renderEventLine).filter(Boolean).join('');
    screen.innerHTML = html || `<div style="padding:16px; color:#64748b; font-size:11px;">No events matching filter "${currentFilter}"${searchQuery ? ` and search "${searchQuery}"` : ''}</div>`;

    if (autoScrollEnabled) {
      screen.scrollTop = screen.scrollHeight;
    }

    updateStatusBar();
  }

  function appendSingleEvent(evt) {
    localEvents.push(evt);
    if (localEvents.length > 1000) {
      localEvents.shift();
    }

    const screen = document.getElementById('terminal-screen');
    if (!screen) return;

    // Remove empty placeholder if present
    if (localEvents.length === 1) {
      screen.innerHTML = '';
    }

    if (checkEventVisibility(evt)) {
      const lineHtml = renderEventLine(evt);
      if (lineHtml) {
        screen.insertAdjacentHTML('beforeend', lineHtml);
        if (autoScrollEnabled) {
          screen.scrollTop = screen.scrollHeight;
        }
      }
    }

    updateStatusBar();

    // Check if event produces artifacts
    if (evt.artifact_references && evt.artifact_references.length > 0) {
      updateArtifactsList(evt.artifact_references);
    }
  }

  function updateArtifactsList(newArtifacts) {
    const list = document.getElementById('term-ctx-artifacts-list');
    if (!list) return;

    if (list.innerHTML.includes('No artifacts recorded yet')) {
      list.innerHTML = '';
    }

    for (const art of newArtifacts) {
      const exists = Array.from(list.querySelectorAll('.term-art-item')).some(el => el.textContent.includes(art));
      if (!exists) {
        const item = document.createElement('div');
        item.className = 'term-art-item';
        item.style.cssText = 'background: rgba(74,222,128,0.1); border: 1px solid rgba(74,222,128,0.3); border-radius: 4px; padding: 4px 6px; font-size: 10px; color: #86efac; font-family: monospace; display: flex; align-items: center; justify-content: space-between;';
        item.innerHTML = `
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(art)}">📄 ${escapeHtml(art)}</span>
          <span style="font-size:9px; color:#4ade80;">READY</span>
        `;
        list.appendChild(item);
      }
    }

    const countEl = document.getElementById('term-ctx-artifact-count');
    if (countEl) {
      countEl.textContent = String(list.children.length);
    }
  }

  function updateStatusBar() {
    const counterEl = document.getElementById('term-status-events');
    if (counterEl) {
      counterEl.textContent = `Events: ${localEvents.length} / 1000`;
    }
  }

  function connectStream(employeeId) {
    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
    }

    const sseStatus = document.getElementById('term-status-sse');
    if (sseStatus) {
      sseStatus.innerHTML = `
        <span style="width:7px; height:7px; border-radius:50%; background:#fbbf24; display:inline-block;"></span>
        <span>Connecting stream...</span>
      `;
    }

    // 1. Fetch initial ring buffer
    fetch(`/api/terminal/${employeeId}/events?limit=200`)
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.events)) {
          localEvents = data.events;
          renderAllEvents();
        }
      })
      .catch(() => {});

    // 2. Open live SSE stream
    const sse = new EventSource(`/api/terminal/${employeeId}/stream`);
    activeEventSource = sse;

    sse.addEventListener('terminal', (e) => {
      try {
        const evt = JSON.parse(e.data);
        appendSingleEvent(evt);
      } catch (err) {}
    });

    sse.onopen = () => {
      if (sseStatus) {
        sseStatus.innerHTML = `
          <span style="width:7px; height:7px; border-radius:50%; background:#4ade80; display:inline-block;"></span>
          <span>Live Stream Connected</span>
        `;
      }
    };

    sse.onerror = () => {
      if (sseStatus) {
        sseStatus.innerHTML = `
          <span style="width:7px; height:7px; border-radius:50%; background:#ef4444; display:inline-block;"></span>
          <span>Reconnecting stream...</span>
        `;
      }
    };
  }

  // =========================================================================
  // PUBLIC CONTROLLER API (Exposed to Global window)
  // =========================================================================

  window.openAgentTerminal = function (employeeId) {
    currentEmployeeId = employeeId || currentEmployeeId || 'dev-devon';
    const modal = document.getElementById('agent-terminal-modal');
    if (!modal) return;

    modal.style.display = 'flex';
    if (typeof WindowManager !== 'undefined' && WindowManager.push) {
      WindowManager.push(modal);
    }
    if (typeof onModalOpened === 'function') {
      onModalOpened();
    }

    renderEmployeeTabs();
    updateOverview();
    connectStream(currentEmployeeId);

    if (overviewInterval) clearInterval(overviewInterval);
    overviewInterval = setInterval(updateOverview, 3500);

    if (timerInterval) clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      if (runStartTime) {
        const elap = Math.floor((Date.now() - runStartTime) / 1000);
        const elapEl = document.getElementById('term-ctx-elapsed');
        if (elapEl) elapEl.textContent = formatElapsed(elap);
      }
    }, 1000);
  };

  window.closeAgentTerminal = function () {
    const modal = document.getElementById('agent-terminal-modal');
    if (modal) modal.style.display = 'none';

    if (typeof WindowManager !== 'undefined' && WindowManager.pop) {
      WindowManager.pop(modal);
    }
    if (typeof onModalClosed === 'function') {
      onModalClosed();
    }

    if (activeEventSource) {
      activeEventSource.close();
      activeEventSource = null;
    }

    if (overviewInterval) {
      clearInterval(overviewInterval);
      overviewInterval = null;
    }

    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  };

  window.switchTerminalEmployee = function (empId) {
    if (!empId || empId === currentEmployeeId) return;
    currentEmployeeId = empId;

    // Reset artifacts list
    const artList = document.getElementById('term-ctx-artifacts-list');
    if (artList) artList.innerHTML = '<div style="color: #64748b; font-size: 10px;">No artifacts recorded yet</div>';

    // Update active tab styles
    document.querySelectorAll('.term-emp-tab').forEach(tab => {
      const isActive = tab.id === `term-tab-${empId}`;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    localEvents = [];
    renderAllEvents();
    updateOverview();
    connectStream(empId);
  };

  window.setTerminalFilter = function (filter) {
    currentFilter = filter || 'all';
    document.querySelectorAll('.term-filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-filter') === currentFilter);
    });
    renderAllEvents();
  };

  window.filterTerminalOutput = function () {
    const input = document.getElementById('term-search-input');
    searchQuery = input ? input.value.trim() : '';
    renderAllEvents();
  };

  window.toggleTerminalAutoScroll = function () {
    autoScrollEnabled = !autoScrollEnabled;
    const btn = document.getElementById('term-autoscroll-toggle');
    if (btn) {
      btn.textContent = `Auto-scroll: ${autoScrollEnabled ? 'ON' : 'OFF'}`;
      btn.style.color = autoScrollEnabled ? '#38bdf8' : '#94a3b8';
    }
  };

  window.copyTerminalOutput = function () {
    const screen = document.getElementById('terminal-screen');
    if (!screen) return;
    const text = screen.innerText;
    navigator.clipboard.writeText(text).then(() => {
      const btn = event?.currentTarget;
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = 'Copied! ✓';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      }
    }).catch(() => {});
  };

  window.downloadTerminalLog = function () {
    window.location.href = `/api/terminal/${currentEmployeeId}/download`;
  };

  window.clearTerminalDisplay = function () {
    localEvents = [];
    renderAllEvents();
  };

  window.focusTerminalEmployeeIn3D = function () {
    const modal = document.getElementById('agent-terminal-modal');
    if (modal) modal.style.display = 'none';
    if (typeof focusAgent === 'function') {
      focusAgent(currentEmployeeId);
    }
  };

  window.toggleMaximizeAgentTerminal = function () {
    const win = document.getElementById('terminal-window-container');
    const maxBtn = document.getElementById('term-btn-max');
    if (!win) return;
    const isMax = win.classList.toggle('maximized');
    if (maxBtn) {
      maxBtn.textContent = isMax ? '❐' : '□';
      maxBtn.title = isMax ? 'Restore Down' : 'Maximize';
    }
  };

  window.minimizeAgentTerminal = function () {
    window.closeAgentTerminal();
  };

  window.viewTerminalTaskInBoard = function () {
    const btn = document.getElementById('term-ctx-view-task-btn');
    const taskId = btn?.getAttribute('data-task-id');
    window.closeAgentTerminal();
    if (typeof openTaskInspectorModal === 'function') {
      openTaskInspectorModal();
      if (taskId && typeof window.focusTaskInInspector === 'function') {
        window.focusTaskInInspector({ taskId, search: taskId });
      }
    }
  };

  // Keyboard hotkey for toggling Terminal (Shift+T or backtick `)
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') {
      return;
    }
    const isShiftT = (e.shiftKey && (e.key === 't' || e.key === 'T'));
    const isBacktick = e.key === '`' && !e.ctrlKey && !e.metaKey;

    if (isShiftT || isBacktick) {
      e.preventDefault();
      const modal = document.getElementById('agent-terminal-modal');
      if (modal && modal.style.display === 'flex') {
        window.closeAgentTerminal();
      } else {
        window.openAgentTerminal();
      }
    }
  });
})();
