/* =========================================================
   TROVIA — ADMIN CONTROL CENTRE V2
   Updated complete admin.js
   ========================================================= */

/* SUPABASE CONFIGURATION */

const SUPABASE_URL = "https://djncwfwrjdvpcjwwzsui.supabase.co";
const SUPABASE_KEY = "sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi";

/* VERIFIED ADMIN USER ID */

const ADMIN_UID = "08cd010d-6a9f-4fa4-b430-74ddbaf34107";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

/* =========================================================
   ADMIN STATE
   ========================================================= */

const adminState = {
    user: null,
    listings: [],
    properties: [],
    providers: [],
    inquiries: [],
    transactions: [],
    reports: [],
    errors: [],
    loading: false
};

const adminCharts = {
    status: null,
    categories: null,
    activity: null
};

const TRANSACTION_STATUSES = [
    "initiated",
    "verification",
    "negotiation",
    "confirmed",
    "completed",
    "cancelled",
    "disputed"
];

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

function formatCurrency(value) {
    if (value === null || value === undefined || value === "") {
        return "N/A";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
        return escapeHTML(value);
    }

    return "KSh " + number.toLocaleString("en-KE");
}

function normaliseStatus(status, fallback = "unknown") {
    return String(status || fallback).toLowerCase().trim();
}

