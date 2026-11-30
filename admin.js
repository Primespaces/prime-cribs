/* =========================================
   THE PLUG - ADMIN DASHBOARD
   ========================================= */

const SUPABASE_URL = "https://djncwfwrjdvpcjwwzsui.supabase.co";
const SUPABASE_KEY = "sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi";

const ADMIN_UID = "f597ad7c-8548-4f6a-89b5-8a2b48e28f5e";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const adminState = {
  user: null,
  marketplaceListings: [],
  properties: [],
  providers: [],
  inquiries: [],
  transactions: [],
  reports: []
};


/* =========================================
   GENERAL HELPERS
   ========================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function getValue(record, possibleNames, fallback = "—") {
  for (const name of possibleNames) {
    const value = record?.[name];

    if (value !== null && value !== undefined && value !== "") {
      return value;
    }
  }

  return fallback;
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-KE", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

function statusLabel(value) {
  if (value === null || value === undefined || value === "") {
    return "Pending";
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function statusBadge(value) {
  const status = String(value || "pending").toLowerCase();

  let className = "pending";

  if (["approved", "active", "completed", "success"].includes(status)) {
    className = "approved";
  } else if (["rejected", "failed", "blocked"].includes(status)) {
    className = "rejected";
  }

  return `<span class="status-badge ${className}">
    ${escapeHTML(statusLabel(value))}
  </span>`;
}

function showAdminMessage(message) {
  const element = document.getElementById("message");

  if (element) {
    element.textContent = message;
  }
}

function showToast(message) {
  const toast = document.getElementById("admin-toast");

  if (!toast) {
    alert(message);
    return;
  }

  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(() => {
    toast.classList.remove("show");
  }, 3500);
}

function setTableMessage(elementId, message, columns) {
  const element = document.getElementById(elementId);

  if (element) {
    element.innerHTML = `
      <tr>
        <td colspan="${columns}" class="admin-empty">
          ${escapeHTML(message)}
        </td>
      </tr>
    `;
  }
}

function actionButton(action, id, label, className = "") {
  return `
    <button
      type="button"
      class="table-action ${className}"
      data-action="${escapeHTML(action)}"
      data-id="${escapeHTML(id)}">
      ${escapeHTML(label)}
    </button>
  `;
}

function getRecordId(record) {
  return record?.id ?? record?.uuid ?? "";
}


/* =========================================
   LOGIN AND ADMIN AUTHENTICATION
   ========================================= */

async function verifyAdmin(user) {
  if (!user) return false;

  if (user.id !== ADMIN_UID) {
    showAdminMessage("Access denied. This account is not an administrator.");
    await db.auth.signOut();
    return false;
  }

  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !data) {
    showAdminMessage("Administrator verification failed.");
    await db.auth.signOut();
    return false;
  }

  adminState.user = user;

  document.getElementById("loginBox").style.display = "none";
  document.getElementById("dashboard").style.display = "block";

  document.getElementById("adminEmail").textContent = user.email || "";

  showToast("Welcome to THE PLUG Admin Dashboard.");

  await loadAllAdminData();

  return true;
}

async function adminLogin(event) {
  event.preventDefault();

  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const button = document.getElementById("loginButton");

  button.disabled = true;
  button.textContent = "Signing in...";

  showAdminMessage("");

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    await verifyAdmin(data.user);

  } catch (error) {
    showAdminMessage(error.message || "Login failed.");
  } finally {
    button.disabled = false;
    button.textContent = "Sign In";
  }
}

async function adminLogout() {
  const { error } = await db.auth.signOut();

  if (error) {
    showToast("Could not log out: " + error.message);
    return;
  }

  adminState.user = null;

  document.getElementById("dashboard").style.display = "none";
  document.getElementById("loginBox").style.display = "block";

  document.getElementById("password").value = "";

  showAdminMessage("You have been logged out.");
}


/* =========================================
   DATABASE LOADERS
   ========================================= */

async function fetchTable(tableName) {
  const { data, error } = await db
    .from(tableName)
    .select("*");

  if (error) {
    console.error(`Error loading ${tableName}:`, error);
    return { data: [], error };
  }

  return {
    data: data || [],
    error: null
  };
}

async function loadAllAdminData() {
  showToast("Loading marketplace records...");

  const tables = [
    ["marketplace_listings", "marketplaceListings"],
    ["properties", "properties"],
    ["provider_profiles", "providers"],
    ["marketplace_inquiries", "inquiries"],
    ["marketplace_transactions", "transactions"],
    ["user_reports", "reports"]
  ];

  const results = await Promise.all(
    tables.map(([table]) => fetchTable(table))
  );

  results.forEach((result, index) => {
    const stateKey = tables[index][1];
    adminState[stateKey] = result.data;
  });

  renderAllSections();
  updateStatistics();

  window.dispatchEvent(new CustomEvent("plugAdminDataLoaded"));

  showToast("Dashboard data refreshed.");
}


