/* =========================================================
   THE PLUG — ADMIN CONTROL CENTRE
   Complete admin.js replacement
   ========================================================= */

const SUPABASE_URL = "https://djncwfwrjdvpcjwwzsui.supabase.co";
const SUPABASE_KEY = "sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi";

const ADMIN_UID = "f597ad7c-8548-4f6a-89b5-8a2b48e28f5e";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

const adminState = {
    listings: [],
    properties: [],
    providers: [],
    inquiries: [],
    transactions: [],
    reports: [],
    errors: []
};

/* =========================================================
   UTILITIES
   ========================================================= */

function escapeHTML(value) {
    if (value === null || value === undefined) return "";

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatDate(value) {
    if (!value) return "N/A";

    const date = new Date(value);

    if (isNaN(date.getTime())) return "N/A";

    return date.toLocaleDateString("en-KE", {
        year: "numeric",
        month: "short",
        day: "numeric"
    });
}

function statusBadge(status) {
    const value = String(status || "unknown").toLowerCase();

    return `
        <span class="status-badge status-${escapeHTML(value)}">
            ${escapeHTML(value.replace(/_/g, " "))}
        </span>
    `;
}

function showToast(message, type = "info") {
    let toast = document.getElementById("adminToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "adminToast";

        toast.style.cssText = `
            position:fixed;
            bottom:25px;
            right:25px;
            z-index:99999;
            padding:14px 20px;
            border-radius:12px;
            color:white;
            font-size:14px;
            font-weight:600;
            max-width:350px;
            box-shadow:0 10px 30px rgba(0,0,0,.2);
        `;

        document.body.appendChild(toast);
    }

    toast.style.background =
        type === "error" ? "#dc2626" :
        type === "success" ? "#15803d" :
        "#172554";

    toast.textContent = message;
    toast.style.display = "block";

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {
        toast.style.display = "none";
    }, 3500);
}

function setTableMessage(tableId, message, colspan) {
    const table = document.getElementById(tableId);

    if (!table) return;

    table.innerHTML = `
        <tr>
            <td colspan="${colspan}" style="text-align:center;padding:30px;">
                ${escapeHTML(message)}
            </td>
        </tr>
    `;
}

function actionButton(label, action, id, color = "") {
    return `
        <button
            type="button"
            class="admin-action-btn ${color}"
            data-action="${escapeHTML(action)}"
            data-id="${escapeHTML(id)}"
        >
            ${escapeHTML(label)}
        </button>
    `;
}

function actionButtons(...buttons) {
    return `
        <div class="admin-actions">
            ${buttons.join("")}
        </div>
    `;
}

/* =========================================================
   AUTHENTICATION
   ========================================================= */

async function checkAdmin(user) {
    if (!user || user.id !== ADMIN_UID) {
        return false;
    }

    const { data, error } = await supabaseClient
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

    if (error) {
        console.error("Admin verification error:", error);
        return false;
    }

    return !!data;
}

async function handleLogin(event) {
    event.preventDefault();

    const emailInput = document.getElementById("email");
    const passwordInput = document.getElementById("password");
    const loginButton = document.getElementById("loginButton");
    const message = document.getElementById("message");

    if (!emailInput || !passwordInput) return;

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (loginButton) {
        loginButton.disabled = true;
        loginButton.textContent = "Signing in...";
    }

    if (message) {
        message.textContent = "";
    }

    try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        const authorized = await checkAdmin(data.user);

        if (!authorized) {
            await supabaseClient.auth.signOut();

            throw new Error(
                "This account is not authorized to access THE PLUG Admin."
            );
        }

        showDashboard(data.user);

        await loadAllAdminData();

    } catch (error) {
        console.error("Login error:", error);

        if (message) {
            message.textContent = error.message || "Login failed.";
        }

        if (loginButton) {
            loginButton.disabled = false;
            loginButton.textContent = "Login";
        }
    }
}

