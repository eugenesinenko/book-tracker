const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

// Локальний каталог книг для ендпоінтів /api/books та /api/books/:id
const booksCatalog = [
    {
        id: '101',
        title: 'Кобзар',
        author: 'Тарас Шевченко',
        year: 1840,
        pages: 431,
        status: 'planning',
        rating: 0
    },
    {
        id: '102',
        title: 'Гайдамаки',
        author: 'Тарас Шевченко',
        year: 1841,
        pages: 112,
        status: 'planning',
        rating: 0
    },
    {
        id: '103',
        title: 'Катерина',
        author: 'Тарас Шевченко',
        year: 1838,
        pages: 64,
        status: 'planning',
        rating: 0
    },
    {
        id: '104',
        title: 'Тіні забутих предків',
        author: 'Михайло Коцюбинський',
        year: 1911,
        pages: 168,
        status: 'planning',
        rating: 0
    },
    {
        id: '105',
        title: 'Лісова пісня',
        author: 'Леся Українка',
        year: 1911,
        pages: 144,
        status: 'planning',
        rating: 0
    },
    {
        id: '106',
        title: 'Захар Беркут',
        author: 'Іван Франко',
        year: 1883,
        pages: 240,
        status: 'planning',
        rating: 0
    },
    {
        id: '107',
        title: 'Місто',
        author: 'Валерʼян Підмогильний',
        year: 1928,
        pages: 320,
        status: 'planning',
        rating: 0
    },
    {
        id: '108',
        title: 'Тигролови',
        author: 'Іван Багряний',
        year: 1944,
        pages: 288,
        status: 'planning',
        rating: 0
    }
];

// Роздача статичних файлів клієнтської частини (index.html, css/style.css, script.js)
app.use(express.static(__dirname));

// Ендпоінт списку: повертає весь локальний каталог книг у форматі JSON
app.get('/api/books', (req, res) => {
    res.json(booksCatalog);
});

// Ендпоінт деталей: повертає одну книгу за її id або статус 404, якщо запис відсутній
app.get('/api/books/:id', (req, res) => {
    const book = booksCatalog.find(item => String(item.id) === req.params.id);
    if (!book) {
        return res.status(404).json({ error: 'Книгу з таким id не знайдено' });
    }
    res.json(book);
});

// Обробка неіснуючих API-маршрутів (404 JSON) та SPA-навігації для браузера
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API-маршрут не знайдено' });
    }
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Сервер запущено на http://localhost:${PORT}`);
});