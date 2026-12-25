// Books data - single source of truth
// Status options: "Reading", "Finished", "Want to Read"
// The site lists only "Finished" books, most recently finished first.
const allBooks = [
    // Currently Reading
     
    {
        title: "El Mito de Sísifo",
        author: "Albert Camus",
        isbn: "9788420618418",
        status: "Reading",
        progress: 40,
        genre: "Philosophy",
        startDate: "2026-01-11",
        thoughts: "Camus el GOAT"
    },
    {
        title: "No Country for Old Men",
        author: "Cormac McCarthy",
        isbn: "9780375706677",
        status: "Reading",
        progress: 5,
        genre: "Literary Fiction",
        startDate: "2026-02-14",
        thoughts: "Elliott rec"
    },

    // Books I've Read (add your finished books here)
    {
        title: "Siddhartha",
        author: "Hermann Hesse",
        isbn: "9780976072645",
        status: "Finished",
        progress: 100,
        genre: "Literary Fiction",
        startDate: "2025-10-01",
        finishDate: "2025-12-06",
        thoughts: "Think. Wait. Fast."
    },
        {
        title: "Child of God",
        author: "Cormac McCarthy",
        isbn: "0679728740",
        status: "Finished",
        progress: 100,
        genre: "Literary Fiction",
        startDate: "2025-12-07",
        finishDate: "2026-01-06",
        thoughts: "Ed Gein vibes."
    },
    {
        title: "Norwegian Wood",
        author: "Haruki Murakami",
        isbn: "9780375704024",
        status: "Finished",
        progress: 100,
        genre: "Fiction",
        startDate: "2025-07-15",
        finishDate: "2025-08-20",
        thoughts: "Good read. Took me years to get around it."
    },
    {
        title: "The Pragmatic Programmer",
        author: "David Thomas, Andrew Hunt",
        isbn: "9780135957059",
        status: "Want to Read",
        progress: 0,
        genre: "Programming",
        thoughts: "Recommended at work."
    },
    {
        title: "The First Man",
        author: "Albert Camus",
        isbn: "9780679732730",
        status: "Finished",
        progress: 100,
        genre: "Literary Fiction",
        startDate: "2025-08-01",
        finishDate: "2025-09-25",
        thoughts: "One of my favorite philosophers. Unfinished work which made it more intriguing."
    }

];

document.getElementById('books-read').innerHTML = allBooks
    .filter(book => book.status === 'Finished')
    .sort((a, b) => b.finishDate.localeCompare(a.finishDate))
    .map(book => `<li><strong>${book.title}</strong><span>${book.author}</span></li>`)
    .join('');
