const byId = id => document.getElementById(id);
const login = byId("login");
const dashboard = byId("dashboard");
const editor = byId("book");
const status = byId("status");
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
        const values = type === "books"
            ? [item.title, item.author, item.category, item.available ? "Yes" : "No"]
            : [item.full_name, item.mobile, item.village, item.occupation, new Date(item.created_at).toLocaleDateString()];
        for (const value of values) row.insertCell().textContent = value ?? "";
        if (type === "books") {
            const button = document.createElement("button");
            button.textContent = "Edit";
            button.setAttribute("aria-label", "Edit " + item.title);
            button.onclick = () => editBook(item);
            row.insertCell().append(button);
        }
    }
    const more = byId(type + "-more");
    more.hidden = !data.next;
    more.onclick = () => run(more, () => loadList(type, data.next));
}

async function openDashboard() {
    await Promise.all([loadList("books"), loadList("members")]);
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
    const key = login.elements.key.value;
    login.reset();
    run(event.submitter, async () => {
        await request("session", "POST", { key });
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
    });
};

byId("cancel").onclick = resetEditor;
byId("logout").onclick = event => run(event.currentTarget, async () => {
    await request("session", "DELETE");
    signedOut();
});
openDashboard().catch(() => {});