function statusBadge(status) {
    const value = normaliseStatus(status);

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
            bottom:24px;
            right:24px;
            z-index:99999;
            padding:14px 19px;
            border-radius:11px;
            color:white;
            font-size:13px;
            font-weight:600;
            max-width:350px;
            box-shadow:0 10px 30px rgba(0,0,0,.14);
            transition:opacity .2s;
        `;

        document.body.appendChild(toast);
    }

    toast.style.background =
        type === "error" ? "#c84b43" :
        type === "success" ? "#536247" :
        "#66745a";

    toast.textContent = message;
    toast.style.display = "block";
    toast.style.opacity = "1";

    clearTimeout(toast.hideTimer);

    toast.hideTimer = setTimeout(() => {
        toast.style.opacity = "0";

        setTimeout(() => {
            toast.style.display = "none";
        }, 250);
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
            class="admin-action-btn ${escapeHTML(color)}"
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

function updateText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function getRecordDate(record) {
    if (!record || !record.created_at) return null;

    const date = new Date(record.created_at);

    return isNaN(date.getTime()) ? null : date;
}

function sortNewest(records) {
    return records.slice().sort((a, b) => {
        return new Date(b.created_at || 0) -
            new Date(a.created_at || 0);
    });
}

function confirmAction(message) {
    return window.confirm(message);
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

    if (!email || !password) {
        if (message) {
            message.textContent = "Enter your email and password.";
        }
        return;
    }

    const originalButtonText = loginButton
        ? loginButton.textContent
        : "Login";

    if (loginButton) {
        loginButton.disabled = true;
        loginButton.textContent = "Signing in...";
    }

    if (message) message.textContent = "";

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
                "This account is not authorized to access the TROVIA Admin."
            );
        }

        adminState.user = data.user;

        showDashboard(data.user);

        await loadAllAdminData();

    } catch (error) {
        console.error("Login error:", error);

        if (message) {
            message.textContent = error.message || "Login failed.";
        }

        if (loginButton) {
            loginButton.disabled = false;
            loginButton.textContent = originalButtonText;
        }
    }
}

function showDashboard(user) {
    const loginBox = document.getElementById("loginBox");
    const dashboard = document.getElementById("dashboard");

    if (loginBox) loginBox.style.display = "none";
    if (dashboard) dashboard.style.display = "block";

    updateText("adminEmail", user.email || "Admin");
}

async function handleLogout() {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        showToast(error.message, "error");
        return;
    }

    adminState.user = null;
    location.reload();
}

/* =========================================================
   DATABASE LOADING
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
    if (adminState.loading) return;

    adminState.loading = true;
    adminState.errors = [];

    const refreshButton = document.getElementById("refreshAdmin");

    const originalRefreshHTML = refreshButton
        ? refreshButton.innerHTML
        : "";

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
        renderCharts();

        if (adminState.errors.length === 0) {
            showToast("TROVIA data refreshed successfully.", "success");
        } else {
            showToast(
                "Some database tables could not be loaded. Check the dashboard.",
                "error"
            );
        }

    } catch (error) {
        console.error("Admin data loading error:", error);
        showToast("Unable to load admin data.", "error");

    } finally {
        adminState.loading = false;

        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.innerHTML = originalRefreshHTML;
        }
    }
}

/* =========================================================
   OVERVIEW STATISTICS
   ========================================================= */

function renderOverview() {
    const approvedListings = adminState.listings.filter(
        listing => normaliseStatus(listing.status) === "approved"
    ).length;

    const pendingListings = adminState.listings.filter(
        listing => normaliseStatus(listing.status, "pending") === "pending"
    ).length;

    const approvedProperties = adminState.properties.filter(
        property => property.is_approved === true
    ).length;

    const pendingProperties = adminState.properties.filter(
        property => property.is_approved !== true
    ).length;

    const stats = {
        listings: adminState.listings.length,
        approvedListings,
        pendingListings,
        properties: adminState.properties.length,
        providers: adminState.providers.length,
        inquiries: adminState.inquiries.length,
        transactions: adminState.transactions.length,
        reports: adminState.reports.length
    };

    const elements = {
        "stat-listings": stats.listings,
        "stat-approved-listings": stats.approvedListings,
        "stat-pending-listings": stats.pendingListings,
        "stat-properties": stats.properties,
        "stat-providers": stats.providers,
        "stat-inquiries": stats.inquiries,
        "stat-transactions": stats.transactions,
        "stat-reports": stats.reports
    };

    Object.entries(elements).forEach(([id, value]) => {
        updateText(id, value);
    });

    renderPendingOverview(pendingProperties);
    renderReportsOverview();
}

function renderPendingOverview(pendingProperties) {
    const container = document.getElementById("pendingOverview");

    if (!container) return;

    const pendingListings = adminState.listings.filter(
        listing => normaliseStatus(listing.status, "pending") === "pending"
    );

    const pendingPropertyRecords = adminState.properties.filter(
        property => property.is_approved !== true
    );

    const recentListings = sortNewest(pendingListings).slice(0, 5);
    const recentProperties = sortNewest(pendingPropertyRecords).slice(0, 5);

    const totalPending = pendingListings.length + pendingProperties;

    if (totalPending === 0) {
        container.innerHTML = `
            <p class="empty-text">
                There are no pending listings or properties requiring approval.
            </p>
        `;
        return;
    }

    let html = "";

    recentListings.forEach(listing => {
        html += `
            <div style="
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:12px;
                padding:12px 0;
                border-bottom:1px solid #eeede6;
            ">
                <div>
                    <strong style="font-size:12px;">
                        ${escapeHTML(listing.title || "Untitled listing")}
                    </strong>
                    <div style="font-size:10px;color:#85877f;margin-top:4px;">
                        Marketplace listing · ${formatDate(listing.created_at)}
                    </div>
                </div>
                ${statusBadge("pending")}
            </div>
        `;
    });

    recentProperties.forEach(property => {
        html += `
            <div style="
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:12px;
                padding:12px 0;
                border-bottom:1px solid #eeede6;
            ">
                <div>
                    <strong style="font-size:12px;">
                        ${escapeHTML(property.title || "Untitled property")}
                    </strong>
                    <div style="font-size:10px;color:#85877f;margin-top:4px;">
                        Property · ${formatDate(property.created_at)}
                    </div>
                </div>
                ${statusBadge("pending")}
            </div>
        `;
    });

    container.innerHTML = html;
}

function renderReportsOverview() {
    const container = document.getElementById("reportsOverview");

    if (!container) return;

    const openReports = adminState.reports.filter(report => {
        return !["resolved", "dismissed"].includes(
            normaliseStatus(report.status, "open")
        );
    });

    const recentReports = sortNewest(openReports).slice(0, 5);

    if (recentReports.length === 0) {
        container.innerHTML = `
            <p class="empty-text">
                No outstanding reports at the moment.
            </p>
        `;
        return;
    }

    container.innerHTML = recentReports.map(report => `
        <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            gap:12px;
            padding:12px 0;
            border-bottom:1px solid #eeede6;
        ">
            <div>
                <strong style="font-size:12px;">
                    ${escapeHTML(report.reason || "User report")}
                </strong>
                <div style="font-size:10px;color:#85877f;margin-top:4px;">
                    ${formatDate(report.created_at)}
                </div>
            </div>
            ${statusBadge(report.status || "open")}
        </div>
    `).join("");
}

/* =========================================================
   MARKETPLACE LISTINGS
   ========================================================= */

function renderMarketplace() {
    const table = document.getElementById("marketplace-table");

    if (!table) return;

    if (adminState.listings.length === 0) {
        setTableMessage("marketplace-table", "No marketplace listings found.", 6);
        return;
    }

    table.innerHTML = sortNewest(adminState.listings).map(listing => {
        const status = normaliseStatus(listing.status, "pending");
        const buttons = [];

        if (status === "pending") {
            buttons.push(
                actionButton("Approve", "listing-approve", listing.id, "approve"),
                actionButton("Reject", "listing-reject", listing.id, "reject")
            );
        } else if (status === "approved") {
            buttons.push(
                actionButton("Suspend", "listing-suspend", listing.id, "reject")
            );
        } else if (["suspended", "rejected"].includes(status)) {
            buttons.push(
                actionButton("Approve", "listing-approve", listing.id, "approve")
            );
        }

        buttons.push(
            actionButton("Add note", "note-listing", listing.id),
            actionButton("Delete", "listing-delete", listing.id, "delete")
        );

        return `
            <tr>
                <td>
                    <strong>${escapeHTML(listing.title || "Untitled listing")}</strong>
                </td>
                <td>${escapeHTML(listing.category_slug || "N/A")}</td>
                <td>${formatCurrency(listing.price)}</td>
                <td>${statusBadge(status)}</td>
                <td>${formatDate(listing.created_at)}</td>
                <td>${actionButtons(...buttons)}</td>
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
        setTableMessage("properties-table", "No properties found.", 6);
        return;
    }

    table.innerHTML = sortNewest(adminState.properties).map(property => {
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

        const price = property.listing_type === "sale"
            ? property.sale_price
            : property.rent;

        return `
            <tr>
                <td><strong>${escapeHTML(property.title || "Untitled property")}</strong></td>
                <td>${escapeHTML(property.location || "N/A")}</td>
                <td>
                    ${escapeHTML(property.property_category || property.house_type || "N/A")}
                </td>
                <td>${formatCurrency(price)}</td>
                <td>${statusBadge(approved ? "approved" : "pending")}</td>
                <td>${actionButtons(...buttons)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   SERVICE PROVIDERS
   ========================================================= */

function renderProviders() {
    const table = document.getElementById("providers-table");

    if (!table) return;

    if (adminState.providers.length === 0) {
        setTableMessage("providers-table", "No service provider profiles found.", 5);
        return;
    }

    table.innerHTML = sortNewest(adminState.providers).map(provider => {
        const status = normaliseStatus(provider.approval_status, "pending");
        const buttons = [];

        if (status !== "approved") {
            buttons.push(
                actionButton("Approve", "provider-approve", provider.id, "approve")
            );
        }

        if (status !== "rejected") {
            buttons.push(
                actionButton("Reject", "provider-reject", provider.id, "reject")
            );
        }

        buttons.push(
            actionButton("Delete", "provider-delete", provider.id, "delete")
        );

        return `
            <tr>
                <td>${escapeHTML(provider.business_name || "Unnamed provider")}</td>
                <td>${escapeHTML(provider.description || "N/A")}</td>
                <td>${escapeHTML(provider.service_area || "N/A")}</td>
                <td>${statusBadge(status)}</td>
                <td>${actionButtons(...buttons)}</td>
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
        setTableMessage("inquiries-table", "No inquiries found.", 6);
        return;
    }

    table.innerHTML = sortNewest(adminState.inquiries).map(inquiry => {
        const status = normaliseStatus(inquiry.status, "new");
        const buttons = [];

        if (status === "new") {
            buttons.push(
                actionButton("Review", "inquiry-review", inquiry.id, "approve")
            );
        }

        if (!["contacted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Contacted", "inquiry-contacted", inquiry.id, "approve")
            );
        }

        if (!["negotiating", "converted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Negotiating", "inquiry-negotiating", inquiry.id)
            );
        }

        if (!["converted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Converted", "inquiry-converted", inquiry.id, "approve")
            );
        }

        if (status !== "closed") {
            buttons.push(
                actionButton("Close", "inquiry-close", inquiry.id, "reject")
            );
        }

        buttons.push(
            actionButton("Add note", "note-inquiry", inquiry.id)
        );

        return `
            <tr>
                <td>${escapeHTML(inquiry.customer_name || "Unknown")}</td>
                <td>${escapeHTML(inquiry.customer_phone || "N/A")}</td>
                <td>${escapeHTML(inquiry.message || "No message")}</td>
                <td>${statusBadge(status)}</td>
                <td>${formatDate(inquiry.created_at)}</td>
                <td>${actionButtons(...buttons)}</td>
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
        setTableMessage("transactions-table", "No transactions found.", 6);
        return;
    }

    table.innerHTML = sortNewest(adminState.transactions).map(transaction => {
        const status = normaliseStatus(transaction.status, "initiated");
        const buttons = [];

        TRANSACTION_STATUSES.forEach(nextStatus => {
            if (nextStatus !== status) {
                buttons.push(
                    actionButton(
                        nextStatus.replace(/_/g, " "),
                        "transaction-status",
                        transaction.id,
                        "neutral"
                    )
                );
            }
        });

        buttons.push(
            actionButton("Add note", "note-transaction", transaction.id)
        );

        return `
            <tr>
                <td>${escapeHTML(transaction.id)}</td>
                <td>${escapeHTML(transaction.listing_id || "N/A")}</td>
                <td>${escapeHTML(transaction.customer_id || "N/A")}</td>
                <td>${statusBadge(status)}</td>
                <td>${formatDate(transaction.created_at)}</td>
                <td>${actionButtons(...buttons)}</td>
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
        setTableMessage("reports-table", "No reports found.", 6);
        return;
    }

    table.innerHTML = sortNewest(adminState.reports).map(report => {
        const status = normaliseStatus(report.status, "open");
        const buttons = [];

        if (status !== "investigating") {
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

        buttons.push(
            actionButton("Add note", "note-report", report.id)
        );

        return `
            <tr>
                <td>${escapeHTML(report.id)}</td>
                <td>${escapeHTML(report.reason || "N/A")}</td>
                <td>${escapeHTML(report.details || "No details")}</td>
                <td>${statusBadge(status)}</td>
                <td>${formatDate(report.created_at)}</td>
                <td>${actionButtons(...buttons)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   ADMIN NOTES
   ========================================================= */

async function addAdminNote(entityType, entityId) {
    const note = window.prompt("Enter your admin note:");

    if (note === null) return;

    const cleanNote = note.trim();

    if (!cleanNote) {
        showToast("Please enter a note before saving.", "error");
        return;
    }

    if (!adminState.user) {
        showToast("Your admin session could not be verified.", "error");
        return;
    }

    const allowedTypes = [
        "listing",
        "inquiry",
        "transaction",
        "report"
    ];

    if (!allowedTypes.includes(entityType)) {
        showToast("This note type is not supported.", "error");
        return;
    }

    const { error } = await supabaseClient
        .from("marketplace_admin_notes")
        .insert({
            entity_type: entityType,
            entity_id: entityId,
            admin_user_id: adminState.user.id,
            note: cleanNote
        });

    if (error) throw error;

    showToast("Admin note saved successfully.", "success");
}

/* =========================================================
   DASHBOARD CHARTS
   ========================================================= */

function destroyChart(chartName) {
    if (adminCharts[chartName]) {
        adminCharts[chartName].destroy();
        adminCharts[chartName] = null;
    }
}

function renderCharts() {
    if (typeof Chart === "undefined") {
        console.warn("Chart.js is not available.");
        return;
    }

    renderStatusChart();
    renderCategoryChart();
    renderActivityChart();
}

function renderStatusChart() {
    const canvas = document.getElementById("statusChart");

    if (!canvas) return;

    destroyChart("status");

    const statuses = {};

    adminState.listings.forEach(listing => {
        const status = normaliseStatus(listing.status, "pending");
        statuses[status] = (statuses[status] || 0) + 1;
    });

    const labels = Object.keys(statuses);
    const values = Object.values(statuses);

    adminCharts.status = new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: labels.length ? labels : ["No listings"],
            datasets: [{
                data: values.length ? values : [1],
                backgroundColor: [
                    "#66745a",
                    "#a0a98f",
                    "#d5b77c",
                    "#c84b43",
                    "#9a9b91",
                    "#7d928b"
                ],
                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        usePointStyle: true,
                        padding: 18,
                        font: {
                            family: "DM Sans",
                            size: 11
                        }
                    }
                }
            }
        }
    });
}

function renderCategoryChart() {
    const canvas = document.getElementById("categoryChart");

    if (!canvas) return;

    destroyChart("categories");

    const categories = {};

    adminState.listings.forEach(listing => {
        const category = listing.category_slug || "Uncategorized";
        categories[category] = (categories[category] || 0) + 1;
    });

    const labels = Object.keys(categories);
    const values = Object.values(categories);

    adminCharts.categories = new Chart(canvas, {
        type: "bar",
        data: {
            labels: labels.length ? labels : ["No listings"],
            datasets: [{
                label: "Listings",
                data: values.length ? values : [0],
                backgroundColor: "#879477",
                borderRadius: 7,
                maxBarThickness: 45
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: "DM Sans",
                            size: 10
                        }
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                        font: {
                            family: "DM Sans",
                            size: 10
                        }
                    },
                    grid: {
                        color: "#eeede6"
                    }
                }
            }
        }
    });
}

function renderActivityChart() {
    const canvas = document.getElementById("activityChart");

    if (!canvas) return;

    destroyChart("activity");

    const labels = [];
    const listingCounts = [];
    const propertyCounts = [];
    const inquiryCounts = [];

    for (let i = 6; i >= 0; i--) {
        const date = new Date();

        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() - i);

        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);

        labels.push(
            date.toLocaleDateString("en-KE", {
                day: "numeric",
                month: "short"
            })
        );

        const countForDay = records => {
            return records.filter(record => {
                const recordDate = getRecordDate(record);

                return recordDate &&
                    recordDate >= date &&
                    recordDate < nextDate;
            }).length;
        };

        listingCounts.push(countForDay(adminState.listings));
        propertyCounts.push(countForDay(adminState.properties));
        inquiryCounts.push(countForDay(adminState.inquiries));
    }

    adminCharts.activity = new Chart(canvas, {
        type: "line",
        data: {
            labels,
            datasets: [
                {
                    label: "Marketplace listings",
                    data: listingCounts,
                    borderColor: "#66745a",
                    backgroundColor: "rgba(102,116,90,.10)",
                    fill: true,
                    tension: .35
                },
                {
                    label: "Properties",
                    data: propertyCounts,
                    borderColor: "#b28a50",
                    backgroundColor: "rgba(178,138,80,.07)",
                    fill: true,
                    tension: .35
                },
                {
                    label: "Inquiries",
                    data: inquiryCounts,
                    borderColor: "#7d928b",
                    backgroundColor: "rgba(125,146,139,.07)",
                    fill: true,
                    tension: .35
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        usePointStyle: true,
                        padding: 16,
                        font: {
                            family: "DM Sans",
                            size: 10
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        font: {
                            family: "DM Sans",
                            size: 10
                        }
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0,
                        font: {
                            family: "DM Sans",
                            size: 10
                        }
                    },
                    grid: {
                        color: "#eeede6"
                    }
                }
            }
        }
    });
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
            margin:15px 0;
            padding:16px;
            background:#faecea;
            color:#a9443d;
            border:1px solid #efd2ce;
            border-radius:12px;
            font-size:12px;
        ">
            <strong>Some database records could not be loaded.</strong>
            <ul style="padding-left:20px;line-height:1.8;">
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

/* =========================================================
   ACTION HANDLER
   ========================================================= */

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
                if (!confirmAction("Permanently delete this marketplace listing?")) return;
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
                if (!confirmAction("Permanently delete this property?")) return;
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
                if (!confirmAction("Permanently delete this provider profile?")) return;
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

            case "inquiry-negotiating":
                await updateRecord("marketplace_inquiries", id, {
                    status: "negotiating"
                });
                break;

            case "inquiry-converted":
                await updateRecord("marketplace_inquiries", id, {
                    status: "converted"
                });
                break;

            case "inquiry-close":
                await updateRecord("marketplace_inquiries", id, {
                    status: "closed"
                });
                break;

            /* TRANSACTIONS */

            case "transaction-status": {
                const transaction = adminState.transactions.find(
                    item => String(item.id) === String(id)
                );

                if (!transaction) {
                    throw new Error("Transaction not found.");
                }

                const currentStatus = normaliseStatus(
                    transaction.status,
                    "initiated"
                );

                const choices = TRANSACTION_STATUSES.filter(
                    status => status !== currentStatus
                );

                const selected = window.prompt(
                    "Enter the new transaction status:\n\n" +
                    choices.join(", "),
                    choices[0] || ""
                );

                if (selected === null) return;

                const newStatus = selected.trim().toLowerCase();

                if (!TRANSACTION_STATUSES.includes(newStatus)) {
                    throw new Error("Invalid transaction status.");
                }

                await updateRecord("marketplace_transactions", id, {
                    status: newStatus
                });

                break;
            }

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

            /* ADMIN NOTES */

            case "note-listing":
                await addAdminNote("listing", id);
                return;

            case "note-inquiry":
                await addAdminNote("inquiry", id);
                return;

            case "note-transaction":
                await addAdminNote("transaction", id);
                return;

            case "note-report":
                await addAdminNote("report", id);
                return;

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

    if (button.disabled) return;

    button.disabled = true;

    try {
        await performAdminAction(action, id);
    } finally {
        if (button.isConnected) {
            button.disabled = false;
        }
    }
});

/* =========================================================
   INITIALIZATION
   ========================================================= */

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

    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) throw error;

        const session = data.session;

        if (!session) return;

        const authorized = await checkAdmin(session.user);

        if (!authorized) {
            await supabaseClient.auth.signOut();

            showToast(
                "Your account is not authorized for admin access.",
                "error"
            );

            return;
        }

        adminState.user = session.user;

        showDashboard(session.user);

        await loadAllAdminData();

    } catch (error) {
        console.error("Admin initialization error:", error);
        showToast("Unable to verify your admin session.", "error");
    }
});

/* =========================================================
   EXTERNAL ACCESS
   ========================================================= */

window.TROVIA_ADMIN = {
    refresh: loadAllAdminData,
    state: adminState,
    logout: handleLogout
};

/* Keep the previous access name working. */

window.PLUG_ADMIN = window.TROVIA_ADMIN;
