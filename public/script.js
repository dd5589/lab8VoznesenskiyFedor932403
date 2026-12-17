'use strict';
const $ = s => document.querySelector(s);
const state = { album: '', tag: '', sort: 'newest', page: 1, pages: 1, albums: [] };

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Ошибка запроса');
  return data;
}
function notify(text) { $('#message-box').textContent = text; }
function setTheme(dark, save = true) {
  document.body.classList.toggle('dark-theme', dark);
  $('#theme-toggle').textContent = dark ? 'Светлая тема' : 'Тёмная тема';
  if (save) { try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch {} }
}
function open(dialog) { dialog.showModal(); }
function close(dialog) { dialog.close(); }
function formatDate(value) { return new Date(value.replace(' ', 'T') + 'Z').toLocaleDateString('ru-RU'); }

async function load() {
  state.albums = await api('/api/albums');
  const tags = await api('/api/tags');
  if (!tags.includes(state.tag)) state.tag = '';
  $('#album-list').replaceChildren();
  const all = document.createElement('button');
  all.textContent = 'Все фотографии'; all.className = 'album-filter' + (!state.album ? ' active' : '');
  all.dataset.filter = ''; $('#album-list').append(all);
  state.albums.forEach(album => {
    const row = document.createElement('div'); row.className = 'album-row';
    const filter = document.createElement('button'); filter.textContent = `${album.name} (${album.photo_count})`;
    filter.className = 'album-filter' + (state.album == album.id ? ' active' : '');
    filter.dataset.filter = album.id; row.append(filter);
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = '✎';
    edit.title = 'Изменить альбом'; edit.setAttribute('aria-label', `Изменить альбом ${album.name}`);
    edit.dataset.editAlbum = album.id; row.append(edit);
    const del = document.createElement('button'); del.type = 'button'; del.textContent = '×';
    del.title = 'Удалить альбом'; del.setAttribute('aria-label', `Удалить альбом ${album.name}`);
    del.dataset.deleteAlbum = album.id; row.append(del); $('#album-list').append(row);
  });
  $('#photo-album').replaceChildren();
  state.albums.forEach(a => { const o = new Option(a.name, a.id); $('#photo-album').add(o); });
  $('#tag-filter').replaceChildren(new Option('Все теги', ''));
  tags.forEach(tag => $('#tag-filter').add(new Option('#' + tag, tag)));
  $('#tag-filter').value = state.tag;
  await loadPhotos();
}

async function loadPhotos() {
  const query = new URLSearchParams({ page: state.page, sort: state.sort });
  if (state.album) query.set('album', state.album);
  if (state.tag) query.set('tag', state.tag);
  const result = await api('/api/photos?' + query);
  state.pages = result.pages || 1;
  if (state.page > state.pages) { state.page = state.pages; return loadPhotos(); }
  $('#photos').replaceChildren();
  result.photos.forEach(p => {
    const card = document.createElement('article'); card.className = 'photo-card';
    const image = document.createElement('img'); image.src = p.filename; image.alt = 'Фотография';
    image.loading = 'lazy'; image.tabIndex = 0; image.setAttribute('role', 'button');
    image.setAttribute('aria-label', 'Открыть фотографию');
    const show = () => viewPhoto(p);
    image.addEventListener('click', show);
    image.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); } });
    card.append(image);
    const date = document.createElement('p'); date.className = 'photo-date'; date.textContent = formatDate(p.created_at); card.append(date);
    const actions = document.createElement('div'); actions.className = 'photo-actions';
    const edit = document.createElement('button'); edit.textContent = 'Изменить'; edit.dataset.editPhoto = p.id;
    const del = document.createElement('button'); del.textContent = 'Удалить'; del.dataset.deletePhoto = p.id;
    actions.append(edit, del); card.append(actions);
    const tags = document.createElement('p'); tags.className = 'note'; tags.textContent = p.tags.map(t => '#' + t).join(' '); card.append(tags);
    $('#photos').append(card);
  });
  $('#empty-message').hidden = result.total !== 0;
  $('#result-count').textContent = `Фотографий: ${result.total}`;
  $('#page-info').textContent = `Страница ${state.page} из ${state.pages}`;
  $('#prev-page').disabled = state.page <= 1; $('#next-page').disabled = state.page >= state.pages;
}

