console.log('файл script.js підключено')

const API_BASE_URL = 'https://openlibrary.org/search.json';
const RESULTS_LIMIT = 10;

let books = [];

const booksContainer = document.querySelector('#books-list');
const loadingStatus = document.querySelector('#loading-status');
const errorMessage = document.querySelector('#error-message');
const searchForm = document.querySelector('#search-form');
const searchInput = document.querySelector('#search-input');
const searchBtn = document.querySelector('#search-btn');
const refreshBtn = document.querySelector('#refresh-btn');

// Функція рендеру, проходить масив даних
function renderBooks(booklist) {
    booksContainer.innerHTML = '';
    booklist.forEach(book => {
        const card = document.createElement('article');
        card.classList.add('book-card');

        card.dataset.pages = book.pages;
        if (book.status !== 'done') {
            card.classList.add('unread');
        }

        const cover = document.createElement('div');
        cover.classList.add('book-cover');
        cover.textContent = 'Обкладинка';

        const info = document.createElement('div');
        info.classList.add('book-info');

        const title = document.createElement('h3');
        title.textContent = book.title;

        const author = document.createElement('p');
        const authorLabel = document.createElement('strong');
        authorLabel.textContent = 'Автор: ';
        author.append(authorLabel, book.author);

        const year = document.createElement('p');
        const yearLabel = document.createElement('strong');
        yearLabel.textContent = 'Рік видання: ';
        year.append(yearLabel, book.year);

        const status = document.createElement('p');
        const statusLabel = document.createElement('strong');
        statusLabel.textContent = 'Статус: ';

        const statusSelect = document.createElement('select');
        statusSelect.classList.add('status-badge', `status-${book.status}`);

        const statusOptions = [
            { value: 'none', label: 'Не визначено' },
            { value: 'done', label: 'Прочитано' },
            { value: 'reading', label: 'Читаю' },
            { value: 'planning', label: 'В планах' }
        ];

        statusOptions.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.label;
            statusSelect.append(option);
        });

        statusSelect.value = book.status;
        statusSelect.addEventListener('change', (event) => {
            book.status = event.target.value;
            renderBooks(books);
        });

        status.append(statusLabel, statusSelect);

        // Складаємо повну інформаційну картку
        info.append(title, author, year, status);
        card.append(cover, info);

        booksContainer.append(card);
    });

    // Динамічно обраховуємо статистику читання
    const doneCount = booklist.filter(book => book.status === 'done').length;
    const readingCount = booklist.filter(book => book.status === 'reading').length;
    const planningCount = booklist.filter(book => book.status === 'planning').length;

    const booksCountElement = document.querySelector('#books-count');
    if (booksCountElement) {
        booksCountElement.textContent = `Загалом книг у списку: ${booklist.length}`;
    }

    const statDone = document.querySelector('#stat-done');
    if (statDone) statDone.textContent = `Прочитано: ${doneCount}`;

    const statReading = document.querySelector('#stat-reading');
    if (statReading) statReading.textContent = `В процесі: ${readingCount}`;

    const statPlanning = document.querySelector('#stat-planning');
    if (statPlanning) statPlanning.textContent = `В планах: ${planningCount}`;
}

function setLoadingState(isLoading) {
    loadingStatus.hidden = !isLoading;
    searchBtn.disabled = isLoading;
    refreshBtn.disabled = isLoading;
}

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.hidden = false;
}

function clearError() {
    errorMessage.textContent = '';
    errorMessage.hidden = true;
}
// Завантаження списку книг із Open Library Search API (https://openlibrary.org/search.json)
async function loadBooks(query) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
        showError('Введіть назву книги для пошуку.');
        return;
    }

    clearError();
    setLoadingState(true);

    try {
        const url = `${API_BASE_URL}?q=${encodeURIComponent(trimmedQuery)}&limit=${RESULTS_LIMIT}`;
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(`Сервер відповів кодом помилки: ${response.status}`);
        }

        const data = await response.json();
        console.log('Отримано дані від Open Library API:', data);
        if (!data.docs || data.docs.length === 0) {
            books = [];
            renderBooks(books);
            showError('За запитом нічого не знайдено');
            return;
        }

        books = data.docs.map(item => ({
            title: item.title || 'Без назви',
            author: Array.isArray(item.author_name) && item.author_name.length > 0
                ? item.author_name.join(', ')
                : 'Невідомий автор',
            year: item.first_publish_year || 'Невідомо',
            pages: item.number_of_pages_median || 0,
            status: 'none'
        }));

        renderBooks(books);
    } catch (error) {
        showError('Не вдалося завантажити книги. Перевірте підключення до інтернету та натисніть «Оновити».');
        console.error('Помилка під час запиту до Open Library API:', error);
    } finally {
        setLoadingState(false);
    }
}

searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loadBooks(searchInput.value);
});

refreshBtn.addEventListener('click', () => {
    loadBooks(searchInput.value);
});

const form = document.querySelector('#new-book-form');
const authorInput = document.querySelector('#book-author');
authorInput.addEventListener('input', () => {
    if (/\d/.test(authorInput.value)){
        authorInput.setCustomValidity('Ім\ʼя автора не може містити цифри!');
    } else {
        authorInput.setCustomValidity('');
    }
});

form.addEventListener('submit', (event) => {
    event.preventDefault();
    const titleInput = document.querySelector('#book-title').value.trim();
    const authorInputValue = authorInput.value.trim();
    const pagesInput = Number(document.querySelector('#book-pages').value);
    const statusInput = document.querySelector('#book-status').value;

    const newBook = {
        title: titleInput,
        author: authorInputValue,
        year: 'Не вказано',
        pages: pagesInput,
        status: statusInput
    };
    clearError();
    books.unshift(newBook);
    renderBooks(books);
    form.reset();
});

loadBooks(searchInput.value);