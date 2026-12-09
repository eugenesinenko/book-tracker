// Обранo фреймворк Vue 3 завдяки простому декларативному шаблону v-for та вбудованій реактивності стану без ручного керування DOM

const API_BASE_URL = 'https://openlibrary.org/search.json';
const RESULTS_LIMIT = 10;

// Ключі для localStorage та параметри бази IndexedDB
const LS_BOOKS_KEY = 'bookTracker_books';
const LS_MIGRATED_KEY = 'bookTracker_migrated';
const DB_NAME = 'BookTrackerDB';
const DB_VERSION = 1;
const STORE_NAME = 'books';

// Збереження масиву книг у localStorage у форматі JSON
function saveToLocalStorage(items) {
    localStorage.setItem(LS_BOOKS_KEY, JSON.stringify(items));
}

// Зчитування масиву книг із localStorage із захистом від пошкодженого JSON
function loadFromLocalStorage() {
    try {
        const raw = localStorage.getItem(LS_BOOKS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (error) {
        console.error('Пошкоджені дані в localStorage:', error);
        return [];
    }
}

// Відкриття асинхронної бази даних IndexedDB та створення object store "books" при першому запуску
function openDB() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error('Браузер не підтримує IndexedDB.'));
            return;
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Додавання або перезапис книги в IndexedDB через транзакцію readwrite
async function addItem(book) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({ ...book });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// Оновлення наявної книги в IndexedDB за її унікальним id
async function updateItem(book) {
    return addItem(book);
}

// Отримання всіх збережених книг із IndexedDB через транзакцію readonly
async function getAllItems() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Видалення книги з IndexedDB за ключем id
async function deleteItem(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// Компонент картки збереженої книги: використовується і в списку, і на сторінці деталей /books/:id
const BookRow = {
    props: ['id', 'title', 'author', 'year', 'pages', 'currentPage', 'status', 'rating', 'isDetail'],
    emits: ['toggle-status', 'update-rating', 'update-progress', 'delete-book'],
    computed: {
        detailUrl() {
            return '/books/' + encodeURIComponent(this.id);
        },
        statusLabel() {
            const labels = {
                none: 'Не визначено',
                planning: 'В планах',
                reading: 'Читаю',
                done: 'Прочитано'
            };
            return labels[this.status] || 'Не визначено';
        },
        totalPagesSafe() {
            return Math.max(Number(this.pages) || 0, 0);
        },
        currentPageSafe() {
            const current = Math.max(Number(this.currentPage) || 0, 0);
            return this.totalPagesSafe > 0 ? Math.min(current, this.totalPagesSafe) : current;
        },
        progressPercent() {
            if (this.totalPagesSafe <= 0) return 0;
            return Math.min(100, Math.round((this.currentPageSafe / this.totalPagesSafe) * 100));
        }
    },
    methods: {
        onCurrentPageChange(event) {
            this.$emit('update-progress', {
                id: this.id,
                currentPage: Number(event.target.value),
                pages: this.totalPagesSafe
            });
        },
        onTotalPagesChange(event) {
            this.$emit('update-progress', {
                id: this.id,
                currentPage: this.currentPageSafe,
                pages: Number(event.target.value)
            });
        }
    },
    template: `
        <article class="book-card" :class="{ unread: status !== 'done', 'detail-card': isDetail }" :data-pages="totalPagesSafe">
            <div class="book-cover">Обкладинка</div>
            <div class="book-info">
                <h3>
                    <a v-if="!isDetail" :href="detailUrl" data-link class="book-title-link">{{ title }}</a>
                    <span v-else>{{ title }}</span>
                </h3>
                <p><strong>Автор: </strong>{{ author }}</p>
                <p><strong>Рік видання: </strong>{{ year }}</p>
                <p v-if="isDetail"><strong>Ідентифікатор запису: </strong>{{ id }}</p>
                <p>
                    <strong>Статус: </strong>
                    <button
                        type="button"
                        class="status-badge"
                        :class="'status-' + status"
                        @click="$emit('toggle-status', id)"
                        title="Натисніть, щоб змінити статус книги по колу"
                    >
                        {{ statusLabel }}
                    </button>
                </p>
                <p>
                    <strong>Оцінка: </strong>
                    <select
                        class="rating-select"
                        :value="status === 'planning' || status === 'none' ? 0 : (rating || 0)"
                        :disabled="status === 'planning' || status === 'none'"
                        @change="$emit('update-rating', { id, rating: Number($event.target.value) })"
                        aria-label="Оцінка книги"
                    >
                        <option :value="0">Без оцінки</option>
                        <option :value="5">5 - Чудово</option>
                        <option :value="4">4</option>
                        <option :value="3">3</option>
                        <option :value="2">2</option>
                        <option :value="1">1 - Погано</option>
                    </select>
                </p>

                <div class="reading-progress">
                    <div class="progress-label">
                        Сторінка {{ currentPageSafe }} із {{ totalPagesSafe }} ({{ progressPercent }}%)
                    </div>
                    <div class="progress-track">
                        <div
                            class="progress-fill"
                            :class="{ 'is-complete': progressPercent === 100 && totalPagesSafe > 0 }"
                            :style="{ width: progressPercent + '%' }"
                        ></div>
                    </div>
                    <div class="progress-inputs">
                        <input
                            type="number"
                            class="progress-input"
                            min="0"
                            :max="totalPagesSafe > 0 ? totalPagesSafe : null"
                            :value="currentPageSafe"
                            @change="onCurrentPageChange"
                            title="Поточна прочитана сторінка"
                            aria-label="Поточна сторінка"
                        >
                        <span>із</span>
                        <input
                            type="number"
                            class="progress-input"
                            min="0"
                            :value="totalPagesSafe"
                            @change="onTotalPagesChange"
                            title="Загальна кількість сторінок"
                            aria-label="Загальна кількість сторінок"
                        >
                    </div>
                </div>

                <div class="card-actions">
                    <a v-if="!isDetail" :href="detailUrl" data-link class="details-link">Детальніше</a>
                    <button
                        type="button"
                        class="delete-btn"
                        @click="$emit('delete-book', id)"
                    >
                        Видалити
                    </button>
                </div>
            </div>
        </article>
    `
};

// Таблиця маршрутів SPA: список усіх книг, фільтр за статусом та сторінка деталей книги
const routes = [
    { path: '/', view: (app) => app.renderHome() },
    { path: '/status/:status', view: (app, params) => app.renderStatus(params) },
    { path: '/books/:id', view: (app, params) => app.renderBookDetail(params) }
];

// Кореневий застосунок Vue 3 із клієнтською маршрутизацією History API та збереженням в IndexedDB
Vue.createApp({
    components: {
        BookRow
    },
    data() {
        return {
            currentView: 'home',
            selectedBookId: null,
            books: [],
            searchResults: [],
            statusFilter: 'all',
            searchQuery: 'Тарас Шевченко',
            isLoading: false,
            errorMessage: '',
            dbErrorMessage: '',
            newBook: {
                title: '',
                author: '',
                pages: '',
                status: 'done',
                rating: 0
            }
        };
    },
    computed: {
        libraryHeading() {
            const titles = {
                all: 'Моя бібліотека',
                done: 'Моя бібліотека: Прочитано',
                reading: 'Моя бібліотека: Читаю',
                planning: 'Моя бібліотека: В планах'
            };
            return titles[this.statusFilter] || 'Моя бібліотека';
        },
        selectedBook() {
            if (!this.selectedBookId) return null;
            return this.books.find(book => String(book.id) === String(this.selectedBookId)) || null;
        },
        filteredBooks() {
            if (this.statusFilter === 'all') {
                return this.books;
            }
            return this.books.filter(book => book.status === this.statusFilter);
        },
        doneCount() {
            return this.books.filter(book => book.status === 'done').length;
        },
        readingCount() {
            return this.books.filter(book => book.status === 'reading').length;
        },
        planningCount() {
            return this.books.filter(book => book.status === 'planning').length;
        },
        totalPagesRead() {
            return this.books.reduce((sum, book) => {
                const total = Math.max(Number(book.pages) || 0, 0);
                const current = book.currentPage !== undefined
                    ? Math.max(Number(book.currentPage) || 0, 0)
                    : (book.status === 'done' ? total : 0);
                return sum + (total > 0 ? Math.min(current, total) : current);
            }, 0);
        }
    },
    methods: {
        // Нормалізація початкового шляху, якщо сторінку відкрито як /index.html
        normalizePath(rawPath) {
            if (!rawPath || rawPath === '/index.html') {
                return '/';
            }
            return rawPath;
        },
        // Зіставлення поточного шляху з таблицею маршрутів та витягування параметрів (:id, :status)
        matchRoute(path) {
            const cleanPath = this.normalizePath(path);
            const pathParts = cleanPath.split('/').filter(Boolean);

            for (const route of routes) {
                const routeParts = route.path.split('/').filter(Boolean);
                if (routeParts.length !== pathParts.length) continue;

                const params = {};
                const isMatch = routeParts.every((part, i) => {
                    if (part.startsWith(':')) {
                        params[part.slice(1)] = decodeURIComponent(pathParts[i]);
                        return true;
                    }
                    return part === pathParts[i];
                });

                if (isMatch) {
                    return { view: route.view, params };
                }
            }
            return null;
        },
        // View-функція головної сторінки (/)
        renderHome() {
            this.currentView = 'home';
            this.statusFilter = 'all';
            this.selectedBookId = null;
        },
        // View-функція фільтрації за статусом (/status/:status)
        renderStatus(params) {
            const allowedStatuses = ['done', 'reading', 'planning'];
            if (!allowedStatuses.includes(params.status)) {
                this.renderNotFound();
                return;
            }
            this.currentView = 'status';
            this.statusFilter = params.status;
            this.selectedBookId = null;
        },
        // View-функція сторінки деталей книги (/books/:id)
        renderBookDetail(params) {
            this.currentView = 'book-detail';
            this.selectedBookId = params.id;
        },
        // View-функція для неіснуючих маршрутів (404)
        renderNotFound() {
            this.currentView = 'not-found';
            this.selectedBookId = null;
        },
        // Визначення маршруту за шляхом та рендер відповідного екрана
        renderRoute(rawPath) {
            const matched = this.matchRoute(rawPath);
            if (!matched) {
                this.renderNotFound();
                return;
            }
            matched.view(this, matched.params);
        },
        // Перехід на новий маршрут без перезавантаження сторінки через History API
        navigate(path) {
            if (window.location.pathname !== path) {
                history.pushState(null, '', path);
            }
            this.renderRoute(path);
        },
        // Видалення книги зі сторінки деталей із поверненням на головну
        async deleteBookAndGoHome(id) {
            await this.deleteBook(id);
            this.navigate('/');
        },

        // Ініціалізація сховища: одноразова міграція з localStorage у IndexedDB та завантаження книг
        async initStorage() {
            try {
                let storedBooks = await getAllItems();
                const isMigrated = localStorage.getItem(LS_MIGRATED_KEY) === 'true';

                if (storedBooks.length === 0 && !isMigrated) {
                    const legacyBooks = loadFromLocalStorage();
                    if (legacyBooks.length > 0) {
                        for (const item of legacyBooks) {
                            await addItem(item);
                        }
                        storedBooks = await getAllItems();
                        localStorage.setItem(LS_MIGRATED_KEY, 'true');
                    }
                }
                storedBooks = storedBooks.map(book => ({
                    ...book,
                    currentPage: book.currentPage !== undefined
                        ? book.currentPage
                        : (book.status === 'done' ? (Number(book.pages) || 0) : 0)
                }));

                this.books = storedBooks;
                saveToLocalStorage(this.books);
                this.dbErrorMessage = '';
            } catch (error) {
                console.error('Помилка роботи з IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося відкрити локальну базу даних IndexedDB (можливо, увімкнено приватний режим). Дані завантажено з резервної копії localStorage.';
                this.books = loadFromLocalStorage();
            }
        },
        // Завантаження списку книг із Open Library Search API (https://openlibrary.org/search.json)
        async loadBooks(query) {
            const trimmedQuery = query.trim();
            if (!trimmedQuery) {
                this.errorMessage = 'Введіть назву книги для пошуку.';
                return;
            }

            this.errorMessage = '';
            this.isLoading = true;

            try {
                const fields = 'key,title,author_name,first_publish_year,number_of_pages_median';
                const url = `${API_BASE_URL}?q=${encodeURIComponent(trimmedQuery)}&limit=${RESULTS_LIMIT}&fields=${fields}`;
                const response = await fetch(url);

                if (!response.ok) {
                    throw new Error(`Сервер відповів кодом помилки: ${response.status}`);
                }

                const data = await response.json();
                console.log('Отримано дані від Open Library API:', data);

                if (!data.docs || data.docs.length === 0) {
                    this.searchResults = [];
                    this.errorMessage = 'За запитом нічого не знайдено';
                    return;
                }

                this.searchResults = data.docs.map((item, index) => ({
                    id: String(item.key || `${Date.now()}-${index}`),
                    title: item.title || 'Без назви',
                    author: Array.isArray(item.author_name) && item.author_name.length > 0
                        ? item.author_name.join(', ')
                        : 'Невідомий автор',
                    year: item.first_publish_year || 'Невідомо',
                    pages: item.number_of_pages_median || 0,
                    currentPage: 0,
                    status: 'planning',
                    rating: 0
                }));
            } catch (error) {
                this.errorMessage = 'Не вдалося завантажити книги. Перевірте підключення до інтернету та натисніть «Оновити».';
                console.error('Помилка під час запиту до Open Library API:', error);
            } finally {
                this.isLoading = false;
            }
        },
        isBookSaved(id) {
            return this.books.some(book => book.id === id);
        },
        // Збереження знайденої в API книги до власної бібліотеки в IndexedDB
        async saveFromSearch(item) {
            try {
                await addItem(item);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Не вдалося зберегти книгу в IndexedDB:', error);
                this.dbErrorMessage = 'Помилка збереження книги у локальну базу даних.';
            }
        },
        // Циклічне перемикання статусу книги та синхронізація прогресу читання в IndexedDB
        async toggleStatus(id) {
            const book = this.books.find(item => item.id === id);
            if (!book) return;

            const order = ['none', 'planning', 'reading', 'done'];
            const nextIndex = (order.indexOf(book.status) + 1) % order.length;
            const nextStatus = order[nextIndex];
            const totalPages = Math.max(Number(book.pages) || 0, 0);

            let nextCurrentPage = Number(book.currentPage) || 0;
            let nextRating = Number(book.rating) || 0;
            if (nextStatus === 'done' && totalPages > 0) {
                nextCurrentPage = totalPages;
            } else if (nextStatus === 'planning' || nextStatus === 'none') {
                nextCurrentPage = 0;
                nextRating = 0;
            }

            const updatedBook = {
                ...book,
                status: nextStatus,
                currentPage: nextCurrentPage,
                rating: nextRating
            };

            try {
                await updateItem(updatedBook);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка оновлення статусу в IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося оновити статус книги в базі даних.';
            }
        },
// Оновлення поточної та загальної кількості сторінок із плавною CSS-анімацією прогрес-бару
        async updateProgress({ id, currentPage, pages }) {
            const book = this.books.find(item => item.id === id);
            if (!book) return;

            const validTotal = Math.max(Number(pages) || 0, 0);
            let validCurrent = Math.max(Number(currentPage) || 0, 0);
            if (validTotal > 0 && validCurrent > validTotal) {
                validCurrent = validTotal;
            }

            let nextStatus = book.status;
            if (validTotal > 0 && validCurrent === validTotal) {
                nextStatus = 'done';
            } else if (book.status === 'done') {
                nextStatus = 'reading';
            } else if (validCurrent > 0 && (book.status === 'planning' || book.status === 'none')) {
                nextStatus = 'reading';
            }

            const updatedBook = {
                ...book,
                pages: validTotal,
                currentPage: validCurrent,
                status: nextStatus
            };

            try {
                await updateItem(updatedBook);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка оновлення прогресу в IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося зберегти прогрес читання в базі даних.';
            }
        },
        // Оновлення оцінки книги (rating) у IndexedDB через put
        async updateRating({ id, rating }) {
            const book = this.books.find(item => item.id === id);
            if (!book) return;

            const updatedBook = { ...book, rating };

            try {
                await updateItem(updatedBook);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка оновлення оцінки в IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося зберегти оцінку книги в базі даних.';
            }
        },
        // Видалення книги з IndexedDB та оновлення списку на екрані
        async deleteBook(id) {
            try {
                await deleteItem(id);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка видалення книги з IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося видалити книгу з бази даних.';
            }
        },
        validateAuthor(event) {
            if (/\d/.test(this.newBook.author)) {
                event.target.setCustomValidity("Ім'я автора не може містити цифри!");
            } else {
                event.target.setCustomValidity('');
            }
        },
        // Додавання власної книги через форму у IndexedDB та localStorage
        async addBook() {
            this.errorMessage = '';
            const totalPages = Number(this.newBook.pages) || 0;
            const createdBook = {
                id: String(Date.now()),
                title: this.newBook.title,
                author: this.newBook.author,
                year: 'Не вказано',
                pages: totalPages,
                currentPage: this.newBook.status === 'done' ? totalPages : 0,
                status: this.newBook.status,
                rating: this.newBook.status === 'planning' ? 0 : (Number(this.newBook.rating) || 0)
            };

            try {
                await addItem(createdBook);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка додавання книги в IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося зберегти нову книгу в IndexedDB.';
            }

            this.newBook.title = '';
            this.newBook.author = '';
            this.newBook.pages = '';
            this.newBook.status = 'done';
            this.newBook.rating = 0;
        }
    },
    async mounted() {
        await this.initStorage();
        this.renderRoute(window.location.pathname);

        window.addEventListener('popstate', () => {
            this.renderRoute(window.location.pathname);
        });

        document.addEventListener('click', (event) => {
            const link = event.target.closest('a[data-link]');
            if (!link) return;
            event.preventDefault();
            this.navigate(link.getAttribute('href'));
        });

        this.loadBooks(this.searchQuery);
    }
}).mount('#app');