/* =========================================
   STATISTICS
   ========================================= */

function updateStatistics() {
  const stats = {
    "stat-listings": adminState.marketplaceListings.length,
    "stat-properties": adminState.properties.length,
    "stat-providers": adminState.providers.length,
    "stat-inquiries": adminState.inquiries.length,
    "stat-transactions": adminState.transactions.length,
    "stat-reports": adminState.reports.length
  };

  Object.entries(stats).forEach(([id, value]) => {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = value;
    }
  });

  const counts = {
    "listing-count": adminState.marketplaceListings.length,
    "property-count": adminState.properties.length,
    "provider-count": adminState.providers.length,
    "inquiry-count": adminState.inquiries.length,
    "transaction-count": adminState.transactions.length,
    "report-count": adminState.reports.length
  };

  Object.entries(counts).forEach(([id, value]) => {
    const element = document.getElementById(id);

    if (element) {
      element.textContent = `${value} records`;
    }
  });
}


/* =========================================
   MARKETPLACE LISTINGS TABLE
   ========================================= */

function renderMarketplaceListings() {
  const records = adminState.marketplaceListings;
  const body = document.getElementById("marketplace-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("marketplace-table", "No marketplace listings found.", 6);
    return;
  }

  body.innerHTML = records.map(record => {
    const id = getRecordId(record);
    const status = record.status || "pending";

    return `
      <tr>
        <td>
          <strong>${escapeHTML(record.title || "Untitled listing")}</strong>
        </td>

        <td>${escapeHTML(record.category || "—")}</td>

        <td>${escapeHTML(record.price ?? "—")}</td>

        <td>${statusBadge(status)}</td>

        <td>${escapeHTML(formatDate(record.created_at))}</td>

        <td class="table-actions">
          ${status !== "approved"
            ? actionButton("approve-listing", id, "Approve")
            : ""}
          ${status !== "rejected"
            ? actionButton("reject-listing", id, "Reject")
            : ""}
          ${actionButton("delete-listing", id, "Delete", "danger")}
        </td>
      </tr>
    `;
  }).join("");
}


/* =========================================
   PROPERTIES TABLE
   ========================================= */

function renderProperties() {
  const records = adminState.properties;
  const body = document.getElementById("properties-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("properties-table", "No properties found.", 6);
    return;
  }

  body.innerHTML = records.map(record => {
    const id = getRecordId(record);
    const approved = record.is_approved === true;

    const price = getValue(
      record,
      ["rent", "sale_price", "price"],
      "—"
    );

    return `
      <tr>
        <td><strong>${escapeHTML(record.title || "Untitled property")}</strong></td>
        <td>${escapeHTML(record.location || "—")}</td>
        <td>${escapeHTML(record.property_category || record.house_type || "—")}</td>
        <td>${escapeHTML(price)}</td>
        <td>${statusBadge(approved ? "approved" : "pending")}</td>
        <td class="table-actions">
          ${!approved
            ? actionButton("approve-property", id, "Approve")
            : actionButton("unapprove-property", id, "Unapprove")}
          ${actionButton("delete-property", id, "Delete", "danger")}
        </td>
      </tr>
    `;
  }).join("");
}


/* =========================================
   SERVICE PROVIDERS TABLE
   ========================================= */

function renderProviders() {
  const records = adminState.providers;
  const body = document.getElementById("providers-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("providers-table", "No service providers found.", 5);
    return;
  }

  body.innerHTML = records.map(record => {
    const id = getRecordId(record);
    const status = record.approval_status || "pending";

    return `
      <tr>
        <td><strong>${escapeHTML(record.business_name || "Unnamed business")}</strong></td>
        <td>${escapeHTML(record.service_area || "—")}</td>
        <td>${escapeHTML(record.description || "—")}</td>
        <td>${statusBadge(status)}</td>
        <td class="table-actions">
          ${status !== "approved"
            ? actionButton("approve-provider", id, "Approve")
            : ""}
          ${status !== "rejected"
            ? actionButton("reject-provider", id, "Reject")
            : ""}
        </td>
      </tr>
    `;
  }).join("");
}


/* =========================================
   INQUIRIES TABLE
   ========================================= */

function renderInquiries() {
  const records = adminState.inquiries;
  const body = document.getElementById("inquiries-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("inquiries-table", "No inquiries found.", 5);
    return;
  }

  body.innerHTML = records.map(record => `
    <tr>
      <td>${escapeHTML(getValue(record, ["customer_name", "name", "full_name", "user_name"]))}</td>
      <td>${escapeHTML(getValue(record, ["phone", "email", "contact", "phone_number"]))}</td>
      <td>${escapeHTML(getValue(record, ["message", "inquiry", "description"]))}</td>
      <td>${statusBadge(record.status || "pending")}</td>
      <td>${escapeHTML(formatDate(record.created_at))}</td>
    </tr>
  `).join("");
}


