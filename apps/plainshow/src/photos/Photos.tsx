import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import * as dav from '../api/dav';
import { Entry, previewUrl } from '../api/dav';
import * as photos from '../api/photos';
import { Album, AlbumPhoto, Photo, Sort } from '../api/photos';
import { PeoplePicker, plainShowSharee } from '../PeoplePicker';
import { boot } from '../boot';
import { FolderDialog, NameDialog, ShareDialog } from '../files/dialogs';
import Viewer from '../files/Viewer';
import { Link, navigate } from '../router';
import { PageHead } from '../Shell';
import { failed, toast } from '../toast';
import { Button, Empty, Field, Modal } from '../ui';
import { t, tn, locale } from '../i18n';
import { editable, editedUrl, EditState, Marks, openEditor, useEdited, useMenu, withEdits } from './editing';
import AddPhotos from './AddPhotos';
import { MonthHead, monthLabel, useSelection, useTimeline } from './select';

export default function Photos({ path }: { path: string }) {
    if (path === '/photos/albums') return <Albums />;
    const match = path.match(/^\/photos\/albums\/(\d+)/);
    if (match) return <AlbumPage id={Number(match[1])} />;
    return <Timeline />;
}

const albumUrl = (album: number, photo: number, size = 0) => `${boot.apiBase}/api/web/albums/${album}/photos/${photo}${size ? `?size=${size}` : ''}`;

