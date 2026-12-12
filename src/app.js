import "./styles.css";

const CATEGORIES = [
  { id: "faith", name: "Faith", icon: "✦", color: "#8d82dd" },
  { id: "family", name: "Family & Friends", icon: "♥", color: "#ef7c86" },
  { id: "health", name: "Health", icon: "◉", color: "#57b894" },
  { id: "growth", name: "Personal Growth", icon: "↗", color: "#e5a84b" },
  { id: "career", name: "Career & Finances", icon: "$", color: "#5c91d9" },
];

const CADENCES = ["Daily", "Weekdays", "Weekly", "Biweekly", "Twice Monthly", "Monthly", "Quarterly", "Semiannual", "Annual", "Custom"];

const TEMPLATE_GOALS = [
  { title: "Daily prayer", category: "faith", type: "checkbox", cadence: "Daily" },
  { title: "Call a friend or family member", category: "family", type: "checkbox", cadence: "Weekly" },
  { title: "Move for 30 minutes", category: "health", type: "progress", cadence: "Weekdays", target: 30, unit: "minutes" },
  { title: "Read 20 pages", category: "growth", type: "progress", cadence: "Daily", target: 20, unit: "pages" },
  { title: "Review finances", category: "career", type: "checkbox", cadence: "Weekly" },
];

const todayKey = () => new Date().toISOString().slice(0, 10);
const uid = () => crypto.randomUUID();
const clone = (value) => JSON.parse(JSON.stringify(value));

function seedState() {
  const today = todayKey();
  return {
    theme: "light",
    goals: TEMPLATE_GOALS.slice(0, 4).map((template, index) => ({
      ...template,
      id: uid(),
      active: true,
      createdAt: today,
      history: index === 0 ? { [today]: { completed: true, value: 1 } } : {},
    })),
    reviews: [],
    plans: [],
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem("life-os-state"));
    return saved?.goals ? saved : seedState();
  } catch {
    return seedState();
  }
}

let state = loadState();
let view = "dashboard";
let selectedCategory = "all";
let selectedCadence = "all";

function saveState() {
  localStorage.setItem("life-os-state", JSON.stringify(state));
  document.documentElement.dataset.theme = state.theme;
}

function categoryFor(id) {
  return CATEGORIES.find((category) => category.id === id);
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[char]);
}

function dateLabel(date = new Date()) {
  return new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric" }).format(date);
}

function isDue(goal, dateKey = todayKey()) {
  const date = new Date(`${dateKey}T12:00:00`);
  const created = new Date(`${goal.createdAt}T12:00:00`);
  if (date < created) return false;
  switch (goal.cadence) {
    case "Weekdays":
      return date.getDay() !== 0 && date.getDay() !== 6;
    case "Weekly":
      return date.getDay() === created.getDay();
    case "Biweekly":
      return date.getDay() === created.getDay() && Math.floor((date - created) / 604800000) % 2 === 0;
    case "Twice Monthly":
      return date.getDate() === 1 || date.getDate() === 15;
    case "Monthly":
      return date.getDate() === created.getDate();
    case "Quarterly":
      return date.getMonth() % 3 === created.getMonth() % 3 && date.getDate() === created.getDate();
    case "Semiannual":
      return date.getMonth() % 6 === created.getMonth() % 6 && date.getDate() === created.getDate();
    case "Annual":
      return date.getMonth() === created.getMonth() && date.getDate() === created.getDate();
    case "Custom":
      if (!goal.customEvery) return true;
      const elapsed = Math.floor((date - created) / 86400000);
      return elapsed >= 0 && elapsed % goal.customEvery === 0;
    default:
      return true;
  }
}

function goalProgress(goal) {
  if (goal.type === "checkbox") return goal.history[todayKey()]?.completed ? 100 : 0;
  const value = Number(goal.history[todayKey()]?.value || 0);
  return goal.target ? Math.min(100, Math.round((value / goal.target) * 100)) : 0;
}

