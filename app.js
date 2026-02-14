const STORAGE_KEY = "gastoTrackerMovimientos";

const expenseForm = document.getElementById("expenseForm");
const formError = document.getElementById("formError");
const transactionsBody = document.getElementById("transactionsBody");
const emptyState = document.getElementById("emptyState");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const submitBtn = document.getElementById("submitBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const filterType = document.getElementById("filterType");
const filterCategory = document.getElementById("filterCategory");
const searchText = document.getElementById("searchText");

const totalIncomeEl = document.getElementById("totalIncome");
const totalExpenseEl = document.getElementById("totalExpense");
const totalBalanceEl = document.getElementById("totalBalance");

const dateInput = document.getElementById("date");
const conceptInput = document.getElementById("concept");
const categoryInput = document.getElementById("category");
const typeInput = document.getElementById("type");
const amountInput = document.getElementById("amount");

let transactions = loadTransactions();
let editingId = null;

init();

function init() {
  // Inicializa la fecha en hoy para facilitar el alta.
  dateInput.value = new Date().toISOString().split("T")[0];
  renderAll();
}

expenseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  formError.textContent = "";

  const concept = conceptInput.value.trim();
  const amount = Number(amountInput.value);

  if (!concept) {
    formError.textContent = "El concepto es obligatorio.";
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    formError.textContent = "El monto debe ser mayor a 0.";
    return;
  }

  const payload = {
    date: dateInput.value,
    concept,
    category: categoryInput.value,
    type: typeInput.value,
    amount,
  };

  if (editingId) {
    // Actualiza el movimiento activo en modo edicion.
    transactions = transactions.map((item) =>
      item.id === editingId ? { ...item, ...payload } : item
    );
  } else {
    transactions.push({ id: crypto.randomUUID(), ...payload });
  }

  saveTransactions();
  resetFormState();
  renderAll();
});

cancelEditBtn.addEventListener("click", () => {
  formError.textContent = "";
  resetFormState();
});

filterType.addEventListener("change", renderAll);
filterCategory.addEventListener("change", renderAll);
searchText.addEventListener("input", renderAll);

exportCsvBtn.addEventListener("click", () => {
  if (transactions.length === 0) {
    formError.textContent = "No hay datos para exportar.";
    return;
  }

  const csv = buildCsv(transactions);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `gasto-tracker-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

function renderAll() {
  refreshCategoryFilter();

  const filtered = getFilteredTransactions();
  renderTable(filtered);
  renderTotals(transactions);
}

function renderTable(items) {
  transactionsBody.innerHTML = "";

  if (items.length === 0) {
    emptyState.style.display = "block";
    return;
  }

  emptyState.style.display = "none";

  items.forEach((item) => {
    const tr = document.createElement("tr");
    const chipClass = item.type === "ingreso" ? "chip-income" : "chip-expense";
    const amountSign = item.type === "ingreso" ? "+" : "-";

    tr.innerHTML = `
      <td>${escapeHtml(item.date)}</td>
      <td>${escapeHtml(item.concept)}</td>
      <td>${escapeHtml(item.category)}</td>
      <td><span class="chip ${chipClass}">${capitalize(item.type)}</span></td>
      <td>${amountSign}${formatCurrency(item.amount)}</td>
      <td>
        <div class="row-actions">
          <button class="btn btn-edit" data-action="edit" data-id="${item.id}" type="button">Editar</button>
          <button class="btn btn-danger" data-action="delete" data-id="${item.id}" type="button">Eliminar</button>
        </div>
      </td>
    `;

    transactionsBody.appendChild(tr);
  });
}

transactionsBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-id][data-action]");
  if (!button) return;

  const { id, action } = button.dataset;
  if (action === "edit") {
    startEditing(id);
    return;
  }

  if (action === "delete") {
    transactions = transactions.filter((item) => item.id !== id);
    saveTransactions();

    if (editingId === id) {
      resetFormState();
    }

    renderAll();
  }
});

function startEditing(id) {
  const item = transactions.find((entry) => entry.id === id);
  if (!item) return;

  editingId = id;
  dateInput.value = item.date;
  conceptInput.value = item.concept;
  categoryInput.value = item.category;
  typeInput.value = item.type;
  amountInput.value = item.amount;
  submitBtn.textContent = "Guardar cambios";
  cancelEditBtn.hidden = false;
  conceptInput.focus();
}

function resetFormState() {
  editingId = null;
  expenseForm.reset();
  dateInput.value = new Date().toISOString().split("T")[0];
  submitBtn.textContent = "Agregar";
  cancelEditBtn.hidden = true;
}

function renderTotals(items) {
  const income = items
    .filter((item) => item.type === "ingreso")
    .reduce((acc, item) => acc + item.amount, 0);

  const expense = items
    .filter((item) => item.type === "egreso")
    .reduce((acc, item) => acc + item.amount, 0);

  const balance = income - expense;

  totalIncomeEl.textContent = formatCurrency(income);
  totalExpenseEl.textContent = formatCurrency(expense);
  totalBalanceEl.textContent = formatCurrency(balance);
}

function getFilteredTransactions() {
  const query = searchText.value.trim().toLowerCase();

  return transactions.filter((item) => {
    const byType = filterType.value === "todos" || item.type === filterType.value;
    const byCategory =
      filterCategory.value === "todas" || item.category === filterCategory.value;
    const byText =
      !query ||
      item.concept.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    return byType && byCategory && byText;
  });
}

function refreshCategoryFilter() {
  const uniqueCategories = [...new Set(transactions.map((item) => item.category))].sort();
  const previous = filterCategory.value;

  filterCategory.innerHTML = '<option value="todas">Todas</option>';
  uniqueCategories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    filterCategory.appendChild(option);
  });

  if (uniqueCategories.includes(previous)) {
    filterCategory.value = previous;
  }
}

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    // Sanea valores por si hubo cambios de formato.
    return parsed
      .filter((item) => item && typeof item === "object")
      .map((item) => ({
        id: String(item.id || crypto.randomUUID()),
        date: String(item.date || ""),
        concept: String(item.concept || ""),
        category: String(item.category || "Otros"),
        type: item.type === "ingreso" ? "ingreso" : "egreso",
        amount: Number(item.amount) > 0 ? Number(item.amount) : 0,
      }))
      .filter((item) => item.amount > 0 && item.concept.trim());
  } catch {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

function buildCsv(items) {
  const headers = ["fecha", "concepto", "categoria", "tipo", "monto"];
  const rows = items.map((item) => [
    item.date,
    item.concept,
    item.category,
    item.type,
    item.amount.toFixed(2),
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

function formatCurrency(value) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