/* =========================================
   TRANSACTIONS TABLE
   ========================================= */

function renderTransactions() {
  const records = adminState.transactions;
  const body = document.getElementById("transactions-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("transactions-table", "No transactions found.", 5);
    return;
  }

  body.innerHTML = records.map(record => `
    <tr>
      <td>${escapeHTML(getValue(record, ["id", "transaction_id"]))}</td>
      <td>${escapeHTML(getValue(record, ["listing_id", "property_id", "item_name", "title"]))}</td>
      <td>${escapeHTML(getValue(record, ["amount", "price", "total_amount"]))}</td>
      <td>${statusBadge(record.status || "pending")}</td>
      <td>${escapeHTML(formatDate(record.created_at))}</td>
    </tr>
  `).join("");
}


/* =========================================
   REPORTS TABLE
   ========================================= */

function renderReports() {
  const records = adminState.reports;
  const body = document.getElementById("reports-table");

  if (!body) return;

  if (!records.length) {
    setTableMessage("reports-table", "No reports found.", 5);
    return;
  }

  body.innerHTML = records.map(record => `
    <tr>
      <td>${escapeHTML(getValue(record, ["id", "report_id"]))}</td>
      <td>${escapeHTML(getValue(record, ["reason", "report_type", "category"]))}</td>
      <td>${escapeHTML(getValue(record, ["description", "message", "details"]))}</td>
      <td>${statusBadge(record.status || "pending")}</td>
      <td>${escapeHTML(formatDate(record.created_at))}</td>
    </tr>
  `).join("");
}


/* =========================================
   RENDER ALL TABLES
   ========================================= */

function renderAllSections() {
  renderMarketplaceListings();
  renderProperties();
  renderProviders();
  renderInquiries();
  renderTransactions();
  renderReports();
}


/* =========================================
   ADMIN ACTIONS
   ========================================= */

async function updateRecord(table, id, changes) {
  const { error } = await db
    .from(table)
    .update(changes)
    .eq("id", id);

  if (error) {
    console.error(error);
    showToast("Update failed: " + error.message);
    return false;
  }

  return true;
}

async function deleteRecord(table, id) {
  const confirmed = confirm(
    "Are you sure you want to permanently delete this record?"
  );

  if (!confirmed) return false;

  const { error } = await db
    .from(table)
    .delete()
    .eq("id", id);

  if (error) {
    console.error(error);
    showToast("Delete failed: " + error.message);
    return false;
  }

  return true;
}

async function handleAdminAction(action, id) {
  if (!id) {
    showToast("This record has no usable ID.");
    return;
  }

  let success = false;

  switch (action) {

    case "approve-listing":
      success = await updateRecord(
        "marketplace_listings",
        id,
        { status: "approved" }
      );
      break;

    case "reject-listing":
      success = await updateRecord(
        "marketplace_listings",
        id,
        { status: "rejected" }
      );
      break;

    case "delete-listing":
      success = await deleteRecord("marketplace_listings", id);
      break;

    case "approve-property":
      success = await updateRecord(
        "properties",
        id,
        { is_approved: true }
      );
      break;

    case "unapprove-property":
      success = await updateRecord(
        "properties",
        id,
        { is_approved: false }
      );
      break;

    case "delete-property":
      success = await deleteRecord("properties", id);
      break;

    case "approve-provider":
      success = await updateRecord(
        "provider_profiles",
        id,
        { approval_status: "approved" }
      );
      break;

    case "reject-provider":
      success = await updateRecord(
        "provider_profiles",
        id,
        { approval_status: "rejected" }
      );
      break;

    default:
      showToast("Unknown action.");
      return;
  }

  if (success) {
    showToast("Action completed successfully.");
    await loadAllAdminData();
  }
}


/* =========================================
   EVENT LISTENERS
   ========================================= */

document.addEventListener("DOMContentLoaded", async () => {

  const loginForm = document.getElementById("loginForm");
  const logoutButton = document.getElementById("logoutButton");
  const refreshButton = document.getElementById("refreshAdmin");

  if (loginForm) {
    loginForm.addEventListener("submit", adminLogin);
  }

  if (logoutButton) {
    logoutButton.addEventListener("click", adminLogout);
  }

  if (refreshButton) {
    refreshButton.addEventListener("click", loadAllAdminData);
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    handleAdminAction(
      button.dataset.action,
      button.dataset.id
    );
  });

  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error("Session check failed:", error);
    return;
  }

  if (data.session?.user) {
    await verifyAdmin(data.session.user);
  }
});


/* =========================================
   EXTERNAL ACCESS
   ========================================= */

window.PLUG_ADMIN = {
  refresh: loadAllAdminData,
  logout: adminLogout,
  state: adminState
};