function streak(goal) {
  let count = 0;
  const cursor = new Date();
  for (let i = 0; i < 366; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (isDue(goal, key)) {
      const entry = goal.history[key];
      const complete = goal.type === "checkbox"
        ? entry?.completed
        : entry?.value >= goal.target;
      if (complete) count++;
      else if (key !== todayKey()) break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function categoryScore(categoryId) {
  const goals = state.goals.filter((goal) => goal.active && goal.category === categoryId);
  if (!goals.length) return 0;
  let completed = 0;
  let due = 0;
  for (let i = 0; i < 7; i++) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = date.toISOString().slice(0, 10);
    goals.forEach((goal) => {
      if (!isDue(goal, key)) return;
      due++;
      const entry = goal.history[key];
      if (goal.type === "checkbox" ? entry?.completed : entry?.value >= goal.target) completed++;
    });
  }
  return due ? Math.round((completed / due) * 100) : 0;
}

function shell(content) {
  const navItems = [
    ["dashboard", "▦", "Dashboard"],
    ["goals", "◎", "Goals"],
    ["history", "↺", "History"],
    ["templates", "□", "Templates"],
    ["review", "✓", "Weekly Review"],
    ["quarter", "◇", "Quarterly Plan"],
  ];
  document.getElementById("app").innerHTML = `
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">L</span><span>Life OS</span></div>
      <nav>${navItems.map(([id, icon, label]) => `
        <button class="nav-item ${view === id ? "active" : ""}" data-view="${id}">
          <span>${icon}</span>${label}
        </button>`).join("")}</nav>
      <div class="sidebar-bottom">
        <button class="nav-item" id="themeToggle" title="Toggle dark mode">◐ <span>Appearance</span></button>
        <button class="nav-item" id="backupMenu">⇩ <span>Backup & restore</span></button>
      </div>
    </aside>
    <main class="main"><header class="topbar">
      <div><p class="eyebrow">${dateLabel()}</p><h1>${navItems.find((item) => item[0] === view)?.[2] || "Life OS"}</h1></div>
      <button class="primary" id="addGoal">+ Add goal</button>
    </header>${content}</main>
  `;
  bindShell();
  saveState();
}

function bindShell() {
  document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => {
    view = button.dataset.view;
    render();
  }));
  document.getElementById("themeToggle").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    render();
  });
  document.getElementById("addGoal").addEventListener("click", () => openGoalModal());
  document.getElementById("backupMenu").addEventListener("click", openBackupModal);
}

function dashboard() {
  const due = state.goals.filter((goal) => goal.active && isDue(goal)).length;
  const todayDone = state.goals.filter((goal) => goal.active && isDue(goal) && goalProgress(goal) === 100).length;
  return `
    <div class="dashboard-grid">
      <section class="card overview">
        <div class="card-heading"><div><p class="eyebrow">TODAY</p><h2>Your life at a glance</h2></div>
          <div class="completion">${due ? Math.round((todayDone / due) * 100) : 0}%</div></div>
        <div class="category-grid">${CATEGORIES.map((category) => {
          const score = categoryScore(category.id);
          const count = state.goals.filter((goal) => goal.category === category.id && goal.active).length;
          return `<button class="category-card" data-category="${category.id}" style="--accent:${category.color}">
            <span class="category-icon">${category.icon}</span>
            <span class="category-name">${esc(category.name)}</span>
            <strong>${score}<small>%</small></strong>
            <span class="score-track"><span style="width:${score}%"></span></span>
            <small>${count} active goal${count === 1 ? "" : "s"}</small>
          </button>`;
        }).join("")}</div>
      </section>
      <section class="card today-card">
        <div class="card-heading"><div><p class="eyebrow">TODAY</p><h2>Daily actions</h2></div><span class="count">${todayDone}/${due}</span></div>
        <div class="goal-list">${goalRows(true)}</div>
      </section>
    </div>`;
}

