const byId = id => document.getElementById(id);
const login = byId("login");
const dashboard = byId("dashboard");
const editor = byId("book");
const status = byId("status");
const ownerTools = byId("owner-tools");
const newStaff = byId("new-staff");
let editing;

function resetEditor() {
    editing = undefined;
    editor.reset();
    byId("book-heading").textContent = "Add a book";
    byId("cancel").hidden = true;
}

function signedOut() {
    dashboard.hidden = true;
    login.hidden = false;
    byId("members").replaceChildren();
    byId("books").replaceChildren();
    byId("staff").replaceChildren();
    byId("audit").replaceChildren();
    byId("staff-identity").textContent = "";
    ownerTools.hidden = true;
    newStaff.reset();
    resetEditor();
}

async function request(path, method = "GET", body) {
    const response = await fetch("/admin/" + path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined
    });
    if (response.status === 401) signedOut();
    if (response.status === 204) return;
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
}

function editBook(book) {
    editing = book.id;
    for (const field of ["title", "author", "category"]) {
        editor.elements[field].value = book[field] ?? "";
    }
    editor.elements.available.checked = book.available;
    byId("book-heading").textContent = "Edit book";
    byId("cancel").hidden = false;
    editor.elements.title.focus();
}

async function loadList(type, before) {
    const data = await request(type + (before ? "?before=" + encodeURIComponent(before) : ""));
    const table = byId(type);
    if (!before) table.replaceChildren();
    for (const item of data.items) {
        const row = table.insertRow();
        let values;
        switch (type) {
            case "books":
                values = [item.title, item.author, item.category, item.available ? "Yes" : "No"];
                break;
            case "members":
                values = [item.full_name, item.mobile, item.village, item.occupation, new Date(item.created_at).toLocaleDateString()];
                break;
            case "staff":
                values = [item.username, item.is_owner ? "Owner" : "Staff", item.revoked_at ? "Revoked" : "Active"];
                break;
            case "audit":
                values = [new Date(item.created_at).toLocaleString(), item.username, item.action,
                    describeBook(item.before_book), describeBook(item.after_book)];
                break;
        }
        for (const value of values) row.insertCell().textContent = value ?? "";
        if (type === "books") {
            const button = document.createElement("button");
            button.textContent = "Edit";
            button.setAttribute("aria-label", "Edit " + item.title);
            button.onclick = () => editBook(item);
            row.insertCell().append(button);
        }
        if (type === "staff") {
            const cell = row.insertCell();
            if (!item.is_owner && !item.revoked_at) {
                const button = document.createElement("button");
                button.textContent = "Revoke access";
                button.setAttribute("aria-label", "Revoke access for " + item.username);
                button.onclick = () => {
                    if (!window.confirm("Revoke access for " + item.username + "?")) return;
                    run(button, async () => {
                        await request("staff/" + item.id + "/revoke", "POST");
                        await loadList("staff");
                        status.textContent = "Staff access revoked.";
                    });
                };
                cell.append(button);
            }
        }
    }
    const more = byId(type + "-more");
    more.hidden = !data.next;
    more.onclick = () => run(more, () => loadList(type, data.next));
}

function describeBook(book) {
    if (!book) return "—";
    return [book.title, book.author || "No author", book.category, book.available ? "Available" : "Unavailable"].join(" · ");
}

async function openDashboard() {
    const staff = await request("session");
    const lists = [loadList("books"), loadList("members")];
    if (staff.is_owner) lists.push(loadList("staff"), loadList("audit"));
    await Promise.all(lists);
    byId("staff-identity").textContent = "Signed in as " + staff.username;
    ownerTools.hidden = !staff.is_owner;
    login.hidden = true;
    dashboard.hidden = false;
}

async function run(button, action) {
    button.disabled = true;
    status.textContent = "";
    try {
        await action();
    } catch (error) {
        status.textContent = error.message || "The request failed.";
    } finally {
        button.disabled = false;
    }
}

login.onsubmit = event => {
    event.preventDefault();
    const username = login.elements.username.value;
    const password = login.elements.password.value;
    login.reset();
    run(event.submitter, async () => {
        await request("session", "POST", { username, password });
        await openDashboard();
    });
};

editor.onsubmit = event => {
    event.preventDefault();
    const fields = new FormData(editor);
    run(event.submitter, async () => {
        await request(editing ? "books/" + editing : "books", editing ? "PUT" : "POST", {
            title: fields.get("title"), author: fields.get("author"), category: fields.get("category"),
            available: editor.elements.available.checked
        });
        resetEditor();
        status.textContent = "Book saved.";
        await loadList("books");
        if (!ownerTools.hidden) await loadList("audit");
    });
};

newStaff.onsubmit = event => {
    event.preventDefault();
    const username = newStaff.elements.username.value;
    const password = newStaff.elements.password.value;
    newStaff.reset();
    run(event.submitter, async () => {
        await request("staff", "POST", { username, password });
        await loadList("staff");
        status.textContent = "Staff account created.";
    });
};

byId("cancel").onclick = resetEditor;
byId("logout").onclick = event => run(event.currentTarget, async () => {
    await request("session", "DELETE");
    signedOut();
});
login.querySelector('button[type="submit"]').disabled = false;
newStaff.querySelector('button[type="submit"]').disabled = false;
openDashboard().catch(() => {});
