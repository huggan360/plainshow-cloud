import { useEffect, useState } from 'react';
import { previewUrl } from '../api/dav';
import * as photos from '../api/photos';
import { Photo, PhotoFolder } from '../api/photos';
import { boot } from '../boot';
import { failed, toast } from '../toast';
import { Button, Empty, Modal } from '../ui';
import { locale, t, tn } from '../i18n';
import { MonthHead, monthLabel, Selection, useSelection, useTimeline } from './select';

const thumb = (id: number, size: number) => `${boot.webroot}/index.php/core/preview?fileId=${id}&x=${size}&y=${size}&a=0`;

/** Fill an album from its own page: photos from the timeline, or folders from the photo folder. */
export default function AddPhotos({ album, name, inside, onClose, onDone }: { album: number; name: string; /** Already in the album. */ inside: Set<number>; onClose: () => void; onDone: () => void }) {
    const [from, setFrom] = useState<'timeline' | 'folders'>('timeline');
    const [folders, setFolders] = useState<Map<string, PhotoFolder>>(new Map());
    const [busy, setBusy] = useState(false);
    const [shown, setShown] = useState<Photo[]>([]);
    const selection = useSelection<Photo>(shown);
    const inFolders = [...folders.values()].reduce((sum, folder) => sum + folder.count, 0);
    const none = selection.chosen.size === 0 && folders.size === 0;
    const add = async () => {
        setBusy(true);
        try {
            const { added } = await photos.addToAlbum(album, [...selection.chosen.keys()], [...folders.keys()]);
            toast(added ? t('{added} added to {name}.', { added: added.toLocaleString(locale), name }) : t('Those photos are in the album already.'));
            onDone();
        } catch (error) { failed(error); setBusy(false); }
    };
    return (
        <Modal open size="lg" title={t('Add photos to {name}', { name })} onClose={onClose} footer={<>
            <span className="cloud-add__sum" role="status">{[selection.chosen.size ? t('{n} selected', { n: selection.chosen.size.toLocaleString(locale) }) : '', folders.size ? t('{n} in whole folders', { n: inFolders.toLocaleString(locale) }) : ''].filter(Boolean).join(', ') || t('Nothing selected')}</span>
            {!none && <Button variant="ghost" onClick={() => { selection.clear(); setFolders(new Map()); }}>{t('Clear')}</Button>}
            <Button variant="ghost" onClick={onClose}>{t('Cancel')}</Button>
            <Button variant="primary" icon="bx-plus" loading={busy} disabled={none} onClick={() => void add()}>{t('Add to album')}</Button>
        </>}>
            <div className="cloud-add">
                <div className="cloud-add__tabs" role="tablist">
                    {([['timeline', 'bx-images', t('Timeline')], ['folders', 'bx-folder', t('Folders')]] as const).map(([key, icon, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={from === key} className={from === key ? 'is-active' : ''} onClick={() => setFrom(key)}><i className={`bx ${icon}`} aria-hidden="true" />{label}</button>
                    ))}
                </div>
                {from === 'timeline' ? <FromTimeline selection={selection} inside={inside} onShown={setShown} /> : <FromFolders selection={selection} inside={inside} folders={folders} onFolders={setFolders} onShown={setShown} />}
            </div>
        </Modal>
    );
}

function Tiles({ list, selection, inside }: { list: Photo[]; selection: Selection; inside: Set<number> }) {
    return (
        <div className="cloud-photo-grid cloud-photo-grid--small">{list.map((photo) => {
            const there = inside.has(photo.id), on = selection.has(photo.id);
            return (
                <button key={photo.id} type="button" className={`cloud-pick${on ? ' is-selected' : ''}`} disabled={there} aria-pressed={on} aria-label={there ? t('{name}, in the album already', { name: photo.name }) : photo.name} title={photo.name} onClick={(event) => selection.toggle(photo, event)}>
                    <img src={previewUrl(photo, 256)} alt="" loading="lazy" />
                    {photo.mime.startsWith('video/') && <i className="bx bx-play-circle cloud-photo__video" aria-hidden="true" />}
                    <i className={`bx ${there ? 'bx-check-double' : on ? 'bxs-check-circle' : 'bx-circle'} cloud-pick__mark`} aria-hidden="true" />
                </button>
            );
        })}</div>
    );
}

function FromTimeline({ selection, inside, onShown }: { selection: Selection; inside: Set<number>; onShown: (list: Photo[]) => void }) {
    const line = useTimeline();
    useEffect(() => onShown(line.items), [line.items]);
    return (
        <>
            {line.months.length > 1 && <label className="cloud-add__jump">{t('Go to')}
                <select className="ps-select" defaultValue="" onChange={(event) => line.restart(event.target.value || undefined)}>
                    <option value="">{t('Newest')}</option>
                    {line.months.map((month) => <option key={month.month} value={month.month}>{monthLabel(month.month)} ({month.count})</option>)}
                </select>
            </label>}
            <div className="cloud-add__scroll">
                {line.next !== undefined && line.items.length === 0 && <Empty icon="bx-images">{t('No photos yet.')}</Empty>}
                {line.groups.map((group) => (
                    <section key={group.month} className="cloud-photos__month">
                        <MonthHead group={group} total={line.months.find((month) => month.month === group.month)?.count ?? group.photos.length} selection={selection} without={inside} />
                        <Tiles list={group.photos} selection={selection} inside={inside} />
                    </section>
                ))}
                <div ref={line.sentinel} />
                {line.loading && <div className="cloud-loading cloud-loading--small"><span className="ps-loader" /></div>}
            </div>
        </>
    );
}

function FromFolders({ selection, inside, folders, onFolders, onShown }: { selection: Selection; inside: Set<number>; folders: Map<string, PhotoFolder>; onFolders: (next: Map<string, PhotoFolder>) => void; onShown: (list: Photo[]) => void }) {
    const [path, setPath] = useState('');
    const [found, setFound] = useState<{ folders: PhotoFolder[]; photos: Photo[] } | null>(null);
    const [root, setRoot] = useState('');
    useEffect(() => { photos.settings().then((settings) => setRoot(settings.folder)).catch(() => undefined); }, []);
    useEffect(() => {
        let gone = false;
        setFound(null);
        photos.folder(path).then((next) => { if (!gone) { setFound(next); onShown(next.photos); } }).catch((error) => { if (!gone) { failed(error); setFound({ folders: [], photos: [] }); } });
        return () => { gone = true; };
    }, [path]);
    const parts = path.split('/').filter(Boolean);
    // A folder inside a chosen one comes along by itself.
    const covered = (at: string) => [...folders.keys()].some((key) => at !== key && at.startsWith(key + '/'));
    const toggle = (folder: PhotoFolder) => {
        const next = new Map(folders);
        if (next.has(folder.path)) next.delete(folder.path);
        else { [...next.keys()].forEach((key) => { if (key.startsWith(folder.path + '/')) next.delete(key); }); next.set(folder.path, folder); }
        onFolders(next);
    };
    const free = found?.photos.filter((photo) => !inside.has(photo.id)) ?? [];
    const all = free.length > 0 && free.every((photo) => selection.has(photo.id));
    return (
        <>
            <nav className="cloud-crumbs cloud-crumbs--small" aria-label={t('Folder')}>
                <button type="button" onClick={() => setPath('')}><i className="bx bx-images" />{root ? root.split('/').pop() : t('Files')}</button>
                {parts.map((part, index) => <button key={index} type="button" onClick={() => setPath(parts.slice(0, index + 1).join('/'))}><i className="bx bx-chevron-right" />{part}</button>)}
            </nav>
            <div className="cloud-add__scroll">
                {found === null && <div className="cloud-loading"><span className="ps-loader" /></div>}
                {found && !found.folders.length && !found.photos.length && <Empty icon="bx-folder-open">{t('No photos in this folder.')}</Empty>}
                {found && found.folders.length > 0 && <div className="cloud-add__folders">{found.folders.map((folder) => {
                    const with_ = covered(folder.path), on = with_ || folders.has(folder.path);
                    return (
                        <div key={folder.path} className={`cloud-folder-card${on ? ' is-selected' : ''}`}>
                            <button type="button" className="cloud-folder-card__open" onClick={() => setPath(folder.path)}>
                                <img src={thumb(folder.cover, 256)} alt="" loading="lazy" />
                                <span><strong>{folder.name}</strong><small>{tn(folder.count, '1 photo', '{n} photos')}</small></span>
                            </button>
                            <Button size="sm" variant={on ? 'primary' : 'secondary'} icon={on ? 'bx-check' : 'bx-plus'} disabled={with_} aria-pressed={on} onClick={() => toggle(folder)}>{on ? t('Whole folder added') : t('Add whole folder')}</Button>
                        </div>
                    );
                })}</div>}
                {found && found.photos.length > 0 && <>
                    <h2 className="cloud-photos__heading">
                        <button type="button" className="cloud-month-check" aria-pressed={all} disabled={!free.length} aria-label={all ? t('Unselect all') : t('Select all')} title={all ? t('Unselect all') : t('Select all')} onClick={() => selection.put(free, !all)}><i className={`bx ${all ? 'bxs-check-circle' : 'bx-circle'}`} aria-hidden="true" /></button>
                        {t('Photos in this folder')}<small>{found.photos.length.toLocaleString(locale)}</small>
                    </h2>
                    <Tiles list={found.photos} selection={selection} inside={inside} />
                </>}
            </div>
        </>
    );
}