function goalRows(todayOnly = false) {
  let goals = state.goals.filter((goal) => goal.active);
  if (todayOnly) goals = goals.filter((goal) => isDue(goal));
  if (selectedCategory !== "all") goals = goals.filter((goal) => goal.category === selectedCategory);
  if (selectedCadence !== "all") {
    goals = goals.filter((goal) => {
      if (selectedCadence === "daily") return ["Daily", "Weekdays"].includes(goal.cadence);
      if (selectedCadence === "weekly") return goal.cadence === "Weekly";
      if (selectedCadence === "quarterly") return goal.cadence === "Quarterly";
      return !["Daily", "Weekdays", "Weekly", "Quarterly"].includes(goal.cadence);
    });
  }
  if (!goals.length) return `<div class="empty-state"><span>◎</span><p>No goals here yet.</p></div>`;
  return goals.map((goal) => {
    const category = categoryFor(goal.category);
    const progress = goalProgress(goal);
    const streakCount = streak(goal);
    return `<article class="goal-row" data-goal="${goal.id}">
      ${goal.type === "checkbox"
        ? `<button class="check ${progress === 100 ? "checked" : ""}" data-action="toggle" aria-label="Mark complete">${progress === 100 ? "✓" : ""}</button>`
        : `<div class="mini-ring" style="--progress:${progress * 3.6}deg">${progress}%</div>`}
      <div class="goal-info"><strong>${esc(goal.title)}</strong><span><i style="background:${category.color}">${category.icon}</i>${esc(category.name)} · ${esc(goal.cadence)}</span></div>
      ${goal.type === "progress" ? `<div class="progress-control"><input type="range" min="0" max="${goal.target}" value="${goal.history[todayKey()]?.value || 0}" data-action="progress"><span>${goal.history[todayKey()]?.value || 0}/${goal.target} ${esc(goal.unit)}</span></div>` : ""}
      <span class="streak" title="Current streak">♨ ${streakCount}</span>
      <button class="icon-button" data-action="edit" aria-label="Edit goal">•••</button>
    </article>`;
  }).join("");
}

function goalsView() {
  const categories = ["all", ...CATEGORIES.map((category) => category.id)];
  const cadences = [
    ["all", "All cadences"],
    ["daily", "Daily"],
    ["weekly", "Weekly"],
    ["quarterly", "Quarterly"],
    ["other", "All Other"],
  ];
  return `<div class="goal-filters">
    <div class="filter-group"><span class="filter-label">Category</span><div class="filters">${categories.map((id) => {
    const label = id === "all" ? "All goals" : categoryFor(id).name;
    return `<button class="${selectedCategory === id ? "selected" : ""}" data-category-filter="${id}">${esc(label)}</button>`;
  }).join("")}</div></div>
    <div class="filter-group"><span class="filter-label">Cadence</span><div class="filters">${cadences.map(([id, label]) => `
      <button class="${selectedCadence === id ? "selected" : ""}" data-cadence-filter="${id}">${label}</button>
    `).join("")}</div></div>
  </div><section class="card goals-card"><div class="goal-list">${goalRows(false)}</div></section>`;
}

function historyView() {
  const entries = [];
  state.goals.forEach((goal) => Object.entries(goal.history).forEach(([date, record]) => {
    entries.push({ date, goal, record });
  }));
  entries.sort((a, b) => b.date.localeCompare(a.date));
  return `<section class="card history-card"><div class="card-heading"><div><p class="eyebrow">CONSISTENCY</p><h2>Goal history</h2></div></div>
    ${entries.length ? entries.map(({ date, goal, record }) => {
      const category = categoryFor(goal.category);
      return `<div class="history-row"><time>${esc(date)}</time><span class="history-dot" style="background:${category.color}">${category.icon}</span><strong>${esc(goal.title)}</strong><span>${goal.type === "checkbox" ? "Completed" : `${record.value || 0}/${goal.target} ${esc(goal.unit)}`}</span></div>`;
    }).join("") : `<div class="empty-state"><span>↺</span><p>Completed goals will appear here.</p></div>`}</section>`;
}

function templatesView() {
  return `<div class="template-grid">${TEMPLATE_GOALS.map((template, index) => {
    const category = categoryFor(template.category);
    return `<article class="template-card" style="--accent:${category.color}">
      <span class="template-icon">${category.icon}</span><p class="eyebrow">${esc(category.name)}</p><h3>${esc(template.title)}</h3>
      <p>${esc(template.cadence)} · ${template.type === "progress" ? `${template.target} ${template.unit}` : "Checkbox"}</p>
      <button class="secondary" data-template="${index}">Use template</button>
    </article>`;
  }).join("")}</div>`;
}

