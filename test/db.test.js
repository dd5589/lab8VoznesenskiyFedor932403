'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-test-'));
process.env.DB_PATH = path.join(folder, 'test.sqlite');
const { db, albums, photo, photoList, allTags } = require('../db');

test('создаются альбомы и демонстрационные фотографии', () => {
  assert.equal(albums().length, 3);
  assert.equal(photoList({ page: 1, limit: 30 }).total, 12);
  assert.ok(allTags().includes('природа'));
  assert.ok(photoList({ page: 1, limit: 1 }).photos[0].album_name);
  assert.ok(photo(photoList({ page: 1, limit: 1 }).photos[0].id).album_name);
  assert.ok(photoList({ page: 1, limit: 20 }).photos.every(p => /^\/img\/gallery-\d{2}\.jpg$/.test(p.filename)));
});

test('работает фильтрация по альбому и тегу', () => {
  const album = albums().find(a => a.name === 'Море');
  assert.equal(photoList({ albumId: album.id, page: 1, limit: 20 }).total, 2);
  assert.equal(photoList({ tag: 'море', page: 1, limit: 20 }).total, 2);
});

test('работают создание, изменение и удаление альбома и фото', () => {
  const albumId = Number(db.prepare('INSERT INTO albums(name) VALUES (?)').run('Тест').lastInsertRowid);
  const photoId = Number(db.prepare('INSERT INTO photos(album_id,filename,caption,tags) VALUES (?,?,?,?)')
    .run(albumId, '/img/test-photo.jpg', 'Первый кадр', 'тест, проверка').lastInsertRowid);
  assert.equal(db.prepare('SELECT caption FROM photos WHERE id=?').get(photoId).caption, 'Первый кадр');
  db.prepare('UPDATE photos SET caption=? WHERE id=?').run('Изменённый кадр', photoId);
  db.prepare('UPDATE albums SET name=? WHERE id=?').run('Новое имя', albumId);
  assert.equal(db.prepare('SELECT caption FROM photos WHERE id=?').get(photoId).caption, 'Изменённый кадр');
  assert.equal(db.prepare('SELECT name FROM albums WHERE id=?').get(albumId).name, 'Новое имя');
  db.prepare('DELETE FROM photos WHERE id=?').run(photoId);
  db.prepare('DELETE FROM albums WHERE id=?').run(albumId);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM photos WHERE id=?').get(photoId).n, 0);
});

test('удаление альбома удаляет связанные фото', () => {
  const id = Number(db.prepare('INSERT INTO albums(name) VALUES (?)').run('Каскад').lastInsertRowid);
  db.prepare('INSERT INTO photos(album_id,filename) VALUES (?,?)').run(id, '/img/test-photo.jpg');
  db.prepare('DELETE FROM albums WHERE id=?').run(id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM photos WHERE album_id=?').get(id).n, 0);
});

test('работают сортировка и пагинация', () => {
  const newest = photoList({ page: 1, limit: 3, sort: 'newest' });
  const older = photoList({ page: 1, limit: 3, sort: 'oldest' });
  const next = photoList({ page: 2, limit: 3, sort: 'newest' });
  assert.equal(newest.photos.length, 3);
  assert.equal(next.photos.length, 3);
  assert.notEqual(newest.photos[0].id, next.photos[0].id);
  assert.notEqual(newest.photos[0].id, older.photos[0].id);
});

test.after(() => {
  db.close();
  fs.rmSync(folder, { recursive: true, force: true });
});