function showDashboard(user) {
    const loginBox = document.getElementById("loginBox");
    const dashboard = document.getElementById("dashboard");
    const adminEmail = document.getElementById("adminEmail");

    if (loginBox) loginBox.style.display = "none";
    if (dashboard) dashboard.style.display = "block";

    if (adminEmail) {
        adminEmail.textContent = user.email || "Admin";
    }
}

async function handleLogout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        showToast(error.message, "error");
        return;
    }

    location.reload();
}

/* =========================================================
   LOAD DATABASE RECORDS
   ========================================================= */

async function fetchTable(tableName) {
    const { data, error } = await supabaseClient
        .from(tableName)
        .select("*");

    if (error) {
        adminState.errors.push({
            table: tableName,
            message: error.message
        });

        console.error(`${tableName} error:`, error);

        return [];
    }

    return data || [];
}

async function loadAllAdminData() {
    adminState.errors = [];

    showToast("Loading database records...");

    const refreshButton = document.getElementById("refreshAdmin");

    if (refreshButton) {
        refreshButton.disabled = true;
        refreshButton.textContent = "Loading...";
    }

    try {
        const results = await Promise.all([
            fetchTable("marketplace_listings"),
            fetchTable("properties"),
            fetchTable("provider_profiles"),
            fetchTable("marketplace_inquiries"),
            fetchTable("marketplace_transactions"),
            fetchTable("user_reports")
        ]);

        adminState.listings = results[0];
        adminState.properties = results[1];
        adminState.providers = results[2];
        adminState.inquiries = results[3];
        adminState.transactions = results[4];
        adminState.reports = results[5];

        renderOverview();
        renderMarketplace();
        renderProperties();
        renderProviders();
        renderInquiries();
        renderTransactions();
        renderReports();
        renderDatabaseErrors();

        if (adminState.errors.length === 0) {
            showToast("Admin data refreshed successfully.", "success");
        } else {
            showToast("Some tables could not be loaded.", "error");
        }

    } catch (error) {
        console.error("Admin data loading error:", error);
        showToast("Unable to load admin data.", "error");

    } finally {
        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.textContent = "Refresh Data";
        }
    }
}

/* =========================================================
   OVERVIEW
   ========================================================= */

function renderOverview() {
    const stats = {
        listings: adminState.listings.length,
        properties: adminState.properties.length,
        providers: adminState.providers.length,
        inquiries: adminState.inquiries.length,
        transactions: adminState.transactions.length,
        reports: adminState.reports.length
    };

    const elements = {
        "stat-listings": stats.listings,
        "stat-properties": stats.properties,
        "stat-providers": stats.providers,
        "stat-inquiries": stats.inquiries,
        "stat-transactions": stats.transactions,
        "stat-reports": stats.reports
    };

    Object.entries(elements).forEach(([id, value]) => {
        const element = document.getElementById(id);

        if (element) element.textContent = value;
    });
}

/* =========================================================
   MARKETPLACE LISTINGS
   ========================================================= */