/** Every photo and video you own, newest first, month by month. */
function Timeline() {
    const { items, setItems, next, loading, months: monthList, groups, sentinel, restart } = useTimeline();
    const selection = useSelection(items);
    const [viewing, setViewing] = useState<number | null>(null);
    const [picking, setPicking] = useState(false);
    const [sharing, setSharing] = useState<Entry | null>(null);
    const [folder, setFolder] = useState<string | undefined>(undefined);
    const [choosing, setChoosing] = useState(false);

    useEffect(() => { photos.settings().then((settings) => setFolder(settings.folder)).catch(() => setFolder('')); }, []);

    // The photo folder: Photos here and on PlainShow OS show only what is in it.
    const pickFolder = async (path: string) => {
        const settings = await photos.chooseFolder(path);
        setFolder(settings.folder);
        selection.clear();
        restart();
        toast(settings.folder ? t('Photos now shows {folder}.', { folder: settings.folder }) : t('Photos now shows your whole Cloud.'));
    };
    const edited = useEdited(useMemo(() => items.map((photo) => photo.id), [items]));
    const entries = useMemo(() => withEdits(items.map(photos.asEntry), edited), [items, edited]);
    const [menu, menuPanel] = useMenu();

    const jump = (month?: string) => { restart(month); window.scrollTo({ top: 0 }); };
    const chosen = selection.list;
    const trash = async (list: Photo[]) => {
        if (!window.confirm(tn(list.length, 'Move one photo to the trash?', 'Move {n} photos to the trash?'))) return;
        const ids = new Set(list.map((photo) => photo.id));
        try { for (const photo of list) await dav.remove(photo.path); setItems((current) => current.filter((p) => !ids.has(p.id))); selection.clear(); toast(t('Moved to the trash.')); } catch (error) { failed(error); }
    };
    // A right click works on the selection when it is part of it, else on that photo alone.
    const context = (event: React.MouseEvent, photo: Photo) => {
        const list = selection.has(photo.id) ? chosen : [photo];
        const month = groups.find((group) => group.photos.includes(photo));
        menu(event, [
            ...(list.some(editable) ? [{ icon: 'bx-pencil', text: list.length > 1 ? t('Edit {n} photos', { n: list.length }) : t('Edit photo'), act: () => openEditor(list.length > 1 ? list : items, photo.id) }] : []),
            { icon: selection.has(photo.id) ? 'bx-checkbox-minus' : 'bx-check-circle', text: selection.has(photo.id) ? t('Unselect') : t('Select'), act: () => selection.toggle(photo) },
            ...(month ? [{ icon: 'bx-calendar-check', text: t('Select {month}', { month: monthLabel(month.month) }), act: () => { photos.month(month.month).then((all) => selection.put(all, true)).catch(failed); } }] : []),
            { icon: 'bx-photo-album', text: t('Add to album'), act: () => { selection.put(list, true); setPicking(true); } },
            ...(list.length === 1 ? [{ icon: 'bx-share-alt', text: t('Share'), act: () => setSharing(photos.asEntry(photo)) }, { icon: 'bx-download', text: t('Download'), act: () => { const link = document.createElement('a'); link.href = dav.fileUrl(photo.path); link.download = photo.name; link.click(); } }] : []),
            { icon: 'bx-trash', text: t('Delete'), danger: true, act: () => void trash(list) },
        ]);
    };

    return (
        <div className="cloud-photos">
            <PageHead title={t('Photos')} text={monthList.length ? t('{n} photos and videos', { n: monthList.reduce((sum, m) => sum + m.count, 0).toLocaleString(locale) }) : undefined} />
            {folder !== undefined && (folder === ''
                ? <div className="cloud-photos__folder cloud-photos__folder--ask">
                    <i className="bx bx-folder-open" />
                    <span>{t('Choose the folder your photos are in. Photos then shows only that folder, here and on PlainShow OS.')}</span>
                    <Button size="sm" variant="primary" onClick={() => setChoosing(true)}>{t('Choose folder')}</Button>
                </div>
                : <div className="cloud-photos__folder">
                    <i className="bx bx-folder" />
                    <span>{t('Photo folder')}: <strong>{folder}</strong></span>
                    <Button size="sm" variant="ghost" onClick={() => setChoosing(true)}>{t('Change')}</Button>
                    <Button size="sm" variant="ghost" onClick={() => void pickFolder('').catch(failed)}>{t('Show everything')}</Button>
                </div>)}
            {chosen.length > 0 && (
                <div className="cloud-selection">
                    <strong>{t('{n} selected', { n: chosen.length })}</strong>
                    {chosen.some(editable) && <Button size="sm" icon="bx-pencil" onClick={() => openEditor(chosen, chosen[0].id)}>{t('Edit')}</Button>}
                    <Button size="sm" icon="bx-photo-album" onClick={() => setPicking(true)}>{t('Add to album')}</Button>
                    {chosen.length === 1 && <Button size="sm" icon="bx-share-alt" onClick={() => setSharing(photos.asEntry(chosen[0]))}>{t('Share')}</Button>}
                    <Button size="sm" variant="danger" icon="bx-trash" onClick={() => void trash(chosen)}>{t('Delete')}</Button>
                    <Button size="sm" variant="ghost" onClick={selection.clear}>{t('Clear')}</Button>
                </div>
            )}
            <div className="cloud-photos__body">
                <div className="cloud-photos__main">
                    {next === undefined && loading && <div className="cloud-loading"><span className="ps-loader" /></div>}
                    {next !== undefined && items.length === 0 && <Empty icon="bx-images">{t('No photos yet. Turn on auto upload in the phone app, or upload pictures in Files.')}</Empty>}
                    {groups.map((group) => (
                        <section key={group.month} className="cloud-photos__month">
                            <MonthHead group={group} total={monthList.find((month) => month.month === group.month)?.count ?? group.photos.length} selection={selection} />
                            <div className="cloud-photo-grid">
                                {group.photos.map((photo) => (
                                    <PhotoTile key={photo.id} photo={photo} thumb={editedUrl(photo.id, edited[photo.id], true) ?? previewUrl(photo, 256)} state={edited[photo.id]} onMenu={(event) => context(event, photo)} selected={selection.has(photo.id)} selecting={chosen.length > 0}
                                        onOpen={() => setViewing(items.indexOf(photo))} onToggle={(event) => selection.toggle(photo, event)} />
                                ))}
                            </div>
                        </section>
                    ))}
                    <div ref={sentinel} />
                    {loading && items.length > 0 && <div className="cloud-loading cloud-loading--small"><span className="ps-loader" /></div>}
                </div>
                {monthList.length > 1 && (
                    <nav className="cloud-months" aria-label={t('Months')}>
                        <button type="button" onClick={() => jump()}>{t('Newest')}</button>
                        {monthList.map((month, index) => {
                            const year = month.month.slice(0, 4);
                            const showYear = index === 0 || monthList[index - 1].month.slice(0, 4) !== year;
                            return <button key={month.month} type="button" onClick={() => jump(month.month)} title={t('{month}: {count}', { month: monthLabel(month.month), count: month.count })}>{showYear ? <strong>{year}</strong> : new Date(month.month + '-01T12:00:00').toLocaleDateString(locale, { month: 'short' })}</button>;
                        })}
                    </nav>
                )}
            </div>
            {viewing !== null && entries[viewing] && <Viewer items={entries} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} onShare={setSharing} onEdit={(entry) => openEditor(items, entry.id)} title={(entry) => `${entry.name}, ${new Date(entry.taken ?? entry.modified).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}`} />}
            {menuPanel}
            {picking && <AlbumPicker ids={chosen.map((p) => p.id)} onClose={() => setPicking(false)} onDone={() => { setPicking(false); selection.clear(); }} />}
            {sharing && <ShareDialog entry={sharing} onClose={() => setSharing(null)} onChanged={() => undefined} />}
            {choosing && <FolderDialog title={t('Photo folder')} action={t('Use')} onClose={() => setChoosing(false)} onPick={pickFolder} button={(name) => t('Use {folder}', { folder: name })} />}
        </div>
    );
}