function reviewView() {
  const latest = state.reviews[state.reviews.length - 1];
  return `<section class="card review-card"><div class="card-heading"><div><p class="eyebrow">REFLECTION</p><h2>Weekly review</h2></div></div>
    <form id="reviewForm" class="form-stack">
      <label>What went well this week?<textarea name="wins" rows="4" placeholder="Celebrate progress...">${esc(latest?.wins || "")}</textarea></label>
      <label>What could have gone better?<textarea name="lessons" rows="4" placeholder="What did you learn?">${esc(latest?.lessons || "")}</textarea></label>
      <label>My focus for next week<textarea name="focus" rows="4" placeholder="Choose one clear priority...">${esc(latest?.focus || "")}</textarea></label>
      <button class="primary" type="submit">Save weekly review</button>
    </form></section>`;
}

function quarterView() {
  const latest = state.plans[state.plans.length - 1];
  return `<section class="card review-card"><div class="card-heading"><div><p class="eyebrow">Q${Math.floor(new Date().getMonth() / 3) + 1} · ${new Date().getFullYear()}</p><h2>Quarterly planning</h2></div></div>
    <form id="quarterForm" class="form-stack">
      ${CATEGORIES.map((category) => `<label>${esc(category.name)} — key outcome<input name="${category.id}" value="${esc(latest?.[category.id] || "")}" placeholder="Describe the outcome"></label>`).join("")}
      <button class="primary" type="submit">Save quarterly plan</button>
    </form></section>`;
}

function render() {
  const content = {
    dashboard: dashboard,
    goals: goalsView,
    history: historyView,
    templates: templatesView,
    review: reviewView,
    quarter: quarterView,
  }[view]();
  shell(content);
  bindPageEvents();
}

function bindPageEvents() {
  document.querySelectorAll("[data-category]").forEach((button) => button.addEventListener("click", () => {
    selectedCategory = button.dataset.category;
    selectedCadence = "all";
    view = "goals";
    render();
  }));
  document.querySelectorAll("[data-category-filter]").forEach((button) => button.addEventListener("click", () => {
    selectedCategory = button.dataset.categoryFilter;
    render();
  }));
  document.querySelectorAll("[data-cadence-filter]").forEach((button) => button.addEventListener("click", () => {
    selectedCadence = button.dataset.cadenceFilter;
    render();
  }));
  document.querySelectorAll("[data-template]").forEach((button) => button.addEventListener("click", () => {
    const template = clone(TEMPLATE_GOALS[Number(button.dataset.template)]);
    openGoalModal(template);
  }));
  document.querySelectorAll("[data-goal]").forEach((row) => {
    row.querySelectorAll("[data-action]").forEach((control) => control.addEventListener(control.type === "range" ? "change" : "click", (event) => {
      const goal = state.goals.find((item) => item.id === row.dataset.goal);
      const action = control.dataset.action;
      if (action === "toggle") {
        goal.history[todayKey()] = { completed: !goal.history[todayKey()]?.completed, value: 1 };
        saveState();
        render();
      } else if (action === "progress") {
        goal.history[todayKey()] = { completed: false, value: Number(control.value) };
        saveState();
        render();
      } else if (action === "edit") {
        openGoalModal(goal);
      }
    }));
  });
  document.getElementById("reviewForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    state.reviews.push({ ...data, date: todayKey() });
    saveState();
    toast("Weekly review saved");
  });
  document.getElementById("quarterForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    state.plans.push({ ...data, date: todayKey() });
    saveState();
    toast("Quarterly plan saved");
  });
}

