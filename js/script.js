// Set this to the deployed API origin when the site and API are hosted separately.
const API_BASE_URL = window.LIBRARY_API_BASE_URL || "http://localhost:3000";

const bookSearch = document.getElementById("bookSearch");
const categoryFilter = document.getElementById("categoryFilter");
const searchButton = document.getElementById("searchButton");
const bookCards = document.querySelectorAll(".book-card");
const searchMessage = document.getElementById("searchMessage");
const bookResults = document.getElementById("bookResults");

async function filterBooks() {
    const searchValue = bookSearch.value.trim();
    const selectedCategory = categoryFilter.value;

    bookCards.forEach((card) => {
        card.hidden = selectedCategory !== "all" &&
            card.dataset.category !== selectedCategory;
    });
    bookResults.replaceChildren();
    searchMessage.textContent = "Loading books…";

    const params = new URLSearchParams();
    if (searchValue) params.set("search", searchValue);
    if (selectedCategory !== "all") params.set("category", selectedCategory);

    try {
        const response = await fetch(`${API_BASE_URL}/api/books?${params}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load books.");

        if (data.books.length === 0) {
            searchMessage.textContent = searchValue
                ? "No matching books found."
                : "No individual book titles have been added yet.";
            return;
        }

        searchMessage.textContent = `${data.books.length} book(s) found.`;
        data.books.forEach((book) => {
            const item = document.createElement("li");
            item.textContent = book.author
                ? `${book.title} — ${book.author}`
                : book.title;
            bookResults.appendChild(item);
        });
    } catch (error) {
        searchMessage.textContent =
            "Could not connect to the library. Please try again later.";
        console.error("Book search failed:", error);
    }
}

searchButton.addEventListener("click", filterBooks);
bookSearch.addEventListener("input", filterBooks);
categoryFilter.addEventListener("change", filterBooks);
filterBooks();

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
    } catch (error) {
        formMessage.textContent =
            "Could not connect to the library. Please try again later.";
        formMessage.style.color = "#a00000";
        console.error("Membership submission failed:", error);
    } finally {
        submitButton.disabled = false;
    }
});