function PhotoTile({ photo, thumb, state, selected, selecting, onOpen, onToggle, onMenu }: { photo: Pick<Photo, 'id' | 'name' | 'mime'>; thumb: string; state?: EditState; onMenu: (event: React.MouseEvent) => void; selected: boolean; selecting: boolean; onOpen: () => void; onToggle: (event: { shiftKey: boolean }) => void }) {
    const [broken, setBroken] = useState(false);
    const video = photo.mime.startsWith('video/');
    useEffect(() => setBroken(false), [thumb]);
    return (
        <div className={`cloud-photo${selected ? ' is-selected' : ''}`} onContextMenu={onMenu}>
            <button type="button" className="cloud-photo__open" aria-label={photo.name} onClick={selecting ? onToggle : onOpen}>
                {broken ? <span className="cloud-photo__none"><i className={`bx ${video ? 'bx-movie-play' : 'bx-image'}`} aria-hidden="true" /><span>{photo.name}</span></span> : <img src={thumb} alt="" loading="lazy" onError={() => setBroken(true)} />}
                <Marks photo={photo} state={state} />
                {video && !broken && <i className="bx bx-play-circle cloud-photo__video" aria-hidden="true" />}
            </button>
            <button type="button" className="cloud-photo__check" aria-label={selected ? t('Unselect') : t('Select')} aria-pressed={selected} onClick={onToggle}><i className={`bx ${selected ? 'bxs-check-circle' : 'bx-circle'}`} /></button>
        </div>
    );
}

/** Add photos to an album, or to a new one. */
function AlbumPicker({ ids, without, onClose, onDone }: { ids: number[]; without?: number; onClose: () => void; onDone: () => void }) {
    const [list, setList] = useState<Album[] | null>(null);
    const [naming, setNaming] = useState(false);
    const [find, setFind] = useState('');
    useEffect(() => { photos.albums().then((all) => setList(all.filter((album) => album.id !== without))).catch((error) => { failed(error); setList([]); }); }, []);
    const add = async (album: Album) => {
        try { const { added } = await photos.addToAlbum(album.id, ids); toast(t('{added} added to {name}.', { added: added, name: album.name })); onDone(); } catch (error) { failed(error); }
    };
    if (naming) return <NameDialog title={t('New album')} initial="" action="Create and add" onClose={() => setNaming(false)} onDone={async (name) => { const album = await photos.createAlbum(name); await add(album); }} />;
    return (
        <Modal open title={t('Add {n} to an album', { n: ids.length })} onClose={onClose} footer={<Button icon="bx-plus" onClick={() => setNaming(true)}>{t('New album')}</Button>}>
            {list === null ? <span className="ps-loader" /> : list.length === 0 ? <p className="ps-muted">{t('No albums yet.')}</p> : (
                <>{list.length > 6 && <input className="ps-input" type="search" placeholder={t('Find an album')} aria-label={t('Find an album')} value={find} onChange={(event) => setFind(event.target.value)} />}<ul className="ps-chain cloud-picker">{list.filter((album) => matches(album, find)).map((album) => (
                    <li key={album.id}><button type="button" className="ps-row cloud-picker__row" onClick={() => add(album)}>
                        <span className="ps-row__icon cloud-album-mini">{album.cover ? <img src={album.mine ? `${boot.webroot}/index.php/core/preview?fileId=${album.cover}&x=64&y=64&a=0` : albumUrl(album.id, album.cover, 64)} alt="" /> : <i className="bx bx-photo-album" />}</span>
                        <span className="ps-row__body"><span className="ps-row__title">{album.name}</span><span className="ps-row__meta">{album.count} photos{album.mine ? '' : t(', {ownerName}\'s', { ownerName: album.ownerName })}</span></span>
                    </button></li>
                ))}</ul></>
            )}
        </Modal>
    );
}

