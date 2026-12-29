import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as photos from '../api/photos';
import { Photo } from '../api/photos';
import { failed } from '../toast';
import { locale, t } from '../i18n';

export const monthLabel = (month: string) => new Date(month + '-01T12:00:00').toLocaleDateString(locale, { month: 'long', year: 'numeric' });
export const monthOf = (ms: number) => new Date(ms).toISOString().slice(0, 7);
export type Month = { month: string; photos: Photo[] };

/** The timeline, loaded as you scroll. */
export function useTimeline() {
    const [items, setItems] = useState<Photo[]>([]);
    const [next, setNext] = useState<string | null | undefined>(undefined);
    const [loading, setLoading] = useState(false);
    const [months, setMonths] = useState<{ month: string; count: number }[]>([]);
    const sentinel = useRef<HTMLDivElement>(null);
    const turn = useRef(0);

    const load = useCallback(async (cursor: string | null, reset = false) => {
        const mine = reset ? ++turn.current : turn.current; // a jump leaves older answers behind
        setLoading(true);
        try {
            const page = await photos.timeline(cursor);
            if (mine !== turn.current) return;
            setItems((current) => (reset ? page.items : [...current, ...page.items]));
            setNext(page.next);
        } catch (error) { if (mine === turn.current) { failed(error); setNext(null); } } finally { if (mine === turn.current) setLoading(false); }
    }, []);
    const restart = useCallback((month?: string) => {
        setItems([]); setNext(undefined);
        if (!month) { void load(null, true); photos.months().then(setMonths).catch(() => undefined); return; }
        const [y, m] = month.split('-').map(Number);
        void load(`${Date.UTC(y, m, 1) / 1000 - 1}:9223372036854775807`, true);
    }, [load]);
    useEffect(() => { restart(); }, [restart]);
    useEffect(() => {
        const node = sentinel.current;
        if (!node) return;
        const observer = new IntersectionObserver((entries) => { if (entries[0].isIntersecting && next && !loading) void load(next); }, { rootMargin: '1200px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [next, loading, load]);
    const groups = useMemo(() => {
        const out: Month[] = [];
        items.forEach((photo) => {
            const month = monthOf(photo.taken);
            if (out[out.length - 1]?.month !== month) out.push({ month, photos: [] });
            out[out.length - 1].photos.push(photo);
        });
        return out;
    }, [items]);
    return { items, setItems, next, loading, months, groups, sentinel, restart };
}

/** Chosen photos. They stay chosen when the timeline jumps to another month. */
export function useSelection<T extends { id: number }>(items: T[]) {
    const [chosen, setChosen] = useState<Map<number, T>>(new Map());
    const last = useRef<number | null>(null);
    const put = (list: T[], on: boolean) => setChosen((current) => { const map = new Map(current); list.forEach((item) => { if (on) map.set(item.id, item); else map.delete(item.id); }); return map; });
    /** With Shift, everything from the last one clicked up to this one. */
    const toggle = (item: T, event?: { shiftKey: boolean }) => {
        const on = !chosen.has(item.id);
        const from = event?.shiftKey && last.current !== null ? items.findIndex((other) => other.id === last.current) : -1;
        const to = items.findIndex((other) => other.id === item.id);
        put(from >= 0 && to >= 0 ? items.slice(Math.min(from, to), Math.max(from, to) + 1) : [item], from >= 0 ? true : on);
        last.current = item.id;
    };
    return { chosen, list: [...chosen.values()], has: (id: number) => chosen.has(id), put, toggle, clear: () => { last.current = null; setChosen(new Map()); } };
}
export type Selection = ReturnType<typeof useSelection<Photo>>;

/** A month's name with a circle that selects the whole month, also what has not been scrolled to yet. */
export function MonthHead({ group, total, selection, without, tools }: { group: Month; total: number; selection: Selection; /** Photos that cannot be chosen. */ without?: Set<number>; tools?: React.ReactNode }) {
    const [busy, setBusy] = useState(false);
    const free = without ? group.photos.filter((photo) => !without.has(photo.id)) : group.photos;
    const count = free.filter((photo) => selection.has(photo.id)).length;
    const all = free.length > 0 && count === free.length;
    const click = async () => {
        if (all) {
            // What was chosen beyond the part on screen goes too.
            selection.put(selection.list.filter((photo) => monthOf(photo.taken) === group.month), false);
            return;
        }
        if (group.photos.length >= total) { selection.put(free, true); return; }
        setBusy(true);
        try { selection.put((await photos.month(group.month)).filter((photo) => !without?.has(photo.id)), true); } catch (error) { failed(error); } finally { setBusy(false); }
    };
    return (
        <h2 className={`cloud-photos__heading${all ? ' is-selected' : ''}`}>
            <button type="button" className="cloud-month-check" aria-pressed={all} disabled={!free.length || busy} onClick={() => void click()} aria-label={all ? t('Unselect {month}', { month: monthLabel(group.month) }) : t('Select {month}', { month: monthLabel(group.month) })} title={all ? t('Unselect the month') : t('Select the month')}>
                <i className={`bx ${busy ? 'bx-loader-alt bx-spin' : all ? 'bxs-check-circle' : count ? 'bx-minus-circle' : 'bx-circle'}`} aria-hidden="true" />
            </button>
            {monthLabel(group.month)}
            {total > 0 && <small>{count > 0 ? t('{n} of {all} selected', { n: count, all: total }) : total.toLocaleString(locale)}</small>}
            {tools}
        </h2>
    );
}
