import React, { useState } from 'react';
import { useApi } from '../../kantor/api';
import { useSubNav } from '../../kantor/subnav';
import { DataCrm, Nasabah } from './data';
import { DaftarNasabah, DetailNasabah, FormNasabah } from './Nasabah';
import { ChatCrm } from './Chat';
import { HariIni, Pipeline, ProsesView, Jadwal, FormJanji, FormCheckin, Relasi } from './Kerja';
import { EventView, ProdukView, Pengaturan } from './Lain';

type Tab = 'hari' | 'chat' | 'nasabah' | 'pipeline' | 'proses' | 'jadwal' | 'relasi' | 'event' | 'produk' | 'atur';
const TABS: Array<{ k: Tab; ico: string; label: string }> = [
    { k: 'hari', ico: '☀', label: 'Hari ini' }, { k: 'chat', ico: '💬', label: 'Chat' }, { k: 'nasabah', ico: '👥', label: 'Nasabah' },
    { k: 'pipeline', ico: '📊', label: 'Pipeline' }, { k: 'proses', ico: '⏳', label: 'Proses' }, { k: 'jadwal', ico: '📅', label: 'Jadwal' },
    { k: 'relasi', ico: '🪐', label: 'Relasi' }, { k: 'event', ico: '🎉', label: 'Event' }, { k: 'produk', ico: '📦', label: 'Produk' }, { k: 'atur', ico: '⚙', label: 'Pengaturan' },
];
const LS = 'kantor:crm-tab';
const baca = () => { try { const v = localStorage.getItem(LS) as Tab; return TABS.some((t) => t.k === v) ? v : 'hari'; } catch { return 'hari'; } };

/** Halaman CRM: semua kerja harian bankir di satu tempat. */
export function CrmApp() {
    const q = useApi<DataCrm>('/api/kantor/crm', 60_000);
    const [tab, setTabS] = useState<Tab>(baca);
    const setTab = (t: Tab) => { setTabS(t); try { localStorage.setItem(LS, t); } catch { /* */ } document.querySelector('.page:not([hidden]) .pg')?.scrollTo({ top: 0 }); };
    useSubNav(TABS.map((t) => ({ k: t.k, ico: t.ico, label: t.label })), tab, (k) => setTab(k as Tab));
    const [detail, setDetail] = useState<string | null>(null);
    const [form, setForm] = useState<Partial<Nasabah> | null>(null);
    const [janji, setJanji] = useState<{ n?: Nasabah } | null>(null);
    const [checkin, setCheckin] = useState<Nasabah | null>(null);
    const [chatJid, setChatJid] = useState<string | null>(null);
    const [pusatRelasi, setPusatRelasi] = useState<string | null>(null);
    const d = q.data, muat = () => q.reload();
    const keChat = (jid: string) => { setDetail(null); setChatJid(jid); setTab('chat'); };
    return (
        <div className="pg cr">
            <nav className="ku-tabs cr-tabs" role="tablist" aria-label="Bagian CRM">
                {TABS.map((t) => <button key={t.k} role="tab" aria-selected={tab === t.k} className={tab === t.k ? 'on' : ''} onClick={() => setTab(t.k)}>{t.label}</button>)}
            </nav>
            {q.error && !d && <div className="error">CRM belum bisa dibuka: {q.error}</div>}
            {!d && !q.error && <div className="fin-empty">Memuat CRM…</div>}
            {d && (<>
                {tab === 'hari' && <HariIni d={d} buka={setDetail} keChat={keChat} ke={(t) => setTab(t as Tab)} muat={muat} />}
                {tab === 'chat' && <ChatCrm d={d} muat={muat} jidAwal={chatJid} aksi={{ edit: (n) => setForm(n), janjian: (n) => setJanji({ n }), checkin: setCheckin, keRelasi: (id) => { setPusatRelasi(id); setTab('relasi'); } }} />}
                {tab === 'nasabah' && <DaftarNasabah d={d} buka={setDetail} baru={() => setForm({})} />}
                {tab === 'pipeline' && <Pipeline d={d} muat={muat} buka={setDetail} />}
                {tab === 'proses' && <ProsesView d={d} muat={muat} buka={setDetail} />}
                {tab === 'jadwal' && <Jadwal d={d} muat={muat} buka={setDetail} janjiBaru={(n) => setJanji({ n })} />}
                {tab === 'relasi' && <Relasi key={pusatRelasi || ''} d={d} muat={muat} buka={setDetail} pusatAwal={pusatRelasi} />}
                {tab === 'event' && <EventView d={d} muat={muat} buka={setDetail} />}
                {tab === 'produk' && <ProdukView d={d} muat={muat} />}
                {tab === 'atur' && <Pengaturan d={d} muat={muat} />}
                {detail && <DetailNasabah id={detail} d={d} muat={muat} onTutup={() => setDetail(null)} keChat={keChat} edit={(n) => setForm(n)} janjian={(n) => setJanji({ n })} checkin={setCheckin} keRelasi={(id) => { setDetail(null); setPusatRelasi(id); setTab('relasi'); }} />}
                {form && <FormNasabah daftar={d.nasabah} awal={form} onTutup={() => setForm(null)} onSimpan={(n) => { setForm(null); muat(); setDetail(n.id); }} />}
                {janji && <FormJanji d={d} n={janji.n} onTutup={() => setJanji(null)} onSimpan={() => { setJanji(null); muat(); }} />}
                {checkin && <FormCheckin n={checkin} onTutup={() => setCheckin(null)} onSimpan={() => { setCheckin(null); muat(); }} />}
            </>)}
        </div>
    );
}