const matches = (album: Album, find: string) => `${album.name} ${album.location} ${album.ownerName}`.toLocaleLowerCase().includes(find.trim().toLocaleLowerCase());
const ORDERS = { created: (a: Album, b: Album) => b.created - a.created, name: (a: Album, b: Album) => a.name.localeCompare(b.name, locale, { numeric: true }), count: (a: Album, b: Album) => b.count - a.count };
type Order = keyof typeof ORDERS;

function Albums() {
    const [list, setList] = useState<Album[] | null>(null);
    const [naming, setNaming] = useState(false);
    const [find, setFind] = useState('');
    const [order, setOrder] = useState<Order>(() => { const kept = localStorage.getItem('cloud-albums-order') ?? ''; return kept in ORDERS ? kept as Order : 'created'; });
    const [renaming, setRenaming] = useState<Album | null>(null);
    const [menu, menuPanel] = useMenu();
    const load = () => photos.albums().then(setList).catch((error) => { failed(error); setList([]); });
    useEffect(() => { void load(); }, []);
    const shown = (list ?? []).filter((album) => matches(album, find)).sort(ORDERS[order]);
    const context = (event: React.MouseEvent, album: Album) => menu(event, [
        { icon: 'bx-folder-open', text: t('Open'), act: () => navigate(`/photos/albums/${album.id}`) },
        { icon: 'bx-plus', text: t('Add photos'), act: () => navigate(`/photos/albums/${album.id}?add`) },
        ...(album.mine ? [{ icon: 'bx-rename', text: t('Name and place'), act: () => setRenaming(album) },
            { icon: 'bx-trash', text: t('Delete'), danger: true, act: () => { if (window.confirm(t('Delete the album {name}? The photos stay in Files.', { name: album.name }))) photos.deleteAlbum(album.id).then(load).catch(failed); } }] : []),
    ]);
    return (
        <div>
            <PageHead title={t('Albums')} actions={<Button variant="primary" icon="bx-plus" onClick={() => setNaming(true)}>{t('New album')}</Button>} />
            {list === null ? <div className="cloud-loading"><span className="ps-loader" /></div> : list.length === 0 ? <Empty icon="bx-photo-album">{t('No albums yet. Make one, then fill it from the timeline or from your folders.')}</Empty> : (
                <><div className="cloud-tools">
                <input className="ps-input" type="search" placeholder={t('Find an album')} aria-label={t('Find an album')} value={find} onChange={(event) => setFind(event.target.value)} />
                <select className="ps-select" aria-label={t('Order')} value={order} onChange={(event) => { setOrder(event.target.value as Order); localStorage.setItem('cloud-albums-order', event.target.value); }}><option value="created">{t('Newest album first')}</option><option value="name">{t('By name')}</option><option value="count">{t('Most photos first')}</option></select>
            </div>{shown.length === 0 && <Empty icon="bx-search">{t('No album matches.')}</Empty>}<div className="cloud-albums">{shown.map((album) => (
                    <Link key={album.id} to={`/photos/albums/${album.id}`} className="cloud-album" onContextMenu={(event: React.MouseEvent) => context(event, album)}>
                        <span className="cloud-album__cover">{album.cover ? <img src={album.mine ? `${boot.webroot}/index.php/core/preview?fileId=${album.cover}&x=512&y=512&a=0` : albumUrl(album.id, album.cover, 512)} alt="" loading="lazy" /> : <i className="bx bx-photo-album" />}</span>
                        <span className="cloud-album__name">{album.name}</span>
                        <span className="cloud-album__meta">{album.count} photos{album.location ? t(', {location}', { location: album.location }) : ''}{album.mine ? '' : t(', from {ownerName}', { ownerName: album.ownerName })}</span>
                    </Link>
                ))}</div></>
            )}
            {menuPanel}
            {renaming && <AlbumDetails album={renaming} onClose={() => setRenaming(null)} onSaved={() => void load()} />}
            {naming && <NameDialog title={t('New album')} initial="" action="Create" onClose={() => setNaming(false)} onDone={async (name) => { const album = await photos.createAlbum(name); navigate(`/photos/albums/${album.id}?add`); }} />}
        </div>
    );
}