function photoDialog(photo = null) {
  $('#photo-form').reset(); $('#photo-id').value = photo?.id || '';
  $('#photo-title').textContent = photo ? 'Изменить фото' : 'Добавить фото';
  if (photo) {
    $('#filename').value = photo.filename.replace(/^\/img\//, '');
    $('#photo-album').value = photo.album_id; $('#tags').value = photo.tags.join(', ');
  }
  open($('#photo-dialog'));
}
function albumDialog(album = null) {
  $('#album-form').reset(); $('#album-id').value = album?.id || '';
  $('#album-title').textContent = album ? 'Изменить альбом' : 'Создать альбом';
  $('#album-name').value = album?.name || ''; open($('#album-dialog'));
}
function viewPhoto(photo) {
  $('#viewer-image').src = photo.filename;
  $('#viewer-info').textContent = `${photo.album_name} · ${formatDate(photo.created_at)} · ${photo.tags.join(', ')}`;
  $('#viewer').dataset.id = photo.id; open($('#viewer'));
}

$('#add-photo').addEventListener('click', () => state.albums.length ? photoDialog() : notify('Сначала создайте альбом.'));
$('#add-album').addEventListener('click', () => albumDialog());
$('#theme-toggle').addEventListener('click', () => setTheme(!document.body.classList.contains('dark-theme')));
$('#toggle-gallery').addEventListener('click', () => {
  const box = $('#gallery-content'); box.hidden = !box.hidden;
  $('#toggle-gallery').textContent = box.hidden ? 'Показать галерею' : 'Скрыть галерею';
});
$('#sort').addEventListener('change', async e => { state.sort = e.target.value; state.page = 1; await loadPhotos(); });
$('#tag-filter').addEventListener('change', async e => { state.tag = e.target.value; state.page = 1; await loadPhotos(); });
$('#album-list').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.filter !== undefined) { state.album = b.dataset.filter; state.page = 1; await load(); }
  if (b.dataset.editAlbum) albumDialog(state.albums.find(a => a.id == b.dataset.editAlbum));
  if (b.dataset.deleteAlbum) {
    if (confirm('Удалить альбом и все его фотографии?')) {
      await api('/api/albums/' + b.dataset.deleteAlbum, { method: 'DELETE' });
      state.album = ''; state.page = 1; await load();
    }
  }
});
$('#photos').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.editPhoto || b.dataset.deletePhoto;
  if (b.dataset.editPhoto) photoDialog(await api('/api/photos/' + id));
  if (b.dataset.deletePhoto && confirm('Удалить фотографию?')) {
    await api('/api/photos/' + id, { method: 'DELETE' }); await load();
  }
});
$('#prev-page').addEventListener('click', async () => { state.page--; await loadPhotos(); });
$('#next-page').addEventListener('click', async () => { state.page++; await loadPhotos(); });
$('#photo-form').addEventListener('submit', async e => {
  e.preventDefault();
  const id = $('#photo-id').value;
  const data = { filename: $('#filename').value,
    album_id: Number($('#photo-album').value), tags: $('#tags').value };
  try {
    await api(id ? '/api/photos/' + id : '/api/photos', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
    close($('#photo-dialog')); state.page = 1; await load(); notify('Фото сохранено.');
  } catch (error) { notify(error.message); }
});
$('#album-form').addEventListener('submit', async e => {
  e.preventDefault(); const id = $('#album-id').value; const data = { name: $('#album-name').value };
  try {
    await api(id ? '/api/albums/' + id : '/api/albums', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
    close($('#album-dialog')); await load(); notify('Альбом сохранён.');
  } catch (error) { notify(error.message); }
});
$('#viewer-edit').addEventListener('click', async () => {
  const id = $('#viewer').dataset.id; close($('#viewer')); photoDialog(await api('/api/photos/' + id));
});
$('#viewer-delete').addEventListener('click', async () => {
  const id = $('#viewer').dataset.id;
  if (confirm('Удалить фотографию?')) { await api('/api/photos/' + id, { method: 'DELETE' }); close($('#viewer')); await load(); }
});
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => close(b.closest('dialog'))));
$('#contact-form').addEventListener('submit', e => { e.preventDefault(); notify('Форма демонстрационная.'); e.target.reset(); });
$('#year').textContent = new Date().getFullYear();
try { setTheme(localStorage.getItem('theme') === 'dark', false); } catch { setTheme(false, false); }
load().catch(error => notify('Ошибка загрузки: ' + error.message));
