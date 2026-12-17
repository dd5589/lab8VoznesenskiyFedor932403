'use strict';
const path = require('node:path');
const express = require('express');
const { db, albums, photo, photoList, allTags, tags } = require('./db');
const app = express();
const PORT = process.env.PORT || 1010;
app.use(express.json());

const idOf = value => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const albumNameError = name => typeof name !== 'string' || !name.trim() || name.trim().length > 60
  ? 'Название альбома: от 1 до 60 символов.' : '';
function imagePath(value) {
  const name = String(value || '').trim();
  const localName = name.startsWith('/img/') ? name.slice(5) : name;
  if (!/^[\w-]+\.(jpg|jpeg|png|gif|webp)$/i.test(localName)) return '';
  return `/img/${localName}`;
}
function photoData(body = {}) {
  const album_id = idOf(body.album_id), filename = imagePath(body.filename);
  const photoTags = tags(body.tags).join(',');
  if (!album_id || !db.prepare('SELECT id FROM albums WHERE id=?').get(album_id)) return { error: 'Выберите альбом.' };
  if (!filename) return { error: 'Укажите имя файла из папки public/img/ (например, gallery-01.jpg).' };
  if (photoTags.split(',').some(t => t.length > 30) || tags(photoTags).length > 10)
    return { error: 'Проверьте теги: до 10 тегов, каждый до 30 символов.' };
  return { value: { album_id, filename, caption: '', tags: photoTags } };
}

// Альбомы: список, создание, изменение, удаление.
app.get('/api/albums', (_req, res) => res.json(albums()));
app.post('/api/albums', (req, res) => {
  const name = req.body?.name;
  const error = albumNameError(name);
  if (error) return res.status(400).json({ error });
  try {
    const result = db.prepare('INSERT INTO albums(name) VALUES (?)').run(name.trim());
    return res.status(201).json(albums().find(a => a.id === Number(result.lastInsertRowid)));
  } catch { return res.status(409).json({ error: 'Такой альбом уже существует.' }); }
});
app.put('/api/albums/:id', (req, res) => {
  const id = idOf(req.params.id), error = albumNameError(req.body?.name);
  if (!id || !db.prepare('SELECT id FROM albums WHERE id=?').get(id)) return res.status(404).json({ error: 'Альбом не найден.' });
  if (error) return res.status(400).json({ error });
  try { db.prepare('UPDATE albums SET name=? WHERE id=?').run(req.body.name.trim(), id); return res.json(albums().find(a => a.id === id)); }
  catch { return res.status(409).json({ error: 'Такой альбом уже существует.' }); }
});
app.delete('/api/albums/:id', (req, res) => {
  const id = idOf(req.params.id);
  if (!id || !db.prepare('SELECT id FROM albums WHERE id=?').get(id)) return res.status(404).json({ error: 'Альбом не найден.' });
  db.prepare('DELETE FROM albums WHERE id=?').run(id);
  res.json({ success: true });
});

// Фотографии: фильтр, просмотр, добавление, изменение, удаление.
app.get('/api/photos', (req, res) => {
  const page = Math.max(1, idOf(req.query.page) || 1), limit = 8;
  const albumId = req.query.album ? idOf(req.query.album) : null;
  const tag = String(req.query.tag || '').trim().toLowerCase();
  const result = photoList({ albumId, tag, sort: req.query.sort, page, limit });
  res.json({ ...result, page, pages: Math.ceil(result.total / limit) });
});
app.get('/api/photos/:id', (req, res) => {
  const item = photo(idOf(req.params.id));
  return item ? res.json(item) : res.status(404).json({ error: 'Фото не найдено.' });
});
app.post('/api/photos', (req, res) => {
  const data = photoData(req.body || {});
  if (data.error) return res.status(400).json({ error: data.error });
  const p = data.value;
  const result = db.prepare('INSERT INTO photos(album_id,filename,caption,tags) VALUES (?,?,?,?)')
    .run(p.album_id, p.filename, p.caption, p.tags);
  res.status(201).json(photo(Number(result.lastInsertRowid)));
});
app.put('/api/photos/:id', (req, res) => {
  const id = idOf(req.params.id);
  if (!id || !photo(id)) return res.status(404).json({ error: 'Фото не найдено.' });
  const data = photoData(req.body || {});
  if (data.error) return res.status(400).json({ error: data.error });
  const p = data.value;
  db.prepare('UPDATE photos SET album_id=?,filename=?,caption=?,tags=? WHERE id=?')
    .run(p.album_id, p.filename, p.caption, p.tags, id);
  res.json(photo(id));
});
app.delete('/api/photos/:id', (req, res) => {
  const id = idOf(req.params.id);
  if (!id || !photo(id)) return res.status(404).json({ error: 'Фото не найдено.' });
  db.prepare('DELETE FROM photos WHERE id=?').run(id);
  res.json({ success: true });
});
app.get('/api/tags', (_req, res) => res.json(allTags()));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Маршрут не найден.' }));
app.use(express.static(path.join(__dirname, 'public')));
app.listen(PORT, () => console.log(`Галерея: http://localhost:${PORT}`));