/** An album's name and where it was. */
function AlbumDetails({ album, onClose, onSaved }: { album: Album; onClose: () => void; onSaved: () => void }) {
    const [name, setName] = useState(album.name);
    const [location, setLocation] = useState(album.location);
    const [busy, setBusy] = useState(false);
    const save = async () => { setBusy(true); try { await photos.updateAlbum(album.id, { name, location }); onSaved(); onClose(); } catch (error) { failed(error); setBusy(false); } };
    return (
        <Modal open size="sm" title={t('Name and place')} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button><Button variant="primary" loading={busy} disabled={!name.trim()} onClick={() => void save()}>{t('Save')}</Button></>}>
            <form className="ps-stack" onSubmit={(event) => { event.preventDefault(); void save(); }}>
                <Field label={t('Name')} htmlFor="album-name"><input id="album-name" className="ps-input" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></Field>
                <Field label={t('Place')} htmlFor="album-place"><input id="album-place" className="ps-input" maxLength={255} value={location} onChange={(event) => setLocation(event.target.value)} /></Field>
                <button type="submit" hidden />
            </form>
        </Modal>
    );
}

const PHOTO_ORDERS: Record<Sort, (a: AlbumPhoto, b: AlbumPhoto) => number> = {
    newest: (a, b) => b.taken - a.taken || b.id - a.id, oldest: (a, b) => a.taken - b.taken || a.id - b.id,
    added: (a, b) => b.added - a.added || b.id - a.id, name: (a, b) => a.name.localeCompare(b.name, locale, { numeric: true }),
};
/** When an album's photos were taken: "3 to 12 June 2026". */
function span(list: AlbumPhoto[]): string {
    if (!list.length) return '';
    let from = Infinity, to = -Infinity;
    list.forEach((photo) => { from = Math.min(from, photo.taken); to = Math.max(to, photo.taken); });
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(from, to);
}

