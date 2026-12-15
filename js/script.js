const apiSettings = document.querySelector('meta[name="library-api-base-url"]');
const configuredApiBaseUrl = window.LIBRARY_API_BASE_URL?.trim() ||
    apiSettings?.content.trim();
const isLocalFrontend = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
const defaultApiBaseUrl = isLocalFrontend
    ? "http://localhost:3000"
    : apiSettings?.dataset.productionUrl?.trim() || "";
const API_BASE_URL = (configuredApiBaseUrl || defaultApiBaseUrl).replace(/\/+$/, "");

const bookSearch = document.getElementById("bookSearch");
const categoryFilter = document.getElementById("categoryFilter");
const searchButton = document.getElementById("searchButton");
const searchMessage = document.getElementById("searchMessage");
const bookResults = document.getElementById("bookResults");

const viewAllBooks = document.getElementById("viewAllBooks");
const pagination = document.getElementById("pagination");
const prevPage = document.getElementById("prevPage");
const nextPage = document.getElementById("nextPage");
const pageInfo = document.getElementById("pageInfo");

let currentPage = 1;
let totalPages = 0;
let requestId = 0;

const categoryNames = {
    telangana: "Telangana Movement",
    history: "History",
    spiritual: "Spirituality",
    exams: "Government Exams",
    gk: "General Knowledge"
};

async function filterBooks(page = 1) {
    const activeRequest = ++requestId;

    currentPage = page;

    const searchValue = bookSearch.value.trim();
    const selectedCategory = categoryFilter.value;

    bookResults.replaceChildren();
    pagination.hidden = true;
    searchMessage.textContent = "Loading books...";

    const params = new URLSearchParams({
        search: searchValue,
        category: selectedCategory,
        page: String(currentPage)
    });

    try {
        const response = await fetch(
            `${API_BASE_URL}/api/books?${params}`
        );

        const data = await response.json();

        if (activeRequest !== requestId) return;

        if (!response.ok) {
            throw new Error(data.error);
        }

        totalPages = data.totalPages;

        if (data.books.length === 0) {
            searchMessage.textContent = "No matching books found.";
            return;
        }

        searchMessage.textContent =
            `${data.total} book(s) found.`;

        data.books.forEach((book) => {
            const item = document.createElement("li");
            item.className = "book-result-card";

            const title = document.createElement("h3");
            title.textContent = book.title;

            const author = document.createElement("p");
            author.textContent =
                `Author: ${book.author || "Unknown"}`;

            const category = document.createElement("p");
            category.textContent =
                `Category: ${categoryNames[book.category] || book.category}`;

            const status = document.createElement("span");

            status.className = book.available
                ? "book-status book-available"
                : "book-status book-unavailable";

            status.textContent = book.available
                ? "✓ Available in library"
                : "Currently unavailable";

            item.append(title, author, category, status);
            bookResults.appendChild(item);
        });

        pageInfo.textContent =
            `Page ${currentPage} of ${totalPages}`;

        pagination.hidden = totalPages <= 1;

        prevPage.disabled = currentPage <= 1;
        nextPage.disabled = currentPage >= totalPages;

    } catch {
        if (activeRequest !== requestId) return;

        searchMessage.textContent =
            "Could not load books. Please try again.";
    }
}

function clearResults() {
    requestId++;
    currentPage = 1;
    totalPages = 0;
    bookResults.replaceChildren();
    searchMessage.textContent = "";
    pagination.hidden = true;
}

searchButton.addEventListener("click", () => {
    filterBooks(1);
});

bookSearch.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        filterBooks(1);
    }
});

bookSearch.addEventListener("input", () => {
    if (bookSearch.value.trim() === "" &&
        categoryFilter.value === "all") {
        clearResults();
    } else {
        filterBooks(1);
    }
});

categoryFilter.addEventListener("change", () => {
    filterBooks(1);
});

viewAllBooks.addEventListener("click", () => {
    bookSearch.value = "";
    categoryFilter.value = "all";
    filterBooks(1);
});

prevPage.addEventListener("click", () => {
    if (currentPage > 1) {
        filterBooks(currentPage - 1);
    }
});

nextPage.addEventListener("click", () => {
    if (currentPage < totalPages) {
        filterBooks(currentPage + 1);
    }
});

clearResults();

const membershipForm = document.getElementById("membershipForm");
const formMessage = document.getElementById("formMessage");

membershipForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const submitButton = membershipForm.querySelector('button[type="submit"]');
    const payload = {
        fullName: document.getElementById("fullName").value.trim(),
        mobile: document.getElementById("mobile").value.trim(),
        village: document.getElementById("village").value.trim(),
        occupation: document.getElementById("occupation").value,
    };

    formMessage.textContent = "";
    submitButton.disabled = true;

    try {
        const response = await fetch(`${API_BASE_URL}/api/members`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const data = await response.json();

        if (!response.ok) {
            formMessage.textContent = data.error || "Registration could not be submitted.";
            formMessage.style.color = "#a00000";
            return;
        }

        formMessage.textContent = "Thank you! Your registration has been received.";
        formMessage.style.color = "#06351e";
        membershipForm.reset();
    } catch {
        formMessage.textContent =
            "Could not connect to the library. Please try again later.";
        formMessage.style.color = "#a00000";
    } finally {
        submitButton.disabled = false;
    }
});
