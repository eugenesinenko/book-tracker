// Обранo фреймворк Vue 3 завдяки простому декларативному шаблону v-for та вбудованій реактивності стану без ручного керування DOM

const API_BASE_URL = 'https://openlibrary.org/search.json';
const RESULTS_LIMIT = 10;

/*
// Ручну функцію рендеру замінено декларативним Vue-компонентом BookRow:
function renderBooks(booklist) {
    booksContainer.innerHTML = '';
    booklist.forEach(book => { ... document.createElement('article') ... });
}
*/

// Компонент картки книги: отримує дані через props і повідомляє батьківський компонент про клік по статусу
const BookRow = {
    props: ['id', 'title', 'author', 'year', 'pages', 'status'],
    emits: ['toggle-status'],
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
                        title="Натисніть, щоб перемкнути статус"
                    >
                        {{ statusLabel }}
                    </button>
                </p>
            </div>
        </article>
    `
};

// Кореневий застосунок Vue 3 із реактивним станом
Vue.createApp({
    components: {
        BookRow
    },
    data() {
        return {
            books: [],
            searchQuery: 'Тарас Шевченко',
            isLoading: false,
            errorMessage: '',
            newBook: {
                title: '',
                author: '',
                pages: '',
                status: 'done'
            }
        };
    },
    computed: {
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
                    this.books = [];
                    this.errorMessage = 'За запитом нічого не знайдено';
                    return;
                }

                this.books = data.docs.map((item, index) => ({
                    id: item.key || `${Date.now()}-${index}`,
                    title: item.title || 'Без назви',
                    author: Array.isArray(item.author_name) && item.author_name.length > 0
                        ? item.author_name.join(', ')
                        : 'Невідомий автор',
                    year: item.first_publish_year || 'Невідомо',
                    pages: item.number_of_pages_median || 0,
                    status: 'none'
                }));
            } catch (error) {
                this.errorMessage = 'Не вдалося завантажити книги. Перевірте підключення до інтернету та натисніть «Оновити».';
                console.error('Помилка під час запиту до Open Library API:', error);
            } finally {
                this.isLoading = false;
            }
        },
        // Перемикання статусу книги
        toggleStatus(id) {
            const book = this.books.find(item => item.id === id);
            if (!book) return;
            const order = ['none', 'planning', 'reading', 'done'];
            const nextIndex = (order.indexOf(book.status) + 1) % order.length;
            book.status = order[nextIndex];
        },
        // Кастомна валідація поля автора
        validateAuthor(event) {
            if (/\d/.test(this.newBook.author)) {
                event.target.setCustomValidity("Ім'я автора не може містити цифри!");
            } else {
                event.target.setCustomValidity('');
            }
        },
        // Додавання власної книги у масив
        addBook() {
            this.errorMessage = '';
            this.books.unshift({
                id: Date.now(),
                title: this.newBook.title,
                author: this.newBook.author,
                year: 'Не вказано',
                pages: Number(this.newBook.pages),
                status: this.newBook.status
            });

            this.newBook.title = '';
            this.newBook.author = '';
            this.newBook.pages = '';
            this.newBook.status = 'done';
        }
    },
    mounted() {
        this.loadBooks(this.searchQuery);
    }
}).mount('#app');