function AlbumPage({ id }: { id: number }) {
    const [data, setData] = useState<Awaited<ReturnType<typeof photos.album>> | null>(null);
    const [viewing, setViewing] = useState<number | null>(null);
    const [renaming, setRenaming] = useState(false);
    const [people, setPeople] = useState(false);
    const [adding, setAdding] = useState(() => new URLSearchParams(window.location.search).has('add'));
    const [copying, setCopying] = useState(false);
    const [menu, menuPanel] = useMenu();
    const sort = data?.album.sort ?? 'newest';
    const sorted = useMemo(() => [...(data?.photos ?? [])].sort(PHOTO_ORDERS[sort] ?? PHOTO_ORDERS.newest), [data, sort]);
    const selection = useSelection(sorted);
    const edited = useEdited(useMemo(() => sorted.map((photo) => photo.id), [sorted]), id);
    const inside = useMemo(() => new Set(sorted.map((photo) => photo.id)), [sorted]);
    const load = () => photos.album(id).then(setData).catch((error) => { failed(error); navigate('/photos/albums', true); });
    useEffect(() => { void load(); }, [id]);
    const added = () => { setAdding(false); window.history.replaceState(window.history.state, '', window.location.pathname); };
    if (!data) return <div className="cloud-loading"><span className="ps-loader" /></div>;
    const { album } = data;
    const mine = sorted.filter((photo) => photo.mine && editable(photo)); // other people's photos are theirs to edit
    const chosen = sorted.filter((photo) => selection.has(photo.id));
    const takeOut = async (list: AlbumPhoto[]) => { try { await photos.removeFromAlbum(id, list.map((photo) => photo.id)); selection.clear(); toast(t('Taken out of the album. The photos stay in Files.')); void load(); } catch (error) { failed(error); } };
    const change = async (changes: Parameters<typeof photos.updateAlbum>[1], done?: string) => { try { const next = await photos.updateAlbum(id, changes); setData((now) => now && { ...now, album: next }); if (done) toast(done); } catch (error) { failed(error); } };
    const reorder = (next: Sort) => { if (album.mine) void change({ sort: next }); else setData({ ...data, album: { ...album, sort: next } }); };
    const context = (event: React.MouseEvent, photo: AlbumPhoto) => {
        const list = selection.has(photo.id) ? chosen : [photo];
        const own = list.filter((p) => mine.includes(p));
        menu(event, [
            ...(own.length ? [{ icon: 'bx-pencil', text: own.length > 1 ? t('Edit {n} photos', { n: own.length }) : t('Edit photo'), act: () => openEditor(own.length > 1 ? own : mine, own.includes(photo) ? photo.id : own[0].id, id) }] : []),
            { icon: selection.has(photo.id) ? 'bx-checkbox-minus' : 'bx-check-circle', text: selection.has(photo.id) ? t('Unselect') : t('Select'), act: () => selection.toggle(photo) },
            ...(album.mine && list.length === 1 ? [{ icon: 'bx-image-alt', text: t('Use as cover'), act: () => void change({ cover: photo.id }, t('This is the album\'s cover now.')) }] : []),
            ...(list.every((p) => p.mine) ? [{ icon: 'bx-photo-album', text: t('Add to another album'), act: () => { selection.put(list, true); setCopying(true); } }] : []),
            ...(album.mine || list.every((p) => p.mine) ? [{ icon: 'bx-x-circle', text: t('Take out of the album'), act: () => void takeOut(list) }] : []),
        ]);
    };
    const entries: Entry[] = withEdits(sorted.map((photo: AlbumPhoto) => ({
        id: photo.id, path: '', name: photo.name, folder: false, mime: photo.mime, size: photo.size, modified: photo.modified, etag: photo.etag,
        permissions: photo.mine ? 'RW' : 'R', favorite: false, preview: true, shared: [], owner: photo.owner, taken: photo.taken,
        src: albumUrl(id, photo.id), large: albumUrl(id, photo.id, 2048),
    })), edited, id);
    return (
        <div className="cloud-photos">
            <p className="cloud-back"><Link to="/photos/albums"><i className="bx bx-left-arrow-alt" />{t('All albums')}</Link></p>
            <PageHead title={album.name} text={[tn(album.count, '1 photo', '{n} photos'), span(sorted), album.location, album.mine ? '' : t("{name}'s album", { name: album.ownerName }), data.people.length ? t('shared with {names}', { names: data.people.map((p) => p.name).join(', ') }) : ''].filter(Boolean).join(', ')}
                actions={<><Button variant="primary" icon="bx-plus" onClick={() => setAdding(true)}>{t('Add photos')}</Button>{mine.length > 0 && <Button icon="bx-pencil" onClick={() => openEditor(mine, mine[0].id, id)}>{t('Edit album')}</Button>}{album.mine && <>
                    <Button icon="bx-user-plus" onClick={() => setPeople(true)}>{t('Share')}</Button>
                    <Button icon="bx-rename" onClick={() => setRenaming(true)}>{t('Name and place')}</Button>
                    <Button variant="danger" icon="bx-trash" onClick={async () => { if (!window.confirm(t('Delete the album {name}? The photos stay in Files.', { name: album.name }))) return; try { await photos.deleteAlbum(id); navigate('/photos/albums'); } catch (error) { failed(error); } }}>{t('Delete')}</Button>
                </>}</>} />
            {sorted.length > 0 && <div className="cloud-tools">
                <Button size="sm" variant="ghost" icon={chosen.length === sorted.length ? 'bxs-check-circle' : 'bx-check-circle'} onClick={() => selection.put(sorted, chosen.length !== sorted.length)}>{chosen.length === sorted.length ? t('Unselect all') : t('Select all')}</Button>
                <select className="ps-select" aria-label={t('Order')} value={sort} onChange={(event) => reorder(event.target.value as Sort)}><option value="newest">{t('Newest first')}</option><option value="oldest">{t('Oldest first')}</option><option value="added">{t('Last added first')}</option><option value="name">{t('By name')}</option></select>
            </div>}
            {chosen.length > 0 && (
                <div className="cloud-selection">
                    <strong>{t('{n} selected', { n: chosen.length })}</strong>
                    {chosen.some((photo) => mine.includes(photo)) && <Button size="sm" icon="bx-pencil" onClick={() => { const own = chosen.filter((photo) => mine.includes(photo)); openEditor(own, own[0].id, id); }}>{t('Edit')}</Button>}
                    {album.mine && chosen.length === 1 && <Button size="sm" icon="bx-image-alt" onClick={() => { void change({ cover: chosen[0].id }, t('This is the album\'s cover now.')); selection.clear(); }}>{t('Use as cover')}</Button>}
                    {chosen.every((photo) => photo.mine) && <Button size="sm" icon="bx-photo-album" onClick={() => setCopying(true)}>{t('Add to another album')}</Button>}
                    {(album.mine || chosen.every((photo) => photo.mine)) && <Button size="sm" icon="bx-x-circle" onClick={() => void takeOut(chosen)}>{t('Take out of the album')}</Button>}
                    <Button size="sm" variant="ghost" onClick={selection.clear}>{t('Clear')}</Button>
                </div>
            )}
            {entries.length === 0 ? <Empty icon="bx-images"><p>{t('This album is empty.')}</p><Button variant="primary" icon="bx-plus" onClick={() => setAdding(true)}>{t('Add photos')}</Button></Empty> : (
                <div className="cloud-photo-grid">{sorted.map((photo, index) => (
                    <PhotoTile key={photo.id} photo={photo} thumb={editedUrl(photo.id, edited[photo.id], true, id) ?? albumUrl(id, photo.id, 256)} state={edited[photo.id]} selected={selection.has(photo.id)} selecting={chosen.length > 0}
                        onOpen={() => setViewing(index)} onToggle={(event) => selection.toggle(photo, event)} onMenu={(event) => context(event, photo)} />
                ))}</div>
            )}
            {viewing !== null && entries[viewing] && <Viewer items={entries} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} onEdit={(entry) => openEditor(mine, entry.id, id)} />}
            {menuPanel}
            {adding && <AddPhotos album={id} name={album.name} inside={inside} onClose={added} onDone={() => { added(); void load(); }} />}
            {copying && <AlbumPicker ids={chosen.map((photo) => photo.id)} without={id} onClose={() => setCopying(false)} onDone={() => { setCopying(false); selection.clear(); }} />}
            {renaming && <AlbumDetails album={album} onClose={() => setRenaming(false)} onSaved={() => void load()} />}
            {people && <AlbumPeople id={id} people={data.people} onClose={() => setPeople(false)} onChanged={() => void load()} />}
        </div>
    );
}

function AlbumPeople({ id, people, onClose, onChanged }: { id: number; people: { id: string; name: string }[]; onClose: () => void; onChanged: () => void }) {
    const set = async (person: string, on: boolean) => { try { await photos.shareAlbum(id, person, on); onChanged(); } catch (error) { failed(error); } };
    return (
        <Modal open title={t('Share the album')} onClose={onClose}>
            <div className="ps-stack">
                <p className="ps-small ps-muted">{t('People you share it with see its photos and can add their own.')}</p>
                <PeoplePicker itemType="file" filter={plainShowSharee} onPick={(sharee) => set(sharee.value.shareWith, true)} />
                {people.length === 0 ? <p className="ps-muted ps-small">{t('Only you see this album.')}</p> : <ul className="ps-chain">{people.map((person) => (
                    <li key={person.id} className="ps-row"><span className="ps-row__icon"><i className="bx bx-user" /></span><span className="ps-row__body"><span className="ps-row__title">{person.name}</span></span><span className="ps-row__action"><Button size="sm" variant="ghost" iconOnly icon="bx-x" aria-label={t('Stop sharing with {name}', { name: person.name })} onClick={() => set(person.id, false)} /></span></li>
                ))}</ul>}
            </div>
        </Modal>
    );
}
