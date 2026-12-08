/* =========================================================
   TROVIA — ADMIN COMMUNICATION CENTRE
   Customer search, inquiry conversations and notifications
   ========================================================= */

(() => {
    "use strict";

    const SUPABASE_URL = "https://djncwfwrjdvpcjwwzsui.supabase.co";
    const SUPABASE_KEY = "sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi";

    let client;
    let currentUser;
    let customers = [];
    let selectedCustomer = null;
    let selectedInquiry = null;

    const $ = (selector) => document.querySelector(selector);

    const escapeHTML = (value = "") =>
        String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    function formatDate(value) {
        if (!value) return "";
        return new Date(value).toLocaleString("en-KE", {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    function normalizeKenyanPhone(phone) {
        let digits = String(phone || "").replace(/\D/g, "");

        if (digits.startsWith("0") && digits.length === 10) {
            digits = "254" + digits.slice(1);
        } else if (
            (digits.startsWith("7") || digits.startsWith("1")) &&
            digits.length === 9
        ) {
            digits = "254" + digits;
        }

        return digits;
    }

    function showToast(message, isError = false) {
        let toast = $("#troviaCommToast");

        if (!toast) {
            toast = document.createElement("div");
            toast.id = "troviaCommToast";
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.style.background = isError ? "#B42318" : "#252525";
        toast.style.display = "block";

        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.style.display = "none";
        }, 3500);
    }

    function addStyles() {
        if ($("#troviaCommStyles")) return;

        const style = document.createElement("style");
        style.id = "troviaCommStyles";

        style.textContent = `
            #troviaCommButton {
                position:fixed;
                right:20px;
                bottom:20px;
                z-index:9990;
                background:#FF6B35;
                color:white;
                border:0;
                border-radius:30px;
                padding:14px 20px;
                font-weight:700;
                cursor:pointer;
                box-shadow:0 5px 20px #0002;
                font-size:14px;
            }

            #troviaCommPanel {
                display:none;
                position:fixed;
                inset:0;
                z-index:9991;
                background:#0007;
                padding:20px;
                align-items:center;
                justify-content:center;
            }

            #troviaCommPanel.open {
                display:flex;
            }

            .tc-window {
                background:#fff;
                width:min(1100px,100%);
                height:min(760px,95vh);
                border-radius:18px;
                display:flex;
                flex-direction:column;
                overflow:hidden;
                box-shadow:0 20px 60px #0003;
                color:#252525;
                font-family:Arial,sans-serif;
            }

            .tc-header {
                background:#FFF3EA;
                padding:17px 22px;
                display:flex;
                justify-content:space-between;
                align-items:center;
                border-bottom:1px solid #f0e3da;
            }

            .tc-header h2 {
                margin:0;
                font-size:20px;
            }

            .tc-header p {
                margin:5px 0 0;
                color:#777;
                font-size:12px;
            }

            .tc-close {
                border:0;
                background:transparent;
                font-size:27px;
                cursor:pointer;
            }

            .tc-body {
                display:grid;
                grid-template-columns:290px 1fr;
                min-height:0;
                flex:1;
            }

            .tc-sidebar {
                border-right:1px solid #eee;
                display:flex;
                flex-direction:column;
                min-height:0;
            }

            .tc-search {
                margin:14px;
                padding:12px;
                border:1px solid #ddd;
                border-radius:9px;
                width:calc(100% - 28px);
                box-sizing:border-box;
            }

            .tc-customer-list {
                overflow:auto;
                flex:1;
            }

            .tc-customer {
                padding:13px 16px;
                border-bottom:1px solid #f1f1f1;
                cursor:pointer;
            }

            .tc-customer:hover,
            .tc-customer.active {
                background:#FFF3EA;
            }

            .tc-customer strong {
                display:block;
                font-size:13px;
            }

            .tc-customer small {
                color:#777;
                font-size:11px;
            }

            .tc-main {
                display:flex;
                flex-direction:column;
                min-width:0;
                min-height:0;
            }

            .tc-main-header {
                padding:15px 20px;
                border-bottom:1px solid #eee;
                font-weight:700;
            }

            .tc-content {
                padding:18px;
                overflow:auto;
                flex:1;
            }

            .tc-empty {
                color:#888;
                text-align:center;
                padding:45px 15px;
                font-size:14px;
            }

            .tc-inquiry {
                border:1px solid #eee;
                border-radius:10px;
                padding:13px;
                margin-bottom:10px;
            }

            .tc-inquiry button,
            .tc-action {
                background:#FF6B35;
                border:0;
                color:white;
                padding:9px 13px;
                border-radius:7px;
                cursor:pointer;
                font-weight:600;
                margin-top:9px;
            }

            .tc-inquiry p {
                margin:6px 0;
                color:#666;
                font-size:13px;
            }

            .tc-conversation {
                display:flex;
                flex-direction:column;
                gap:10px;
            }

            .tc-message {
                max-width:78%;
                padding:11px 13px;
                border-radius:12px;
                background:#f1f1f1;
                font-size:13px;
                line-height:1.5;
                align-self:flex-start;
                overflow-wrap:anywhere;
            }

            .tc-message.admin {
                background:#FFF0E7;
                align-self:flex-end;
            }

            .tc-message small {
                display:block;
                color:#888;
                font-size:10px;
                margin-top:5px;
            }

            .tc-compose {
                border-top:1px solid #eee;
                padding:13px;
                display:flex;
                gap:9px;
            }

            .tc-compose textarea {
                flex:1;
                resize:vertical;
                min-height:45px;
                max-height:120px;
                border:1px solid #ddd;
                border-radius:9px;
                padding:11px;
                font:inherit;
            }

            .tc-notify {
                border-top:1px solid #eee;
                padding:13px;
                display:flex;
                gap:8px;
                flex-wrap:wrap;
            }

            .tc-notify input {
                flex:1;
                min-width:130px;
                border:1px solid #ddd;
                border-radius:8px;
                padding:10px;
            }

            #troviaCommToast {
                display:none;
                position:fixed;
                bottom:80px;
                right:20px;
                z-index:10000;
                color:white;
                padding:12px 17px;
                border-radius:9px;
                font-size:13px;
                box-shadow:0 5px 20px #0002;
            }

            @media(max-width:650px) {
                #troviaCommPanel { padding:5px; }
                .tc-window { height:96vh; border-radius:12px; }
                .tc-body { grid-template-columns:115px 1fr; }
                .tc-customer { padding:11px 8px; }
                .tc-customer strong { font-size:11px; }
                .tc-customer small { font-size:10px; }
                .tc-content { padding:10px; }
                .tc-message { max-width:92%; }
                .tc-header { padding:13px; }
                .tc-header h2 { font-size:16px; }
            }
        `;

        document.head.appendChild(style);
    }

    function createPanel() {
        if ($("#troviaCommPanel")) return;

        const button = document.createElement("button");
        button.id = "troviaCommButton";
        button.textContent = "✉ TROVIA Communications";
        button.onclick = openPanel;
        document.body.appendChild(button);

        const panel = document.createElement("div");
        panel.id = "troviaCommPanel";

        panel.innerHTML = `
            <div class="tc-window">
                <div class="tc-header">
                    <div>
                        <h2>TROVIA Communications</h2>
                        <p>Customer conversations and notifications</p>
                    </div>
                    <button class="tc-close" id="tcClose">&times;</button>
                </div>

                <div class="tc-body">
                    <aside class="tc-sidebar">
                        <input
                            id="tcSearch"
                            class="tc-search"
                            placeholder="Search customers..."
                        >
                        <div id="tcCustomerList" class="tc-customer-list">
                            <div class="tc-empty">Loading customers...</div>
                        </div>
                    </aside>

                    <main class="tc-main">
                        <div id="tcMainHeader" class="tc-main-header">
                            Select a customer
                        </div>
                        <div id="tcContent" class="tc-content">
                            <div class="tc-empty">
                                Select a registered customer to view their inquiries.
                            </div>
                        </div>
                        <div id="tcComposeArea"></div>
                    </main>
                </div>
            </div>
        `;

        document.body.appendChild(panel);

        $("#tcClose").onclick = closePanel;

        panel.addEventListener("click", event => {
            if (event.target === panel) closePanel();
        });

        $("#tcSearch").addEventListener("input", renderCustomers);

        $("#tcContent").addEventListener("click", event => {
            const button = event.target.closest("[data-inquiry]");
            if (!button) return;

            const inquiry = selectedCustomer?.inquiries?.find(
                item => item.id === button.dataset.inquiry
            );

            if (inquiry) openConversation(inquiry);
        });

        $("#tcComposeArea").addEventListener("click", async event => {
            if (event.target.id === "tcSendMessage") {
                await sendMessage();
            }

            if (event.target.id === "tcSendNotification") {
                await sendNotification();
            }

            if (event.target.id === "tcWhatsApp") {
                openCustomerWhatsApp();
            }
        });
    }

    function openPanel() {
        $("#troviaCommPanel").classList.add("open");
        loadCustomers();
    }

    function closePanel() {
        $("#troviaCommPanel").classList.remove("open");
    }

    async function verifyAdmin() {
        const { data: sessionData, error: sessionError } =
            await client.auth.getSession();

        if (sessionError || !sessionData.session) {
            throw new Error("Please log in to the admin portal first.");
        }

        currentUser = sessionData.session.user;

        const { data: role, error } = await client
            .from("user_roles")
            .select("role")
            .eq("user_id", currentUser.id)
            .eq("role", "admin")
            .maybeSingle();

        if (error) throw error;
        if (!role) throw new Error("This account is not authorised as an admin.");
    }

    async function loadCustomers() {
        $("#tcCustomerList").innerHTML =
            `<div class="tc-empty">Loading customers...</div>`;

        try {
            const { data, error } = await client
                .from("customer_profiles")
                .select("user_id,full_name,email,whatsapp_number")
                .order("full_name", { ascending: true });

            if (error) throw error;

            customers = data || [];

            for (const customer of customers) {
                const { data: inquiries, error: inquiryError } = await client
                    .from("marketplace_inquiries")
                    .select("id,customer_name,customer_phone,message,status,created_at,listing_id")
                    .eq("customer_id", customer.user_id)
                    .order("created_at", { ascending: false });

                if (inquiryError) {
                    console.error("Inquiry loading error:", inquiryError);
                    customer.inquiries = [];
                } else {
                    customer.inquiries = inquiries || [];
                }
            }

            renderCustomers();

        } catch (error) {
            console.error(error);
            $("#tcCustomerList").innerHTML =
                `<div class="tc-empty">${escapeHTML(error.message)}</div>`;
        }
    }

    function renderCustomers() {
        const list = $("#tcCustomerList");
        if (!list) return;

        const search = ($("#tcSearch")?.value || "").toLowerCase();

        const filtered = customers.filter(customer =>
            [
                customer.full_name,
                customer.email,
                customer.whatsapp_number
            ].join(" ").toLowerCase().includes(search)
        );

        if (!filtered.length) {
            list.innerHTML =
                `<div class="tc-empty">No registered customers found.</div>`;
            return;
        }

        list.innerHTML = filtered.map(customer => `
            <div
                class="tc-customer ${
                    selectedCustomer?.user_id === customer.user_id ? "active" : ""
                }"
                data-customer="${escapeHTML(customer.user_id)}"
            >
                <strong>${escapeHTML(customer.full_name || "Customer")}</strong>
                <small>${escapeHTML(customer.email || "")}</small>
                <small>${customer.inquiries?.length || 0} inquiries</small>
            </div>
        `).join("");

        list.querySelectorAll("[data-customer]").forEach(element => {
            element.addEventListener("click", () => {
                const customer = customers.find(
                    item => item.user_id === element.dataset.customer
                );

                if (customer) selectCustomer(customer);
            });
        });
    }

    function selectCustomer(customer) {
        selectedCustomer = customer;
        selectedInquiry = null;

        renderCustomers();

        $("#tcMainHeader").textContent =
            customer.full_name || "Customer";

        $("#tcComposeArea").innerHTML = "";

        if (!customer.inquiries?.length) {
            $("#tcContent").innerHTML = `
                <div class="tc-empty">
                    This customer has no linked inquiries yet.
                    <br><br>
                    You can still send an in-site notification below.
                </div>
            `;
        } else {
            $("#tcContent").innerHTML = `
                <h3 style="margin-top:0">Customer inquiries</h3>
                ${customer.inquiries.map(inquiry => `
                    <div class="tc-inquiry">
                        <strong>Inquiry #${escapeHTML(inquiry.id.slice(0, 8))}</strong>
                        <p>${escapeHTML(inquiry.message || "No message")}</p>
                        <p>Status: ${escapeHTML(inquiry.status || "new")}</p>
                        <p>${formatDate(inquiry.created_at)}</p>
                        <button data-inquiry="${escapeHTML(inquiry.id)}">
                            Open conversation
                        </button>
                    </div>
                `).join("")}
            `;
        }

        renderNotificationForm();
    }

    async function openConversation(inquiry) {
        selectedInquiry = inquiry;

        $("#tcMainHeader").textContent =
            `Conversation — ${selectedCustomer.full_name || "Customer"}`;

        $("#tcContent").innerHTML =
            `<div class="tc-empty">Loading conversation...</div>`;

        $("#tcComposeArea").innerHTML = "";

        try {
            const { data: messages, error } = await client
                .from("marketplace_messages")
                .select("id,sender_id,sender_type,message,is_read,created_at")
                .eq("inquiry_id", inquiry.id)
                .order("created_at", { ascending: true });

            if (error) throw error;

            const conversation = (messages || []).map(message => `
                <div class="tc-message ${
                    message.sender_type === "admin" ? "admin" : ""
                }">
                    ${escapeHTML(message.message)}
                    <small>
                        ${message.sender_type === "admin" ? "TROVIA Admin" : "Customer"}
                        · ${formatDate(message.created_at)}
                    </small>
                </div>
            `).join("");

            $("#tcContent").innerHTML = `
                <div class="tc-inquiry">
                    <strong>Original customer inquiry</strong>
                    <p>${escapeHTML(inquiry.message || "")}</p>
                    <small>${formatDate(inquiry.created_at)}</small>
                </div>

                <div class="tc-conversation">
                    ${conversation || `
                        <div class="tc-empty">
                            No messages yet. Send the first reply below.
                        </div>
                    `}
                </div>
            `;

            $("#tcComposeArea").innerHTML = `
                <div class="tc-compose">
                    <textarea id="tcMessageText"
                        placeholder="Write your reply to this customer..."></textarea>
                    <button class="tc-action" id="tcSendMessage">Send</button>
                </div>
                <div class="tc-notify">
                    <button class="tc-action" id="tcWhatsApp">
                        WhatsApp Customer
                    </button>
                </div>
            `;

            const content = $("#tcContent");
            content.scrollTop = content.scrollHeight;

        } catch (error) {
            console.error(error);
            $("#tcContent").innerHTML = `
                <div class="tc-empty">
                    Could not load messages: ${escapeHTML(error.message)}
                </div>
            `;
        }
    }

    async function sendMessage() {
        if (!selectedInquiry || !currentUser) return;

        const input = $("#tcMessageText");
        const message = input?.value.trim();

        if (!message) {
            showToast("Write a message first.", true);
            return;
        }

        const button = $("#tcSendMessage");
        button.disabled = true;
        button.textContent = "Sending...";

        try {
            const { error } = await client
                .from("marketplace_messages")
                .insert({
                    inquiry_id: selectedInquiry.id,
                    sender_id: currentUser.id,
                    sender_type: "admin",
                    message
                });

            if (error) throw error;

            await client
                .from("marketplace_notifications")
                .insert({
                    user_id: selectedCustomer.user_id,
                    notification_type: "message",
                    title: "New message from TROVIA",
                    body: message.length > 140
                        ? message.slice(0, 137) + "..."
                        : message,
                    link: "customer-dashboard.html"
                });

            showToast("Reply sent successfully.");
            await openConversation(selectedInquiry);

        } catch (error) {
            console.error(error);
            showToast(error.message || "Could not send reply.", true);
            button.disabled = false;
            button.textContent = "Send";
        }
    }

    function renderNotificationForm() {
        $("#tcComposeArea").innerHTML = `
            <div class="tc-notify">
                <input id="tcNotificationTitle"
                    placeholder="Notification title">
                <input id="tcNotificationBody"
                    placeholder="Notification message">
                <button class="tc-action" id="tcSendNotification">
                    Send notification
                </button>
            </div>
        `;
    }

    async function sendNotification() {
        if (!selectedCustomer) return;

        const title = $("#tcNotificationTitle")?.value.trim();
        const body = $("#tcNotificationBody")?.value.trim();

        if (!title || !body) {
            showToast("Enter both a title and message.", true);
            return;
        }

        const button = $("#tcSendNotification");
        button.disabled = true;
        button.textContent = "Sending...";

        try {
            const { error } = await client
                .from("marketplace_notifications")
                .insert({
                    user_id: selectedCustomer.user_id,
                    notification_type: "admin",
                    title,
                    body,
                    link: "customer-dashboard.html"
                });

            if (error) throw error;

            showToast("Customer notification sent.");
            $("#tcNotificationTitle").value = "";
            $("#tcNotificationBody").value = "";

        } catch (error) {
            console.error(error);
            showToast(error.message || "Notification failed.", true);
        } finally {
            button.disabled = false;
            button.textContent = "Send notification";
        }
    }

    function openCustomerWhatsApp() {
        if (!selectedCustomer) return;

        const phone = normalizeKenyanPhone(
            selectedCustomer.whatsapp_number ||
            selectedInquiry?.customer_phone
        );

        if (!phone) {
            showToast("No valid WhatsApp number is available.", true);
            return;
        }

        window.open(
            `https://wa.me/${phone}`,
            "_blank",
            "noopener,noreferrer"
        );
    }

    async function initialize() {
        try {
            if (!window.supabase?.createClient) {
                throw new Error("Supabase library was not found on this page.");
            }

            client = window.supabase.createClient(
                SUPABASE_URL,
                SUPABASE_KEY
            );

            await verifyAdmin();

            addStyles();
            createPanel();

            console.log("TROVIA Communications initialized.");

        } catch (error) {
            console.error("TROVIA Communications:", error);
            // The existing admin portal remains available.
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }
})();
