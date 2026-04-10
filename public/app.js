const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const userInfo = document.getElementById('user-info');
const pageTitle = document.getElementById('page-title');

let currentUser = null;

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';

  const login = document.getElementById('login').value.trim();
  const password = document.getElementById('password').value.trim();

  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password })
  });

  if (!response.ok) {
    loginError.textContent = 'Ошибка авторизации';
    return;
  }

  currentUser = await response.json();
  userInfo.textContent = `${currentUser.name} (${currentUser.role})`;
  loginView.classList.add('hidden');
  appView.classList.remove('hidden');
  await renderAll();
});

document.getElementById('logout-btn').addEventListener('click', () => {
  currentUser = null;
  appView.classList.add('hidden');
  loginView.classList.remove('hidden');
  loginForm.reset();
});

document.querySelectorAll('.menu-item').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('.menu-item').forEach((btn) => btn.classList.remove('active'));
    button.classList.add('active');
    const page = button.dataset.page;
    showPage(page);
  });
});

function showPage(page) {
  document.querySelectorAll('.page').forEach((section) => section.classList.add('hidden'));
  document.getElementById(page).classList.remove('hidden');
  pageTitle.textContent = page.charAt(0).toUpperCase() + page.slice(1);
}

async function renderAll() {
  await Promise.all([renderDashboard(), renderEmployees(), renderKpi(), renderReports()]);
  showPage('dashboard');
}

function statusClass(color) {
  return `status-${color}`;
}

async function renderDashboard() {
  const response = await fetch('/api/dashboard');
  const data = await response.json();

  const totalEmployees = data.employees.length;
  const dashboard = document.getElementById('dashboard');

  dashboard.innerHTML = `
    <div class="grid-3">
      <div class="stat"><strong>Сотрудников</strong><br/>${totalEmployees}</div>
      <div class="stat"><strong>Средний KPI</strong><br/>${data.averageKpi}</div>
      <div class="stat"><strong>KPI записей</strong><br/>${data.employees.reduce((s, e) => s + e.totalKpi, 0)}</div>
    </div>
    <h3>Статус сотрудников</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>Имя</th><th>KPI</th><th>Статус</th></tr></thead>
        <tbody>
          ${data.employees.map((e) => `
            <tr>
              <td>${e.name}</td>
              <td>${e.totalKpi}</td>
              <td><span class="status-pill ${statusClass(e.statusColor)}">${e.status}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

async function renderEmployees() {
  const response = await fetch('/api/employees');
  const employees = await response.json();
  const container = document.getElementById('employees');

  container.innerHTML = `
    <div class="panel">
      <div class="card">
        <h3>Добавить сотрудника</h3>
        <form id="add-employee-form" class="form-grid">
          <label>Имя <input name="name" required></label>
          <label>Должность <input name="position" required></label>
          <label>Отдел <input name="department" required></label>
          <button class="btn primary" type="submit">Добавить сотрудника</button>
        </form>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Имя</th><th>Должность</th><th>Отдел</th><th>KPI</th><th>Статус</th><th>Действия</th></tr>
          </thead>
          <tbody>
            ${employees.map((e) => `
              <tr>
                <td><input data-edit="name" data-id="${e.id}" value="${e.name}" /></td>
                <td><input data-edit="position" data-id="${e.id}" value="${e.position}" /></td>
                <td><input data-edit="department" data-id="${e.id}" value="${e.department}" /></td>
                <td>${e.totalKpi}</td>
                <td><span class="status-pill ${statusClass(e.statusColor)}">${e.status}</span></td>
                <td class="actions">
                  <button class="btn secondary" data-save="${e.id}">Редактировать</button>
                  <button class="btn danger" data-delete="${e.id}">Удалить</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('add-employee-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(event.target);
    await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(formData.entries()))
    });
    await renderAll();
  });

  container.querySelectorAll('[data-save]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.dataset.save;
      const rowInputs = container.querySelectorAll(`[data-id='${id}']`);
      const payload = {};
      rowInputs.forEach((input) => { payload[input.dataset.edit] = input.value; });

      await fetch(`/api/employees/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      await renderAll();
    });
  });

  container.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('Удалить сотрудника?')) return;
      await fetch(`/api/employees/${button.dataset.delete}`, { method: 'DELETE' });
      await renderAll();
    });
  });
}

async function renderKpi() {
  const [defsResponse, empResponse] = await Promise.all([
    fetch('/api/kpi-definitions'),
    fetch('/api/employees')
  ]);

  const definitions = await defsResponse.json();
  const employees = await empResponse.json();

  const container = document.getElementById('kpi');
  container.innerHTML = `
    <div class="panel">
      <div class="card">
        <h3>Создание KPI</h3>
        <form id="add-kpi-def-form" class="form-grid">
          <label>Название KPI <input name="name" required /></label>
          <label>Условие
            <select name="operator" required>
              <option value=">=">≥</option>
              <option value="<=">≤</option>
            </select>
          </label>
          <label>Цель <input name="targetValue" type="number" step="0.01" required /></label>
          <label>Баллы <input name="points" type="number" required /></label>
          <label>Период (месяц) <input name="period" type="month" required /></label>
          <button class="btn primary" type="submit">Сохранить KPI</button>
        </form>
      </div>

      <div class="table-wrap">
        <table>
          <thead><tr><th>Название KPI</th><th>Цель</th><th>Баллы</th><th>Период</th></tr></thead>
          <tbody>
            ${definitions.map((k) => `
              <tr>
                <td>${k.name}</td>
                <td>${k.operator} ${k.targetValue}</td>
                <td>${k.points}</td>
                <td>${k.period}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3>Ввод KPI сотрудником</h3>
        <form id="add-kpi-entry-form" class="form-grid">
          <label>Сотрудник
            <select name="employeeId" required>
              ${employees.map((e) => `<option value="${e.id}">${e.name}</option>`).join('')}
            </select>
          </label>
          <label>Выбор KPI
            <select name="kpiId" required>
              ${definitions.map((k) => `<option value="${k.id}">${k.name}</option>`).join('')}
            </select>
          </label>
          <label>Значение <input name="value" type="number" step="0.01" required /></label>
          <label>Комментарий <input name="comment" /></label>
          <button class="btn primary" type="submit">Сохранить</button>
        </form>
      </div>
    </div>
  `;

  document.getElementById('add-kpi-def-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(event.target);
    await fetch('/api/kpi-definitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(formData.entries()))
    });
    await renderAll();
  });

  document.getElementById('add-kpi-entry-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(event.target);
    await fetch('/api/kpi-entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(formData.entries()))
    });
    await renderAll();
  });
}

async function renderReports() {
  const response = await fetch('/api/reports');
  const reports = await response.json();
  const container = document.getElementById('reports');

  container.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Сотрудник</th><th>Отдел</th><th>Общий KPI</th><th>Статус</th></tr></thead>
        <tbody>
          ${reports.map((r) => `
            <tr>
              <td>${r.employee}</td>
              <td>${r.department}</td>
              <td>${r.totalKpi}</td>
              <td>${r.status}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