function openGoalModal(goal = null) {
  const modal = document.createElement("div");
  modal.className = "modal-backdrop";
  modal.innerHTML = `<div class="modal"><div class="modal-heading"><div><p class="eyebrow">${goal ? "EDIT GOAL" : "NEW GOAL"}</p><h2>${goal ? "Goal details" : "Create a goal"}</h2></div><button class="icon-button" data-close>×</button></div>
    <form id="goalForm" class="form-stack">
      <label>Goal name<input name="title" required value="${esc(goal?.title || "")}" placeholder="e.g. Read 20 pages"></label>
      <div class="form-grid"><label>Category<select name="category">${CATEGORIES.map((category) => `<option value="${category.id}" ${goal?.category === category.id ? "selected" : ""}>${esc(category.name)}</option>`).join("")}</select></label>
      <label>Cadence<select name="cadence">${CADENCES.map((cadence) => `<option ${goal?.cadence === cadence ? "selected" : ""}>${cadence}</option>`).join("")}</select></label></div>
      <div class="form-grid"><label>Goal type<select name="type" id="goalType"><option value="checkbox" ${goal?.type === "checkbox" ? "selected" : ""}>Checkbox completion</option><option value="progress" ${goal?.type === "progress" ? "selected" : ""}>Progress-based</option></select></label>
      <label id="targetField" ${goal?.type !== "progress" ? 'style="display:none"' : ""}>Target<input name="target" type="number" min="1" value="${esc(goal?.target || 100)}"></label></div>
      <label id="customField" ${goal?.cadence !== "Custom" ? 'style="display:none"' : ""}>Repeat every <input name="customEvery" type="number" min="1" value="${esc(goal?.customEvery || 7)}"> days</label>
      <label id="unitField" ${goal?.type !== "progress" ? 'style="display:none"' : ""}>Unit<input name="unit" value="${esc(goal?.unit || "steps")}" placeholder="minutes, pages, miles"></label>
      <div class="modal-actions"><button type="button" class="danger ${goal ? "" : "hidden"}" data-delete>Delete</button><span></span><button type="button" class="secondary" data-close>Cancel</button><button class="primary" type="submit">${goal ? "Save changes" : "Create goal"}</button></div>
    </form></div>`;
  document.body.append(modal);
  modal.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => modal.remove()));
  modal.addEventListener("click", (event) => { if (event.target === modal) modal.remove(); });
  modal.querySelector("#goalType").addEventListener("change", (event) => {
    const progress = event.target.value === "progress";
    modal.querySelector("#targetField").style.display = progress ? "" : "none";
    modal.querySelector("#unitField").style.display = progress ? "" : "none";
  });
  modal.querySelector("[name=cadence]").addEventListener("change", (event) => {
    modal.querySelector("#customField").style.display = event.target.value === "Custom" ? "" : "none";
  });
  modal.querySelector("[data-delete]")?.addEventListener("click", () => {
    state.goals = state.goals.filter((item) => item.id !== goal.id);
    saveState();
    modal.remove();
    render();
  });
  modal.querySelector("#goalForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.target = data.target ? Number(data.target) : 100;
    data.customEvery = data.customEvery ? Number(data.customEvery) : undefined;
    if (goal) Object.assign(goal, data);
    else state.goals.push({ ...data, id: uid(), active: true, createdAt: todayKey(), history: {} });
    saveState();
    modal.remove();
    render();
  });
}

function openBackupModal() {
  const modal = document.createElement("div");
  modal.className = "modal-backdrop";
  modal.innerHTML = `<div class="modal"><div class="modal-heading"><div><p class="eyebrow">YOUR DATA</p><h2>Backup & restore</h2></div><button class="icon-button" data-close>×</button></div>
    <p class="backup-copy">Life Operating System stores data privately in this browser. Export a backup before clearing your browser or moving devices.</p>
    <div class="backup-actions"><button class="secondary" id="exportBackup">Export backup</button><label class="primary file-button">Import backup<input id="importBackup" type="file" accept=".json,application/json"></label></div></div>`;
  document.body.append(modal);
  modal.querySelector("[data-close]").addEventListener("click", () => modal.remove());
  modal.querySelector("#exportBackup").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `life-os-backup-${todayKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  });
  modal.querySelector("#importBackup").addEventListener("change", async (event) => {
    try {
      const imported = JSON.parse(await event.target.files[0].text());
      if (!Array.isArray(imported.goals)) throw new Error("Invalid backup");
      state = imported;
      saveState();
      modal.remove();
      render();
      toast("Backup restored");
    } catch {
      toast("Could not read that backup");
    }
  });
}

function toast(message) {
  const element = document.createElement("div");
  element.className = "toast";
  element.textContent = message;
  document.body.append(element);
  setTimeout(() => element.remove(), 2600);
}

saveState();
render();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
