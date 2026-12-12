
// =============================
// 1. Book Catalogue
// =============================

// Add actual library book titles here later.
//
// Example format:
// { title: "Book Name", category: "history" }

const books = [];


// =============================
// 2. Select HTML Elements
// =============================

const bookSearch = document.getElementById("bookSearch");

const categoryFilter = document.getElementById("categoryFilter");

const searchButton = document.getElementById("searchButton");

const bookCards = document.querySelectorAll(".book-card");

const searchMessage = document.getElementById("searchMessage");

const bookResults = document.getElementById("bookResults");


// =============================
// 3. Search and Filter Function
// =============================

function filterBooks() {

    const searchValue = bookSearch.value.trim().toLowerCase();

    const selectedCategory = categoryFilter.value;

    // Filter category cards

    bookCards.forEach(function (card) {

        const cardCategory = card.dataset.category;

        const matchesCategory =
            selectedCategory === "all" ||
            cardCategory === selectedCategory;

        card.hidden = !matchesCategory;

    });

    // Clear previous book results

    bookResults.replaceChildren();

    // Check whether book data is available

    if (books.length === 0) {

        if (searchValue !== "") {

            searchMessage.textContent =
                "Individual book titles will be added soon.";

        } else {

            searchMessage.textContent =
                "Explore our available book categories.";

        }

        return;
    }

    // Search by book name only

    const filteredBooks = books.filter(function (book) {

        const matchesName = book.title
            .toLowerCase()
            .includes(searchValue);

        const matchesCategory =
            selectedCategory === "all" ||
            book.category === selectedCategory;

        return matchesName && matchesCategory;

    });

    // Display matching books

    if (filteredBooks.length === 0) {

        searchMessage.textContent = "No matching books found.";

    } else {

        searchMessage.textContent =
            filteredBooks.length + " book(s) found.";

        filteredBooks.forEach(function (book) {

            const listItem = document.createElement("li");

            listItem.textContent = book.title;

            bookResults.appendChild(listItem);

        });
    }
}


// =============================
// 4. Event Listeners
// =============================

searchButton.addEventListener("click", filterBooks);

bookSearch.addEventListener("input", filterBooks);

categoryFilter.addEventListener("change", filterBooks);

filterBooks();


// =============================
// 5. Membership Form
// =============================

const membershipForm =
    document.getElementById("membershipForm");

const formMessage =
    document.getElementById("formMessage");

membershipForm.addEventListener("submit", function (event) {

    event.preventDefault();

    const fullName =
        document.getElementById("fullName").value.trim();

    const mobile =
        document.getElementById("mobile").value.trim();

    const village =
        document.getElementById("village").value.trim();

    if (fullName === "" || village === "") {

        formMessage.textContent =
            "Please enter all required details.";

        formMessage.style.color = "#a00000";

        return;
    }

    if (!/^[0-9]{10}$/.test(mobile)) {

        formMessage.textContent =
            "Please enter a valid 10-digit mobile number.";

        formMessage.style.color = "#a00000";

        return;
    }

    formMessage.textContent =
        "Thank you, " + fullName +
        "! Your form has been validated. " +
        "This is a demo; registration has not been saved.";

    formMessage.style.color = "#06351e";

    membershipForm.reset();

});
