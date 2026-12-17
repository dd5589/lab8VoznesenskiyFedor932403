'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const file = process.env.DB_PATH || path.join(__dirname, 'data', 'gallery.sqlite');
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new DatabaseSync(file);
db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE
  );
  CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    filename TEXT NOT NULL, caption TEXT DEFAULT '', tags TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function tags(value) {
  return [...new Set(String(value || '').split(',').map(x => x.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))];
}
function seed() {
  if (db.prepare('SELECT COUNT(*) AS n FROM albums').get().n) return;
  const addAlbum = db.prepare('INSERT INTO albums(name) VALUES (?)');
  const addPhoto = db.prepare('INSERT INTO photos(album_id, filename, caption, tags, created_at) VALUES (?, ?, ?, ?, datetime(\'now\', ?))');
  const ids = {};
  db.exec('BEGIN');
  try {
    for (const name of ['Пейзажи', 'Город', 'Море']) ids[name] = Number(addAlbum.run(name).lastInsertRowid);
    const demo = [
      ['Пейзажи', 'gallery-01.jpg', 'горы, природа', '-2 days'],
      ['Пейзажи', 'gallery-02.jpg', 'горы, озеро', '-5 days'],
      ['Пейзажи', 'gallery-03.jpg', 'река, камни', '-1 day'],
      ['Пейзажи', 'gallery-04.jpg', 'камни, вода', '-9 days'],
      ['Город', 'gallery-05.jpg', 'город, ночь', '-3 days'],
      ['Город', 'gallery-06.jpg', 'город, ночь', '-6 days'],
      ['Город', 'gallery-07.jpg', 'город, архитектура', '-7 days'],
      ['Город', 'gallery-08.jpg', 'город, вечер', '-10 days'],
      ['Море', 'gallery-09.jpg', 'море, волны', '-4 days'],
      ['Море', 'gallery-10.jpg', 'море, камни', '-8 days'],
      ['Пейзажи', 'gallery-11.jpg', 'макро, природа', '-12 days'],
      ['Пейзажи', 'gallery-12.jpg', 'цветы, макро', '-14 days']
    ];
    for (const [album, filename, photoTags, date] of demo)
      addPhoto.run(ids[album], `/img/${filename}`, '', photoTags, date);
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

// Переводит старые демо-ссылки Unsplash на локальные имена файлов.
// Существующие пользовательские записи и их теги не затрагиваются.
function migrateImagePaths() {
  const files = [
    ['photo-1672303264384-49b7b2e6c74b', 'gallery-01.jpg'],
    ['photo-1761880674035-125e9fd849fb', 'gallery-02.jpg'],
    ['photo-1743024184513-2de7eb6317fd', 'gallery-03.jpg'],
    ['photo-1726402327379-6475013dfadc', 'gallery-04.jpg'],
    ['photo-1638621029425-6c77f2219438', 'gallery-05.jpg'],
    ['photo-1574486187384-b9addc947098', 'gallery-06.jpg'],
    ['photo-1768483185565-0269096b021a', 'gallery-07.jpg'],
    ['photo-1593054216705-77f42dc910fd', 'gallery-09.jpg'],
    ['photo-1751634927648-5ed975ede01a', 'gallery-11.jpg'],
    ['photo-1571168047397-62eb0184c1dc', 'gallery-12.jpg']
  ];
  const update = db.prepare('UPDATE photos SET filename=? WHERE filename LIKE ?');
  for (const [oldName, filename] of files) update.run(`/img/${filename}`, `%${oldName}%`);
}
seed();
migrateImagePaths();

function albums() {
  return db.prepare(`SELECT a.id, a.name, COUNT(p.id) AS photo_count
    FROM albums a LEFT JOIN photos p ON p.album_id=a.id GROUP BY a.id ORDER BY a.name`).all();
}
function photo(id) {
  const row = db.prepare('SELECT p.*, a.name AS album_name FROM photos p JOIN albums a ON a.id=p.album_id WHERE p.id=?').get(id);
  return row ? { ...row, tags: tags(row.tags) } : null;
}
function photoList({ albumId, tag, sort, page, limit }) {
  const where = [], values = [];
  if (albumId) { where.push('photos.album_id=?'); values.push(albumId); }
  if (tag) { where.push("instr(',' || photos.tags || ',', ?) > 0"); values.push(`,${tag},`); }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM photos ${filter}`).get(...values).n;
  const order = sort === 'oldest' ? 'ASC' : 'DESC';
  const rows = db.prepare(`SELECT photos.*, albums.name AS album_name FROM photos JOIN albums ON albums.id=photos.album_id ${filter} ORDER BY photos.created_at ${order}, photos.id ${order} LIMIT ? OFFSET ?`)
    .all(...values, limit, (page - 1) * limit);
  return { photos: rows.map(row => ({ ...row, tags: tags(row.tags) })), total };
}
function allTags() {
  return [...new Set(db.prepare('SELECT tags FROM photos').all().flatMap(row => tags(row.tags)))].sort();
}
module.exports = { db, albums, photo, photoList, allTags, tags };
