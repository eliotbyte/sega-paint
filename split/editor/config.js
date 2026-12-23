// Where the other parts of Sega Paint are, seen from this page: the one place to change when they move.
const PARTS = {
  'engine/': '../engine/',
  'songs/': '../songs/',
  'magazine/': '../magazine/',
};

// The address in an import is a fixed string, so it cannot come from a variable. Our modules say 'engine/gui.js', and an
// import map tells the browser where 'engine/' is; the other parts are found through it too: import.meta.resolve('songs/').
// The map has to be there before the first module is read: so this is an ordinary script, in the head of the page.
document.write(`<script type="importmap">${JSON.stringify({ imports: PARTS })}</script><link rel="stylesheet" href="${PARTS['engine/']}screen.css">`);
