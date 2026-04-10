const express = require('express');
const fs = require('fs-extra');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_PATH = path.join(__dirname, 'data', 'db.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function readDb() {
  return fs.readJson(DATA_PATH);
}

async function writeDb(data) {
  return fs.writeJson(DATA_PATH, data, { spaces: 2 });
}

function getStatus(total) {
  if (total >= 90) return { label: 'Высокий', color: 'green' };
  if (total >= 75) return { label: 'Хороший', color: 'blue' };
  if (total >= 60) return { label: 'Средний', color: 'yellow' };
  return { label: 'Низкий', color: 'red' };
}

function recalcEmployeeKpi(employee, kpiDefinitions, kpiEntries) {
  const employeeEntries = kpiEntries.filter((e) => e.employeeId === employee.id);
  const total = employeeEntries.reduce((sum, entry) => {
    const definition = kpiDefinitions.find((d) => d.id === entry.kpiId);
    if (!definition) return sum;

    const target = Number(definition.targetValue);
    const value = Number(entry.value);
    const reached = definition.operator === '>=' ? value >= target : value <= target;
    return sum + (reached ? Number(definition.points) : 0);
  }, 0);

  const status = getStatus(total);
  return { ...employee, totalKpi: total, status: status.label, statusColor: status.color };
}

app.post('/api/login', async (req, res) => {
  const { login, password } = req.body;
  const db = await readDb();
  const user = db.users.find((u) => u.login === login && u.password === password);

  if (!user) {
    return res.status(401).json({ message: 'Неверный логин или пароль' });
  }

  return res.json({ id: user.id, name: user.name, role: user.role });
});

app.get('/api/dashboard', async (_, res) => {
  const db = await readDb();
  const employees = db.employees.map((employee) => recalcEmployeeKpi(employee, db.kpiDefinitions, db.kpiEntries));
  const averageKpi = employees.length
    ? Math.round((employees.reduce((sum, employee) => sum + employee.totalKpi, 0) / employees.length) * 100) / 100
    : 0;

  res.json({ employees, averageKpi });
});

app.get('/api/employees', async (_, res) => {
  const db = await readDb();
  const employees = db.employees.map((employee) => recalcEmployeeKpi(employee, db.kpiDefinitions, db.kpiEntries));
  res.json(employees);
});

app.post('/api/employees', async (req, res) => {
  const { name, position, department } = req.body;
  if (!name || !position || !department) {
    return res.status(400).json({ message: 'Все поля сотрудника обязательны' });
  }

  const db = await readDb();
  const newEmployee = {
    id: Date.now(),
    name,
    position,
    department
  };

  db.employees.push(newEmployee);
  await writeDb(db);
  return res.status(201).json(newEmployee);
});

app.put('/api/employees/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, position, department } = req.body;
  const db = await readDb();
  const employee = db.employees.find((e) => e.id === id);

  if (!employee) {
    return res.status(404).json({ message: 'Сотрудник не найден' });
  }

  employee.name = name || employee.name;
  employee.position = position || employee.position;
  employee.department = department || employee.department;

  await writeDb(db);
  return res.json(employee);
});

app.delete('/api/employees/:id', async (req, res) => {
  const id = Number(req.params.id);
  const db = await readDb();

  db.employees = db.employees.filter((employee) => employee.id !== id);
  db.kpiEntries = db.kpiEntries.filter((entry) => entry.employeeId !== id);

  await writeDb(db);
  return res.json({ message: 'Сотрудник удален' });
});

app.get('/api/kpi-definitions', async (_, res) => {
  const db = await readDb();
  res.json(db.kpiDefinitions);
});

app.post('/api/kpi-definitions', async (req, res) => {
  const { name, operator, targetValue, points, period } = req.body;

  if (!name || !operator || !targetValue || !points || !period) {
    return res.status(400).json({ message: 'Все поля KPI обязательны' });
  }

  const db = await readDb();
  const newKpi = {
    id: Date.now(),
    name,
    operator,
    targetValue: Number(targetValue),
    points: Number(points),
    period
  };

  db.kpiDefinitions.push(newKpi);
  await writeDb(db);
  return res.status(201).json(newKpi);
});

app.get('/api/kpi-entries', async (_, res) => {
  const db = await readDb();
  res.json(db.kpiEntries);
});

app.post('/api/kpi-entries', async (req, res) => {
  const { employeeId, kpiId, value, comment } = req.body;
  if (!employeeId || !kpiId || value === undefined) {
    return res.status(400).json({ message: 'Заполните обязательные поля ввода KPI' });
  }

  const db = await readDb();
  const newEntry = {
    id: Date.now(),
    employeeId: Number(employeeId),
    kpiId: Number(kpiId),
    value: Number(value),
    comment: comment || '',
    createdAt: new Date().toISOString()
  };

  db.kpiEntries.push(newEntry);
  await writeDb(db);
  return res.status(201).json(newEntry);
});

app.get('/api/reports', async (_, res) => {
  const db = await readDb();
  const employees = db.employees.map((employee) => recalcEmployeeKpi(employee, db.kpiDefinitions, db.kpiEntries));

  const report = employees.map((employee) => ({
    employee: employee.name,
    department: employee.department,
    totalKpi: employee.totalKpi,
    status: employee.status
  }));

  res.json(report);
});

app.listen(PORT, () => {
  console.log(`KPI app running at http://localhost:${PORT}`);
});