function renderMarketplace() {
    const table = document.getElementById("marketplace-table");

    if (!table) return;

    if (adminState.listings.length === 0) {
        setTableMessage(
            "marketplace-table",
            "No marketplace listings found.",
            6
        );

        return;
    }

    table.innerHTML = adminState.listings.map(listing => {
        const status = listing.status || "pending";

        let buttons = [];

        if (status === "pending") {
            buttons.push(
                actionButton("Approve", "listing-approve", listing.id, "approve"),
                actionButton("Reject", "listing-reject", listing.id, "reject")
            );
        } else if (status === "approved") {
            buttons.push(
                actionButton("Suspend", "listing-suspend", listing.id, "reject")
            );
        } else if (status === "suspended" || status === "rejected") {
            buttons.push(
                actionButton("Approve", "listing-approve", listing.id, "approve")
            );
        }

        buttons.push(
            actionButton("Delete", "listing-delete", listing.id, "delete")
        );

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(listing.title)}</strong>
                </td>

                <td>
                    ${escapeHTML(listing.category_slug || "N/A")}
                </td>

                <td>
                    ${escapeHTML(listing.price ?? "N/A")}
                </td>

                <td>
                    ${statusBadge(status)}
                </td>

                <td>
                    ${formatDate(listing.created_at)}
                </td>

                <td>
                    ${actionButtons(...buttons)}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   PROPERTIES
   ========================================================= */

function renderProperties() {
    const table = document.getElementById("properties-table");

    if (!table) return;

    if (adminState.properties.length === 0) {
        setTableMessage(
            "properties-table",
            "No properties found.",
            6
        );

        return;
    }

    table.innerHTML = adminState.properties.map(property => {
        const approved = property.is_approved === true;

        const buttons = approved
            ? [
                actionButton("Unapprove", "property-unapprove", property.id, "reject"),
                actionButton("Delete", "property-delete", property.id, "delete")
            ]
            : [
                actionButton("Approve", "property-approve", property.id, "approve"),
                actionButton("Delete", "property-delete", property.id, "delete")
            ];

        const price =
            property.listing_type === "sale"
                ? property.sale_price
                : property.rent;

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(property.title)}</strong>
                </td>

                <td>
                    ${escapeHTML(property.location || "N/A")}
                </td>

                <td>
                    ${escapeHTML(property.property_category || property.house_type || "N/A")}
                </td>

                <td>
                    ${escapeHTML(price ?? "N/A")}
                </td>

                <td>
                    ${statusBadge(approved ? "approved" : "pending")}
                </td>

                <td>
                    ${actionButtons(...buttons)}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   PROVIDERS
   ========================================================= */

function renderProviders() {
    const table = document.getElementById("providers-table");

    if (!table) return;

    if (adminState.providers.length === 0) {
        setTableMessage(
            "providers-table",
            "No service provider profiles found.",
            5
        );

        return;
    }

    table.innerHTML = adminState.providers.map(provider => {
        const status = provider.approval_status || "pending";

        const buttons = [];

        if (status !== "approved") {
            buttons.push(
                actionButton("Approve", "provider-approve", provider.id, "approve")
            );
        } else {
            buttons.push(
                actionButton("Reject", "provider-reject", provider.id, "reject")
            );
        }

        buttons.push(
            actionButton("Delete", "provider-delete", provider.id, "delete")
        );

        return `
            <tr>
                <td>
                    ${escapeHTML(provider.business_name || "Unnamed provider")}
                </td>

                <td>
                    ${escapeHTML(provider.description || "N/A")}
                </td>

                <td>
                    ${escapeHTML(provider.service_area || "N/A")}
                </td>

                <td>
                    ${statusBadge(status)}
                </td>

                <td>
                    ${actionButtons(...buttons)}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   INQUIRIES
   ========================================================= */

function renderInquiries() {
    const table = document.getElementById("inquiries-table");

    if (!table) return;

    if (adminState.inquiries.length === 0) {
        setTableMessage(
            "inquiries-table",
            "No inquiries found.",
            6
        );

        return;
    }

    table.innerHTML = adminState.inquiries.map(inquiry => {
        const status = inquiry.status || "new";

        const buttons = [];

        if (status === "new") {
            buttons.push(
                actionButton("Review", "inquiry-review", inquiry.id, "approve")
            );
        }

        if (status !== "contacted" && status !== "closed") {
            buttons.push(
                actionButton("Contacted", "inquiry-contacted", inquiry.id, "approve")
            );
        }

        if (status !== "closed") {
            buttons.push(
                actionButton("Close", "inquiry-close", inquiry.id, "reject")
            );
        }

        return `
            <tr>
                <td>
                    ${escapeHTML(inquiry.customer_name || "Unknown")}
                </td>

                <td>
                    ${escapeHTML(inquiry.customer_phone || "N/A")}
                </td>

                <td>
                    ${escapeHTML(inquiry.message || "No message")}
                </td>

                <td>
                    ${statusBadge(status)}
                </td>

                <td>
                    ${formatDate(inquiry.created_at)}
                </td>

                <td>
                    ${buttons.length ? actionButtons(...buttons) : "No actions"}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   TRANSACTIONS
   ========================================================= */

function renderTransactions() {
    const table = document.getElementById("transactions-table");

    if (!table) return;

    if (adminState.transactions.length === 0) {
        setTableMessage(
            "transactions-table",
            "No transactions found.",
            5
        );

        return;
    }

    table.innerHTML = adminState.transactions.map(transaction => {
        return `
            <tr>
                <td>
                    ${escapeHTML(transaction.id)}
                </td>

                <td>
                    ${escapeHTML(transaction.listing_id || "N/A")}
                </td>

                <td>
                    ${escapeHTML(transaction.customer_id || "N/A")}
                </td>

                <td>
                    ${statusBadge(transaction.status)}
                </td>

                <td>
                    ${formatDate(transaction.created_at)}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   REPORTS
   ========================================================= */

function renderReports() {
    const table = document.getElementById("reports-table");

    if (!table) return;

    if (adminState.reports.length === 0) {
        setTableMessage(
            "reports-table",
            "No reports found.",
            6
        );

        return;
    }

    table.innerHTML = adminState.reports.map(report => {
        const status = report.status || "open";

        const buttons = [];

        if (status === "open") {
            buttons.push(
                actionButton("Investigate", "report-investigate", report.id, "approve")
            );
        }

        if (status !== "resolved") {
            buttons.push(
                actionButton("Resolve", "report-resolve", report.id, "approve")
            );
        }

        if (status !== "dismissed") {
            buttons.push(
                actionButton("Dismiss", "report-dismiss", report.id, "reject")
            );
        }

        return `
            <tr>
                <td>
                    ${escapeHTML(report.id)}
                </td>

                <td>
                    ${escapeHTML(report.reason || "N/A")}
                </td>

                <td>
                    ${escapeHTML(report.details || "No details")}
                </td>

                <td>
                    ${statusBadge(status)}
                </td>

                <td>
                    ${formatDate(report.created_at)}
                </td>

                <td>
                    ${buttons.length ? actionButtons(...buttons) : "No actions"}
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   DATABASE ERRORS
   ========================================================= */

function renderDatabaseErrors() {
    let errorContainer = document.getElementById("adminDatabaseErrors");

    if (!errorContainer) {
        errorContainer = document.createElement("div");
        errorContainer.id = "adminDatabaseErrors";

        const dashboard = document.getElementById("dashboard");

        if (dashboard) {
            dashboard.prepend(errorContainer);
        }
    }

    if (!errorContainer) return;

    if (adminState.errors.length === 0) {
        errorContainer.innerHTML = "";
        return;
    }

    errorContainer.innerHTML = `
        <div style="
            margin:15px;
            padding:15px;
            background:#fee2e2;
            color:#991b1b;
            border-radius:12px;
        ">
            <strong>Database loading issues</strong>

            <ul>
                ${adminState.errors.map(error => `
                    <li>
                        ${escapeHTML(error.table)}:
                        ${escapeHTML(error.message)}
                    </li>
                `).join("")}
            </ul>
        </div>
    `;
}

/* =========================================================
   DATABASE ACTIONS
   ========================================================= */

async function updateRecord(table, id, updates) {
    const { data, error } = await supabaseClient
        .from(table)
        .update(updates)
        .eq("id", id)
        .select();

    if (error) throw error;

    if (!data || data.length === 0) {
        throw new Error(
            "No record updated. Check database permissions or record ID."
        );
    }

    return data;
}

async function deleteRecord(table, id) {
    const { data, error } = await supabaseClient
        .from(table)
        .delete()
        .eq("id", id)
        .select();

    if (error) throw error;

    if (!data || data.length === 0) {
        throw new Error(
            "No record deleted. Check database permissions or record ID."
        );
    }

    return data;
}

async function performAdminAction(action, id) {
    try {
        switch (action) {

            /* MARKETPLACE */

            case "listing-approve":
                await updateRecord("marketplace_listings", id, {
                    status: "approved"
                });
                break;

            case "listing-reject":
                await updateRecord("marketplace_listings", id, {
                    status: "rejected"
                });
                break;

            case "listing-suspend":
                await updateRecord("marketplace_listings", id, {
                    status: "suspended"
                });
                break;

            case "listing-delete":
                if (!confirm("Permanently delete this marketplace listing?")) {
                    return;
                }

                await deleteRecord("marketplace_listings", id);
                break;

            /* PROPERTIES */

            case "property-approve":
                await updateRecord("properties", id, {
                    is_approved: true
                });
                break;

            case "property-unapprove":
                await updateRecord("properties", id, {
                    is_approved: false
                });
                break;

            case "property-delete":
                if (!confirm("Permanently delete this property?")) {
                    return;
                }

                await deleteRecord("properties", id);
                break;

            /* PROVIDERS */

            case "provider-approve":
                await updateRecord("provider_profiles", id, {
                    approval_status: "approved"
                });
                break;

            case "provider-reject":
                await updateRecord("provider_profiles", id, {
                    approval_status: "rejected"
                });
                break;

            case "provider-delete":
                if (!confirm("Permanently delete this provider profile?")) {
                    return;
                }

                await deleteRecord("provider_profiles", id);
                break;

            /* INQUIRIES */

            case "inquiry-review":
                await updateRecord("marketplace_inquiries", id, {
                    status: "reviewing"
                });
                break;

            case "inquiry-contacted":
                await updateRecord("marketplace_inquiries", id, {
                    status: "contacted"
                });
                break;

            case "inquiry-close":
                await updateRecord("marketplace_inquiries", id, {
                    status: "closed"
                });
                break;

            /* REPORTS */

            case "report-investigate":
                await updateRecord("user_reports", id, {
                    status: "investigating"
                });
                break;

            case "report-resolve":
                await updateRecord("user_reports", id, {
                    status: "resolved"
                });
                break;

            case "report-dismiss":
                await updateRecord("user_reports", id, {
                    status: "dismissed"
                });
                break;

            default:
                throw new Error("Unknown admin action.");
        }

        showToast("Action completed successfully.", "success");

        await loadAllAdminData();

    } catch (error) {
        console.error("Admin action failed:", error);

        showToast(
            error.message || "Action failed.",
            "error"
        );
    }
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

document.addEventListener("click", async event => {
    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (!action || !id) return;

    button.disabled = true;

    await performAdminAction(action, id);
});

document.addEventListener("DOMContentLoaded", async () => {
    const loginForm = document.getElementById("loginForm");
    const logoutButton = document.getElementById("logoutButton");
    const refreshButton = document.getElementById("refreshAdmin");

    if (loginForm) {
        loginForm.addEventListener("submit", handleLogin);
    }

    if (logoutButton) {
        logoutButton.addEventListener("click", handleLogout);
    }

    if (refreshButton) {
        refreshButton.addEventListener("click", loadAllAdminData);
    }

    const { data: authData } = await supabaseClient.auth.getSession();

    const session = authData.session;

    if (!session) return;

    const authorized = await checkAdmin(session.user);

    if (!authorized) {
        await supabaseClient.auth.signOut();
        return;
    }

    showDashboard(session.user);

    await loadAllAdminData();
});

/* =========================================================
   EXTERNAL ACCESS
   ========================================================= */

window.PLUG_ADMIN = {
    refresh: loadAllAdminData,
    state: adminState
};
