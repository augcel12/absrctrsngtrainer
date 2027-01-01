// panels.js — the two side panels. Opening one pauses the question; closing it carries on.
const panelShade = document.getElementById('panel-shade');
const panels = [...document.querySelectorAll('.panel')];
let pausedByPanel = false;

function panelOpen() { return panels.some(p => !p.hidden) || graphPopup.classList.contains('visible'); }

function openPanel(id) {
    closePanels();
    if (!paused && started && !missExplanationOpen) { pauseApp(); pausedByPanel = true; }
    document.getElementById(id).hidden = false;
    panelShade.hidden = false;
    if (id === 'panel-progress') PROGRESS_STORE.renderStats();
    document.getElementById(id).querySelector('[data-close]').focus({ preventScroll: true });
}

// true when something was open
function closePanels() {
    const any = panelOpen();
    PROGRESS_GRAPH.clearGraph();
    panels.forEach(p => p.hidden = true);
    panelShade.hidden = true;
    if (!started) PROGRESS_STORE.renderStart();
    if (any && pausedByPanel) { pausedByPanel = false; resumeApp(); }
    return any;
}

function togglePanel(id) {
    if (document.getElementById(id).hidden) openPanel(id); else closePanels();
}

document.querySelectorAll('[data-panel]').forEach(b => b.addEventListener('click', () => { b.blur(); openPanel(b.dataset.panel); }));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closePanels));
panelShade.addEventListener('click', closePanels);
