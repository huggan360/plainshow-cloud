import type React from 'react';
import { MouseEvent as ReactMouseEvent, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Entry } from '../api/dav';
import { request } from '../api/http';
import { boot } from '../boot';
import { t } from '../i18n';

/* PlainShow Photo is an extension: everything here is off unless it is installed (boot.photo). */
type Shot = { id: number; name: string; mime: string };
export type EditState = { revision: number; preview: number };
export type Edited = Record<number, EditState>;

export const isRaw = (photo: { name: string; mime: string }) => photo.mime === 'image/x-dcraw' || /\.(arw|cr[23w]|dng|erf|nef|nrw|orf|pef|raf|raw|rw2|rwl|sr[2fw]|x3f|3fr|iiq|k25|kdc|mef|mos|mrw)$/i.test(photo.name);
export const editable = (photo: { mime: string; permissions?: string }) => Boolean(boot.photo) && !boot.public && photo.mime.startsWith('image/') && !/svg|gif/.test(photo.mime) && (photo.permissions === undefined || photo.permissions.includes('W'));

/** Opens the editor with these photos in its strip. */
export function openEditor(photos: Shot[], start: number, album = 0) {
    const ids = photos.filter(editable).map((photo) => String(photo.id));
    if (!boot.photo || !ids.length) return;
    const at = Math.max(0, ids.indexOf(String(start))), from = Math.max(0, Math.min(at - 150, ids.length - 300));
    sessionStorage.setItem('plainshow-photo', JSON.stringify(ids.slice(from, from + 300)));
    window.location.href = `${boot.photo}/edit?photo=${ids.includes(String(start)) ? start : ids[0]}${album ? `&album=${album}` : ''}`;
}

/** A photo's finished look, made by the device that edited it. */
export const editedUrl = (id: number, state: EditState | undefined, small: boolean, album = 0) => (state?.preview ? `${boot.photo}/api/edits/${id}/preview?v=${state.preview}${small ? '&small=1' : ''}${album ? `&album=${album}` : ''}` : undefined);

/** Which photos have edits. Looks again now and then, so an edit made elsewhere shows up here. */
export function useEdited(ids: number[], album = 0): Edited {
    const [edited, setEdited] = useState<Edited>({});
    const key = ids.join();
    useEffect(() => {
        if (!boot.photo || boot.public || !key) return;
        let gone = false;
        let timer: ReturnType<typeof setTimeout>;
        const look = async () => {
            clearTimeout(timer);
            if (document.visibilityState === 'visible') {
                try {
                    const response = await request(`${boot.photo!.slice(boot.webroot.length)}/api/states`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: key.split(',').map(Number), album }) });
                    if (response.ok && !gone) { const next = await response.json() as Edited; setEdited((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next)); }
                } catch { /* no connection: keep what is shown */ }
            }
            if (!gone) timer = setTimeout(look, 10000);
        };
        const now = () => { if (document.visibilityState === 'visible') void look(); };
        void look();
        document.addEventListener('visibilitychange', now);
        window.addEventListener('pageshow', now);
        return () => { gone = true; clearTimeout(timer); document.removeEventListener('visibilitychange', now); window.removeEventListener('pageshow', now); };
    }, [key, album]);
    return edited;
}

/** RAW and edited marks on a tile. */
export function Marks({ photo, state }: { photo: Shot; state?: EditState }) {
    return <span className="cloud-photo__marks">{isRaw(photo) && <b className="cloud-raw">RAW</b>}{state && state.preview > 0 && <i className="bx bx-slider-alt" role="img" aria-label={t('Edited')} title={t('Edited')} />}</span>;
}

/** What the right mouse button (or a long press) offers on a photo. */
export type MenuItem = { icon: string; text: string; danger?: boolean; act: () => void };
export function useMenu(): [(event: ReactMouseEvent, items: MenuItem[]) => void, React.ReactNode] {
    const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
    useEffect(() => {
        if (!menu) return;
        const close = (event: Event) => { if (!(event.target instanceof Element && event.target.closest('.cloud-menu__panel'))) setMenu(null); };
        const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(null); };
        document.addEventListener('mousedown', close); document.addEventListener('keydown', onKey); window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
    }, [menu]);
    const open = (event: ReactMouseEvent, items: MenuItem[]) => {
        event.preventDefault();
        setMenu({ x: Math.max(8, Math.min(event.clientX, window.innerWidth - 250)), y: Math.max(8, Math.min(event.clientY, window.innerHeight - items.length * 42 - 24)), items });
    };
    return [open, menu && createPortal(
        <div className="ps-dropdown is-open cloud-menu"><div className="ps-dropdown__menu cloud-menu__panel" role="menu" style={{ left: menu.x, top: menu.y, right: 'auto', bottom: 'auto' }}>
            {menu.items.map((item) => <button key={item.text} type="button" role="menuitem" className={`ps-dropdown__item${item.danger ? ' cloud-danger' : ''}`} onClick={() => { setMenu(null); item.act(); }}><i className={`bx ${item.icon}`} />{item.text}</button>)}
        </div></div>, document.body)];
}

/** An edited photo is viewed as edited; the original stays the download. */
export const withEdits = (entries: Entry[], edited: Edited, album = 0): Entry[] => entries.map((entry) => (edited[entry.id]?.preview ? { ...entry, look: editedUrl(entry.id, edited[entry.id], false, album) } : entry));
