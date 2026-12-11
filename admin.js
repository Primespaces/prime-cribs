
/* =========================================================
   TROVIA — ADMIN CONTROL CENTRE V3
   Inquiry Management + Follow-up History
   Existing V2 functionality preserved
   Admin authorization: admin_users / is_plug_admin()
   ========================================================= */

/* SUPABASE CONFIGURATION */

const SUPABASE_URL = "https://djncwfwrjdvpcjwwzsui.supabase.co";
const SUPABASE_KEY = "sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

/* ADMIN STATE */

const adminState = {
    user: null,
    listings: [],
    properties: [],
    providers: [],
    inquiries: [],
    inquiryNotes: [],
    transactions: [],
    reports: [],
    errors: [],
    loading: false,
    activeInquiry: null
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

const INQUIRY_STATUSES = [
    "new",
    "reviewing",
    "contacted",
    "negotiating",
    "converted",
    "closed"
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

function formatDateTime(value) {
    if (!value) return "N/A";

    const date = new Date(value);

    if (isNaN(date.getTime())) return "N/A";

    return date.toLocaleString("en-KE", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatCurrency(value) {
    if (value === null || value === undefined || value === "") {
        return "N/A";
    }

    const number = Number(value);

    if (!Number.isFinite(number)) return escapeHTML(value);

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
        `;

        document.body.appendChild(toast);
    }

    toast.style.background =
        type === "error" ? "#c84b43" :
        type === "success" ? "#E45726" :
        "#F36B35";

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
            class="admin-action-btn ${escapeHTML(color)}"
            data-action="${escapeHTML(action)}"
            data-id="${escapeHTML(id)}"
        >
            ${escapeHTML(label)}
        </button>
    `;
}

function actionButtons(...buttons) {
    return `<div class="admin-actions">${buttons.join("")}</div>`;
}

function updateText(id, value) {
    const element = document.getElementById(id);

    if (element) element.textContent = value;
}

function getRecordDate(record) {
    if (!record || !record.created_at) return null;

    const date = new Date(record.created_at);

    return isNaN(date.getTime()) ? null : date;
}

function sortNewest(records) {
    return records.slice().sort((a, b) =>
        new Date(b.created_at || 0) -
        new Date(a.created_at || 0)
    );
}

function confirmAction(message) {
    return window.confirm(message);
}

/* =========================================================
   AUTHENTICATION
   ========================================================= */

/*
   IMPORTANT:

   TROVIA administrators are registered in admin_users.

   The existing is_plug_admin() Supabase function checks
   whether auth.uid() matches admin_users.user_id.

   Do not check user_roles for role = "admin".
   user_roles is for marketplace roles, not admin access.
*/

async function checkAdmin(user) {
    console.log("TROVIA: Checking admin_users authorization.");
    console.log("Authenticated user:", user?.id);

    if (!user || !user.id) {
        console.error("TROVIA: No authenticated user.");
        return false;
    }

    const { data, error } = await supabaseClient.rpc(
        "is_plug_admin"
    );

    console.log("TROVIA admin verification result:", data);
    console.log("TROVIA admin verification error:", error);

    if (error) {
        console.error("TROVIA admin verification failed:", error);

        throw new Error(
            "Could not verify administrator access. " +
            "Supabase returned: " + error.message
        );
    }

    if (data !== true) {
        console.error(
            "TROVIA: Authenticated account is not registered as an administrator."
        );

        return false;
    }

    console.log("TROVIA: Administrator successfully verified.");

    return true;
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
        console.error("TROVIA login error:", error);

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
            fetchTable("user_reports"),
            fetchTable("marketplace_admin_notes")
        ]);

        adminState.listings = results[0];
        adminState.properties = results[1];
        adminState.providers = results[2];
        adminState.inquiries = results[3];
        adminState.transactions = results[4];
        adminState.reports = results[5];

        adminState.inquiryNotes = results[6].filter(note =>
            normaliseStatus(note.entity_type) === "inquiry"
        );

        renderOverview();
        renderMarketplace();
        renderProperties();
        renderProviders();
        renderInquiries();
        renderTransactions();
        renderReports();
        renderDatabaseErrors();
        renderCharts();

        if (
            adminState.activeInquiry &&
            document.getElementById("inquiryDetailsModal")
        ) {
            renderInquiryDetails(adminState.activeInquiry);
        }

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

    const pendingProperties = adminState.properties.filter(
        property => property.is_approved !== true
    ).length;

    const elements = {
        "stat-listings": adminState.listings.length,
        "stat-approved-listings": approvedListings,
        "stat-pending-listings": pendingListings,
        "stat-properties": adminState.properties.length,
        "stat-providers": adminState.providers.length,
        "stat-inquiries": adminState.inquiries.length,
        "stat-transactions": adminState.transactions.length,
        "stat-reports": adminState.reports.length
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

    if (pendingListings.length + pendingProperties === 0) {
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
            <div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #eeede6;">
                <div>
                    <strong>${escapeHTML(listing.title || "Untitled listing")}</strong>
                    <div>Marketplace listing · ${formatDate(listing.created_at)}</div>
                </div>
                ${statusBadge("pending")}
            </div>
        `;
    });

    recentProperties.forEach(property => {
        html += `
            <div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #eeede6;">
                <div>
                    <strong>${escapeHTML(property.title || "Untitled property")}</strong>
                    <div>Property · ${formatDate(property.created_at)}</div>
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

    const openReports = adminState.reports.filter(report =>
        !["resolved", "dismissed"].includes(
            normaliseStatus(report.status, "open")
        )
    );

    const recentReports = sortNewest(openReports).slice(0, 5);

    if (!recentReports.length) {
        container.innerHTML = `
            <p class="empty-text">No outstanding reports at the moment.</p>
        `;
        return;
    }

    container.innerHTML = recentReports.map(report => `
        <div style="display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #eeede6;">
            <div>
                <strong>${escapeHTML(report.reason || "User report")}</strong>
                <div>${formatDate(report.created_at)}</div>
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

    if (!adminState.listings.length) {
        setTableMessage(
            "marketplace-table",
            "No marketplace listings found.",
            6
        );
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
        } else {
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
                <td><strong>${escapeHTML(listing.title || "Untitled listing")}</strong></td>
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

    if (!adminState.properties.length) {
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
                <td>${escapeHTML(property.property_category || property.house_type || "N/A")}</td>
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

    if (!adminState.providers.length) {
        setTableMessage(
            "providers-table",
            "No service provider profiles found.",
            5
        );
        return;
    }

    table.innerHTML = sortNewest(adminState.providers).map(provider => {
        const status = normaliseStatus(
            provider.approval_status,
            "pending"
        );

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
   INQUIRY MANAGEMENT
   ========================================================= */

function getInquiryListing(inquiry) {
    if (!inquiry) return null;

    return adminState.listings.find(listing =>
        String(listing.id) === String(inquiry.listing_id)
    ) || null;
}

function getInquiryNotes(inquiryId) {
    return sortNewest(
        adminState.inquiryNotes.filter(note =>
            String(note.entity_id) === String(inquiryId)
        )
    );
}

function renderInquiries() {
    const table = document.getElementById("inquiries-table");

    if (!table) return;

    if (!adminState.inquiries.length) {
        setTableMessage(
            "inquiries-table",
            "No inquiries found.",
            6
        );
        return;
    }

    table.innerHTML = sortNewest(adminState.inquiries).map(inquiry => {
        const status = normaliseStatus(inquiry.status, "new");
        const listing = getInquiryListing(inquiry);

        const buttons = [
            actionButton("View details", "inquiry-details", inquiry.id, "approve")
        ];

        if (status === "new") {
            buttons.push(
                actionButton("Review", "inquiry-review", inquiry.id)
            );
        }

        if (!["contacted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Contacted", "inquiry-contacted", inquiry.id)
            );
        }

        if (!["negotiating", "converted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Negotiating", "inquiry-negotiating", inquiry.id)
            );
        }

        if (!["converted", "closed"].includes(status)) {
            buttons.push(
                actionButton("Connected", "inquiry-converted", inquiry.id, "approve")
            );
        }

        if (status !== "closed") {
            buttons.push(
                actionButton("Close", "inquiry-close", inquiry.id, "reject")
            );
        }

        const customer = inquiry.customer_name || "Unknown";
        const phone = inquiry.customer_phone || "N/A";

        return `
            <tr>
                <td>${escapeHTML(customer)}</td>
                <td>${escapeHTML(phone)}</td>
                <td>
                    <div style="max-width:240px;white-space:normal;">
                        ${escapeHTML(inquiry.message || "No message")}
                    </div>
                    <small style="display:block;margin-top:5px;color:#777;">
                        ${escapeHTML(listing?.title || "Listing unavailable")}
                    </small>
                </td>
                <td>${statusBadge(status)}</td>
                <td>${formatDate(inquiry.created_at)}</td>
                <td>${actionButtons(...buttons)}</td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   INQUIRY DETAILS MODAL
   ========================================================= */

function ensureInquiryModal() {
    if (document.getElementById("inquiryDetailsModal")) return;

    const modal = document.createElement("div");

    modal.id = "inquiryDetailsModal";

    modal.style.cssText = `
        display:none;
        position:fixed;
        inset:0;
        z-index:99990;
        background:rgba(20,25,18,.65);
        padding:20px;
        overflow-y:auto;
        align-items:center;
        justify-content:center;
    `;

    modal.innerHTML = `
        <div
            id="inquiryModalPanel"
            style="
                background:#fff;
                width:100%;
                max-width:760px;
                max-height:92vh;
                overflow-y:auto;
                border-radius:18px;
                padding:24px;
                box-shadow:0 20px 70px rgba(0,0,0,.22);
            "
        >
            <div style="
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:15px;
                border-bottom:1px solid #eee;
                padding-bottom:15px;
                margin-bottom:20px;
            ">
                <div>
                    <h2 style="margin:0;font-size:21px;color:#263022;">
                        Inquiry details
                    </h2>
                    <p style="margin:5px 0 0;color:#777;font-size:12px;">
                        Customer, listing and follow-up management
                    </p>
                </div>

                <button
                    type="button"
                    data-modal-close
                    aria-label="Close inquiry details"
                    style="
                        border:0;
                        background:#f1f1ed;
                        width:38px;
                        height:38px;
                        border-radius:50%;
                        font-size:22px;
                        cursor:pointer;
                    "
                >&times;</button>
            </div>

            <div id="inquiryModalContent"></div>
        </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener("click", event => {
        if (event.target === modal || event.target.closest("[data-modal-close]")) {
            closeInquiryDetails();
        }
    });
}

function openInquiryDetails(inquiryId) {
    const inquiry = adminState.inquiries.find(item =>
        String(item.id) === String(inquiryId)
    );

    if (!inquiry) {
        showToast("Inquiry could not be found.", "error");
        return;
    }

    adminState.activeInquiry = inquiry.id;

    ensureInquiryModal();
    renderInquiryDetails(inquiry.id);

    const modal = document.getElementById("inquiryDetailsModal");

    if (modal) {
        modal.style.display = "flex";
        document.body.style.overflow = "hidden";
    }
}

function closeInquiryDetails() {
    const modal = document.getElementById("inquiryDetailsModal");

    if (modal) modal.style.display = "none";

    document.body.style.overflow = "";
    adminState.activeInquiry = null;
}

function safePhoneLink(phone) {
    const clean = String(phone || "").trim();

    if (!clean) return "";

    if (!/^[0-9+\s().-]+$/.test(clean)) return "";

    const digits = clean.replace(/[^\d+]/g, "");

    if (!digits) return "";

    return `
        <a
            href="tel:${escapeHTML(digits)}"
            style="color:#E45726;font-weight:700;text-decoration:none;"
        >
            ${escapeHTML(clean)}
        </a>
    `;
}

function renderInquiryDetails(inquiryId) {
    const inquiry = adminState.inquiries.find(item =>
        String(item.id) === String(inquiryId)
    );

    const content = document.getElementById("inquiryModalContent");

    if (!inquiry || !content) return;

    const listing = getInquiryListing(inquiry);
    const status = normaliseStatus(inquiry.status, "new");
    const notes = getInquiryNotes(inquiry.id);

    const phone = inquiry.customer_phone || "";
    const phoneLink = safePhoneLink(phone);

    const whatsappNumber = String(phone).replace(/\D/g, "");
    const whatsappLink = whatsappNumber
        ? `https://wa.me/${encodeURIComponent(whatsappNumber)}`
        : "";

    const listingHTML = listing
        ? `
            <div style="
                background:#fff8f3;
                border:1px solid #f3dfd2;
                padding:16px;
                border-radius:12px;
                margin:15px 0;
            ">
                <div style="font-size:11px;color:#777;text-transform:uppercase;font-weight:700;letter-spacing:.5px;">
                    Related marketplace listing
                </div>

                <h3 style="margin:8px 0;color:#293125;font-size:17px;">
                    ${escapeHTML(listing.title || "Untitled listing")}
                </h3>

                <div style="font-size:13px;color:#666;line-height:1.8;">
                    <div><strong>Category:</strong> ${escapeHTML(listing.category_slug || "N/A")}</div>
                    <div><strong>Location:</strong> ${escapeHTML(listing.location || "N/A")}</div>
                    <div><strong>Price:</strong> ${formatCurrency(listing.price)}</div>
                    <div><strong>Listing status:</strong> ${escapeHTML(listing.status || "N/A")}</div>
                </div>
            </div>
        `
        : `
            <div style="
                background:#fff6e8;
                border:1px solid #f1dfbd;
                padding:14px;
                border-radius:10px;
                margin:15px 0;
                font-size:13px;
                color:#765c2e;
            ">
                The related marketplace listing could not be found.
                <br>
                Listing ID: ${escapeHTML(inquiry.listing_id || "Not provided")}
            </div>
        `;

    const notesHTML = notes.length
        ? notes.map(note => `
            <div style="
                border-left:3px solid #F36B35;
                background:#fff8f3;
                padding:12px 14px;
                margin-bottom:10px;
                border-radius:0 9px 9px 0;
            ">
                <div style="
                    font-size:11px;
                    color:#777;
                    margin-bottom:7px;
                ">
                    ${formatDateTime(note.created_at)}
                </div>

                <div style="
                    font-size:13px;
                    line-height:1.6;
                    color:#333;
                    white-space:pre-wrap;
                    overflow-wrap:anywhere;
                ">${escapeHTML(note.note)}</div>
            </div>
        `).join("")
        : `
            <p style="font-size:13px;color:#888;">
                No follow-up notes have been recorded for this inquiry yet.
            </p>
        `;

    content.innerHTML = `
        <div style="
            display:flex;
            justify-content:space-between;
            align-items:center;
            flex-wrap:wrap;
            gap:10px;
        ">
            <div>
                <div style="font-size:11px;color:#777;text-transform:uppercase;">
                    Current inquiry status
                </div>
                <div style="margin-top:7px;">
                    ${statusBadge(status)}
                </div>
            </div>

            <div style="font-size:12px;color:#777;">
                Received: ${formatDateTime(inquiry.created_at)}
            </div>
        </div>

        <div style="
            display:grid;
            grid-template-columns:repeat(auto-fit,minmax(190px,1fr));
            gap:12px;
            margin-top:20px;
        ">
            <div style="background:#fafaf7;padding:14px;border-radius:10px;">
                <div style="font-size:11px;color:#888;margin-bottom:6px;">CUSTOMER NAME</div>
                <strong style="font-size:14px;">${escapeHTML(inquiry.customer_name || "Unknown")}</strong>
            </div>

            <div style="background:#fafaf7;padding:14px;border-radius:10px;">
                <div style="font-size:11px;color:#888;margin-bottom:6px;">PHONE NUMBER</div>
                <strong style="font-size:14px;">${phoneLink || escapeHTML(phone || "Not provided")}</strong>
            </div>
        </div>

        <div style="margin-top:17px;">
            <div style="font-size:11px;color:#888;margin-bottom:7px;text-transform:uppercase;">
                Customer message
            </div>

            <div style="
                background:#fafaf7;
                padding:15px;
                border-radius:10px;
                font-size:13px;
                line-height:1.7;
                white-space:pre-wrap;
                overflow-wrap:anywhere;
            ">${escapeHTML(inquiry.message || "No message provided.")}</div>
        </div>

        ${listingHTML}

        <div style="
            display:flex;
            flex-wrap:wrap;
            gap:9px;
            margin:17px 0 22px;
        ">
            ${
                phoneLink
                    ? `<a href="tel:${escapeHTML(phone.replace(/[^\d+]/g, ""))}" style="display:inline-block;padding:10px 15px;background:#F36B35;color:#fff;border-radius:8px;text-decoration:none;font-size:12px;font-weight:700;">Call customer</a>`
                    : ""
            }

            ${
                whatsappLink
                    ? `<a href="${escapeHTML(whatsappLink)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 15px;background:#fff0e7;color:#B94D24;border-radius:8px;text-decoration:none;font-size:12px;font-weight:700;">WhatsApp customer</a>`
                    : ""
            }
        </div>

        <div style="border-top:1px solid #eee;padding-top:19px;">
            <h3 style="margin:0 0 12px;font-size:16px;color:#293125;">
                Manage inquiry status
            </h3>

            <div style="
                display:flex;
                flex-wrap:wrap;
                gap:8px;
            ">
                ${INQUIRY_STATUSES.map(nextStatus => `
                    <button
                        type="button"
                        data-inquiry-status="${escapeHTML(nextStatus)}"
                        data-id="${escapeHTML(inquiry.id)}"
                        ${nextStatus === status ? "disabled" : ""}
                        style="
                            border:1px solid #deded5;
                            background:${nextStatus === status ? "#fff0e7" : "#fff"};
                            color:#8F3E20;
                            border-radius:8px;
                            padding:9px 12px;
                            font-size:11px;
                            font-weight:700;
                            cursor:pointer;
                        "
                    >
                        ${escapeHTML(
                            nextStatus === "converted"
                                ? "Connected"
                                : nextStatus.replace(/_/g, " ")
                        )}
                    </button>
                `).join("")}
            </div>
        </div>

        <div style="border-top:1px solid #eee;margin-top:22px;padding-top:19px;">
            <h3 style="margin:0 0 12px;font-size:16px;color:#293125;">
                Record a follow-up
            </h3>

            <form id="inquiryFollowupForm">
                <textarea
                    id="inquiryFollowupText"
                    required
                    maxlength="5000"
                    placeholder="Example: Called the customer, discussed the price, and agreed to follow up tomorrow."
                    style="
                        width:100%;
                        min-height:105px;
                        box-sizing:border-box;
                        padding:13px;
                        border:1px solid #deded5;
                        border-radius:10px;
                        resize:vertical;
                        font-family:inherit;
                        font-size:13px;
                        line-height:1.5;
                    "
                ></textarea>

                <button
                    type="submit"
                    id="saveInquiryFollowup"
                    style="
                        margin-top:10px;
                        padding:11px 17px;
                        background:#F36B35;
                        color:white;
                        border:0;
                        border-radius:8px;
                        font-size:12px;
                        font-weight:700;
                        cursor:pointer;
                    "
                >
                    Save follow-up note
                </button>
            </form>
        </div>

        <div style="border-top:1px solid #eee;margin-top:22px;padding-top:19px;">
            <h3 style="margin:0 0 13px;font-size:16px;color:#293125;">
                Follow-up history (${notes.length})
            </h3>

            <div id="inquiryNotesHistory">
                ${notesHTML}
            </div>
        </div>
    `;
}

/* =========================================================
   SAVE INQUIRY FOLLOW-UP
   ========================================================= */

async function saveInquiryFollowup(event) {
    event.preventDefault();

    const inquiryId = adminState.activeInquiry;

    if (!inquiryId || !adminState.user) {
        showToast("Your admin session could not be verified.", "error");
        return;
    }

    const textarea = document.getElementById("inquiryFollowupText");
    const saveButton = document.getElementById("saveInquiryFollowup");

    if (!textarea || !saveButton) return;

    const note = textarea.value.trim();

    if (!note) {
        showToast("Enter a follow-up note first.", "error");
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
        const { error } = await supabaseClient
            .from("marketplace_admin_notes")
            .insert({
                entity_type: "inquiry",
                entity_id: inquiryId,
                admin_user_id: adminState.user.id,
                note
            });

        if (error) throw error;

        const { data, error: notesError } = await supabaseClient
            .from("marketplace_admin_notes")
            .select("*")
            .eq("entity_type", "inquiry");

        if (notesError) throw notesError;

        adminState.inquiryNotes = data || [];

        const currentInquiry = adminState.activeInquiry;

        showToast("Follow-up note saved successfully.", "success");

        renderInquiryDetails(currentInquiry);

    } catch (error) {
        console.error("Follow-up note error:", error);
        showToast(error.message || "Could not save follow-up note.", "error");

    } finally {
        if (saveButton.isConnected) {
            saveButton.disabled = false;
            saveButton.textContent = "Save follow-up note";
        }
    }
}

/* =========================================================
   TRANSACTIONS
   ========================================================= */

function renderTransactions() {
    const table = document.getElementById("transactions-table");

    if (!table) return;

    if (!adminState.transactions.length) {
        setTableMessage(
            "transactions-table",
            "No transactions found.",
            6
        );
        return;
    }

    table.innerHTML = sortNewest(adminState.transactions).map(transaction => {
        const status = normaliseStatus(transaction.status, "initiated");
        const buttons = [];

        TRANSACTION_STATUSES.forEach(nextStatus => {
            if (nextStatus !== status) {
                buttons.push(actionButton(
                    nextStatus.replace(/_/g, " "),
                    "transaction-status",
                    transaction.id,
                    "neutral"
                ));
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

    if (!adminState.reports.length) {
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

    if (entityType === "inquiry") {
        const { data, error: notesError } = await supabaseClient
            .from("marketplace_admin_notes")
            .select("*")
            .eq("entity_type", "inquiry");

        if (notesError) throw notesError;

        adminState.inquiryNotes = data || [];

        if (adminState.activeInquiry === entityId) {
            renderInquiryDetails(entityId);
        }
    }

    showToast("Admin note saved successfully.", "success");
}

/* =========================================================
   CHARTS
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
                    "#F36B35",
                    "#E45726",
                    "#FFC66B",
                    "#c84b43",
                    "#9a9b91",
                    "#f5b18f"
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
                backgroundColor: "#F36B35",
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

        labels.push(date.toLocaleDateString("en-KE", {
            day: "numeric",
            month: "short"
        }));

        const countForDay = records => records.filter(record => {
            const recordDate = getRecordDate(record);

            return recordDate &&
                recordDate >= date &&
                recordDate < nextDate;
        }).length;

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
                    borderColor: "#F36B35",
                    backgroundColor: "rgba(243,107,53,.10)",
                    fill: true,
                    tension: .35
                },
                {
                    label: "Properties",
                    data: propertyCounts,
                    borderColor: "#E7A34B",
                    backgroundColor: "rgba(231,163,75,.07)",
                    fill: true,
                    tension: .35
                },
                {
                    label: "Inquiries",
                    data: inquiryCounts,
                    borderColor: "#B94D24",
                    backgroundColor: "rgba(185,77,36,.07)",
                    fill: true,
                    tension: .35
                }
            ]
        },
        options: {
            responsive: true,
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

        if (dashboard) dashboard.prepend(errorContainer);
    }

    if (!errorContainer) return;

    if (!adminState.errors.length) {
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
   ADMIN ACTION HANDLER
   ========================================================= */

async function performAdminAction(action, id) {
    try {
        switch (action) {

            case "inquiry-details":
                openInquiryDetails(id);
                return;

            case "listing-approve":
                await updateRecord(
                    "marketplace_listings",
                    id,
                    { status: "approved" }
                );
                break;

            case "listing-reject":
                await updateRecord(
                    "marketplace_listings",
                    id,
                    { status: "rejected" }
                );
                break;

            case "listing-suspend":
                await updateRecord(
                    "marketplace_listings",
                    id,
                    { status: "suspended" }
                );
                break;

            case "listing-delete":
                if (!confirmAction(
                    "Permanently delete this marketplace listing?"
                )) return;

                await deleteRecord("marketplace_listings", id);
                break;

            case "property-approve":
                await updateRecord(
                    "properties",
                    id,
                    { is_approved: true }
                );
                break;

            case "property-unapprove":
                await updateRecord(
                    "properties",
                    id,
                    { is_approved: false }
                );
                break;

            case "property-delete":
                if (!confirmAction(
                    "Permanently delete this property?"
                )) return;

                await deleteRecord("properties", id);
                break;

            case "provider-approve":
                await updateRecord(
                    "provider_profiles",
                    id,
                    { approval_status: "approved" }
                );
                break;

            case "provider-reject":
                await updateRecord(
                    "provider_profiles",
                    id,
                    { approval_status: "rejected" }
                );
                break;

            case "provider-delete":
                if (!confirmAction(
                    "Permanently delete this provider profile?"
                )) return;

                await deleteRecord("provider_profiles", id);
                break;

            case "inquiry-review":
                await updateRecord(
                    "marketplace_inquiries",
                    id,
                    { status: "reviewing" }
                );
                break;

            case "inquiry-contacted":
                await updateRecord(
                    "marketplace_inquiries",
                    id,
                    { status: "contacted" }
                );
                break;

            case "inquiry-negotiating":
                await updateRecord(
                    "marketplace_inquiries",
                    id,
                    { status: "negotiating" }
                );
                break;

            case "inquiry-converted":
                await updateRecord(
                    "marketplace_inquiries",
                    id,
                    { status: "converted" }
                );
                break;

            case "inquiry-close":
                await updateRecord(
                    "marketplace_inquiries",
                    id,
                    { status: "closed" }
                );
                break;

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

                await updateRecord(
                    "marketplace_transactions",
                    id,
                    { status: newStatus }
                );

                break;
            }

            case "report-investigate":
                await updateRecord(
                    "user_reports",
                    id,
                    { status: "investigating" }
                );
                break;

            case "report-resolve":
                await updateRecord(
                    "user_reports",
                    id,
                    { status: "resolved" }
                );
                break;

            case "report-dismiss":
                await updateRecord(
                    "user_reports",
                    id,
                    { status: "dismissed" }
                );
                break;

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
        showToast(error.message || "Action failed.", "error");
    }
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

document.addEventListener("click", async event => {

    /* Inquiry modal status buttons */

    const statusButton = event.target.closest("[data-inquiry-status]");

    if (statusButton) {
        const id = statusButton.dataset.id;
        const status = statusButton.dataset.inquiryStatus;

        if (!id || !INQUIRY_STATUSES.includes(status)) return;

        statusButton.disabled = true;

        try {
            await updateRecord(
                "marketplace_inquiries",
                id,
                { status }
            );

            showToast("Inquiry status updated.", "success");

            await loadAllAdminData();

        } catch (error) {
            console.error("Inquiry status update error:", error);
            showToast(error.message || "Could not update inquiry.", "error");

        } finally {
            if (statusButton.isConnected) {
                statusButton.disabled = false;
            }
        }

        return;
    }

    /* Main dashboard action buttons */

    const button = event.target.closest("[data-action]");

    if (!button) return;

    const action = button.dataset.action;
    const id = button.dataset.id;

    if (!action || !id || button.disabled) return;

    button.disabled = true;

    try {
        await performAdminAction(action, id);

    } finally {
        if (button.isConnected) {
            button.disabled = false;
        }
    }
});

/* Inquiry follow-up form */

document.addEventListener("submit", async event => {
    if (event.target.id !== "inquiryFollowupForm") return;

    await saveInquiryFollowup(event);
});

/* Close modal with Escape key */

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeInquiryDetails();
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

        showToast(
            error.message || "Unable to verify your admin session.",
            "error"
        );
    }
});

/* =========================================================
   EXTERNAL ACCESS
   ========================================================= */

window.TROVIA_ADMIN = {
    refresh: loadAllAdminData,
    state: adminState,
    logout: handleLogout,
    openInquiry: openInquiryDetails,
    closeInquiry: closeInquiryDetails
};

window.PLUG_ADMIN = window.TROVIA_ADMIN;
