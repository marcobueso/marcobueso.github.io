// Songs I play on guitar. Add or remove songs here; the site lists them in this order.
const guitarSongs = [
    {
        title: "Stairway to Heaven",
        artist: "Led Zeppelin",
        album: "Led Zeppelin IV",
        status: "Learning", // Learning, Practicing, Mastered
        difficulty: "Advanced"
    },
    {
        title: "Wish You Were Here",
        artist: "Pink Floyd",
        album: "Wish You Were Here",
        status: "Practicing",
        difficulty: "Intermediate"
    },
    {
        title: "Mother",
        artist: "Pink Floyd",
        album: "The Wall",
        status: "Mastered",
        difficulty: "Intermediate"
    },
    {
        title: "Something in the Orange",
        artist: "Zach Bryan",
        album: "American Heartbreak",
        status: "Practicing",
        difficulty: "Beginner"
    },
    {
        title: "Mi Historia Entre tus Dedos",
        artist: "Gianluca Grignani",
        album: "Destino Paraiso",
        status: "Practicing",
        difficulty: "Intermediate"
    },
    {
        title: "Orchid",
        artist: "Black Sabbath",
        album: "Master of Reality"
    }
];

document.getElementById('guitar-songs').innerHTML = guitarSongs
    .map(song => `<li><strong>${song.title}</strong><span>${song.artist}</span></li>`)
    .join('');
