pc
await until('months', () => qa('.cloud-month-check').length >= 2); const m = text('.cloud-photos__heading', 'x') ?? qa('.cloud-photos__heading').find((e) => e.textContent.includes('April 2025') || e.textContent.includes('april 2025')); m.querySelector('button').click(); await until('seven', () => q('.cloud-selection strong')?.textContent.startsWith('7')); return m.textContent;
----
pc
const t = qa('.cloud-photo'), click = (e, shiftKey) => e.querySelector('.cloud-photo__check, [aria-pressed], input, button:not(.cloud-photo__open)').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey })); q('.cloud-selection').querySelector('button:last-child').click(); await wait(150); click(t[0]); await wait(100); click(t[3], true); await until('a row of four', () => q('.cloud-selection strong')?.textContent.startsWith('4')); setTimeout(() => location.assign('/index.php/apps/plainshow/photos/albums'), 50); return 'shift selects a row';
----
pc
await until('albums', () => q('.cloud-album')); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, f = q('.cloud-tools input'); set.call(f, 'nothing like it'); f.dispatchEvent(new Event('input', { bubbles: true })); await until('none', () => !q('.cloud-album')); set.call(f, 'trip'); f.dispatchEvent(new Event('input', { bubbles: true })); (await until('found', () => q('.cloud-album'))).click(); await until('the album', () => qa('.cloud-photo img').length === 6); return q('h1').parentElement.textContent;
----
pc
qa('.cloud-photo')[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 500, clientY: 400 })); (await until('cover', () => qa('.ps-dropdown__item').find((e) => e.textContent.includes('Use as cover')))).click(); await until('said', () => document.body.textContent.includes("album's cover now")); const o = q('.cloud-tools select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(o, 'oldest'); o.dispatchEvent(new Event('change', { bubbles: true })); await wait(700); const names = qa('.cloud-photo__open').map((e) => e.getAttribute('aria-label')); if (!(names[0] < names[4]) && !names[0].startsWith('a')) throw Error(names.join()); return names.join();
----
pc
text('button', 'Add photos').click(); await until('window', () => qa('.cloud-pick img').length > 5); if (qa('.cloud-pick:disabled').length !== 6) throw Error('marked ' + qa('.cloud-pick:disabled').length); const h = qa('.cloud-add .cloud-photos__heading').find((e) => /march 2025/i.test(e.textContent)); h.querySelector('button').click(); await wait(300); return q('.cloud-add__sum').textContent;
----
pc
text('[role=tab]', 'Folders').click(); const c = await until('folders', () => qa('.cloud-folder-card').length === 2 && qa('.cloud-folder-card')); c.find((e) => e.textContent.includes('Trip')).querySelector('.ps-btn').click(); await wait(300); return q('.cloud-add__sum').textContent;
----
pc
qa('.cloud-folder-card__open')[1].click(); await until('inside', () => qa('.cloud-crumbs--small button').length === 2 && q('.cloud-folder-card .ps-btn')?.disabled); return 'the inner folder comes along';
----
pc
text('button', 'Add to album').click(); await until('eleven', () => qa('.cloud-photo img').length === 11); text('button', 'Select all').click(); await until('all', () => q('.cloud-selection strong').textContent.startsWith('11')); return q('.cloud-selection').textContent;
----
pc
text('.cloud-selection button', 'Clear').click(); return 'done';
----
phone
await until('photos', () => qa('.cloud-month-check').length); setTimeout(() => location.assign('/index.php/apps/plainshow/photos/albums'), 50); return 'phone';
----
phone
(await until('album', () => q('.cloud-album'))).click(); await until('photos', () => q('.cloud-photo img')); text('button', 'Add photos').click(); await until('window', () => qa('.cloud-pick img').length > 5); if (document.documentElement.scrollWidth > innerWidth + 1) throw Error('too wide'); return 'phone window';
----
phone
text('[role=tab]', 'Folders').click(); await until('folders', () => qa('.cloud-folder-card').length === 2); return 'phone folders';
