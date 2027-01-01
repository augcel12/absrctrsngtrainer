// backup.js — levels, settings and every stored answer, out to a file and back in. They live in one
// browser otherwise, and clearing its data loses them.
const BACKUP_KEYS = [profilesKey, selectedProfileKey, appStateKey];
const backupNote = document.getElementById('backup-note');

async function exportData() {
    const local = {};
    for (const k of BACKUP_KEYS) local[k] = localStorage.getItem(k);
    const data = { app: 'syllogimous-fork', version: 1, saved: new Date().toISOString(), local, history: await getAllRRTProgress() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `reasoning-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    backupNote.textContent = `${data.history.length} answers exported`;
}

async function importData(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    if (!data || data.app !== 'syllogimous-fork' || !data.local || !Array.isArray(data.history)) {
        backupNote.textContent = 'That file is not an export from this page.';
        return;
    }
    if (!confirm(`Replace everything in this browser with the copy from ${String(data.saved).slice(0, 10)} (${data.history.length} answers)?`)) return;
    const db = await initDB();
    await new Promise((resolve, reject) => {
        const tx = db.transaction('RRTHistory', 'readwrite'), store = tx.objectStore('RRTHistory');
        store.clear();
        for (const q of data.history) { const { id, ...rest } = q; store.add(rest); }
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
    });
    for (const k of BACKUP_KEYS) if (typeof data.local[k] === 'string') localStorage.setItem(k, data.local[k]);
    window.location.reload();
}

document.getElementById('export-data').addEventListener('click', exportData);
document.getElementById('import-data').addEventListener('click', () => document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change', e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; });
