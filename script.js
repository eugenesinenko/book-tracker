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

// Компонент картки збереженої книги: відображає дані, оцінку та кнопки зміни статусу й видалення
const BookRow = {
    props: ['id', 'title', 'author', 'year', 'pages', 'status', 'rating'],
    emits: ['toggle-status', 'update-rating', 'delete-book'],
    computed: {
        statusLabel() {
            const labels = {
                none: 'Не визначено',
                planning: 'В планах',
                reading: 'Читаю',
                done: 'Прочитано'
            };
            return labels[this.status] || 'Не визначено';
        }
    },
    template: `
        <article class="book-card" :class="{ unread: status !== 'done' }" :data-pages="pages">
            <div class="book-cover">Обкладинка</div>
            <div class="book-info">
                <h3>{{ title }}</h3>
                <p><strong>Автор: </strong>{{ author }}</p>
                <p><strong>Рік видання: </strong>{{ year }}</p>
                <p>
                    <strong>Статус: </strong>
                    <button
                        type="button"
                        class="status-badge"
                        :class="'status-' + status"
                        @click="$emit('toggle-status', id)"
                        title="Натисніть, щоб змінити статус книги"
                    >
                        {{ statusLabel }}
                    </button>
                </p>
                <p>
                    <strong>Оцінка: </strong>
                    <select
                        class="rating-select"
                        :value="rating || 0"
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
                <button
                    type="button"
                    class="delete-btn"
                    @click="$emit('delete-book', id)"
                >
                    Видалити
                </button>
            </div>
        </article>
    `
};

// Кореневий застосунок Vue 3 із збереженням стану в localStorage та IndexedDB
Vue.createApp({
    components: {
        BookRow
    },
    data() {
        return {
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
        }
    },
    methods: {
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
                const url = `${API_BASE_URL}?q=${encodeURIComponent(trimmedQuery)}&limit=${RESULTS_LIMIT}`;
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
        // Перемикання статусу книги та оновлення запису в IndexedDB через put
        async toggleStatus(id) {
            const book = this.books.find(item => item.id === id);
            if (!book) return;

            const order = ['none', 'planning', 'reading', 'done'];
            const nextIndex = (order.indexOf(book.status) + 1) % order.length;
            const updatedBook = { ...book, status: order[nextIndex] };

            try {
                await updateItem(updatedBook);
                this.books = await getAllItems();
                saveToLocalStorage(this.books);
            } catch (error) {
                console.error('Помилка оновлення статусу в IndexedDB:', error);
                this.dbErrorMessage = 'Не вдалося оновити статус книги в базі даних.';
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
            const createdBook = {
                id: String(Date.now()),
                title: this.newBook.title,
                author: this.newBook.author,
                year: 'Не вказано',
                pages: Number(this.newBook.pages),
                status: this.newBook.status,
                rating: Number(this.newBook.rating) || 0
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
        this.loadBooks(this.searchQuery);
    }
}).mount('#app');