import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut, signInWithPopup, GoogleAuthProvider, OAuthProvider, updateProfile } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, addDoc, deleteDoc, onSnapshot, collection, serverTimestamp, setLogLevel, updateDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const app = initializeApp({
    apiKey: "AIzaSyAbb-upF-alE7b4rnFiATVMmnLO79aBn9g",
    authDomain: "tracker-4afba.firebaseapp.com",
    projectId: "tracker-4afba",
    storageBucket: "tracker-4afba.firebasestorage.app",
    messagingSenderId: "96250046627",
    appId: "1:96250046627:web:a78943e3d502d124def716",
});
setLogLevel('error');
const auth = getAuth(app);
const db = getFirestore(app);

const S = window.Scoring;
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const int = (v) => Math.max(0, parseInt(v, 10) || 0);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fmtDate = (d) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A');

const CATEGORIES = [
    { id: 'silly_mistake', name: 'Silly Mistake', color: '#fb7185' },
    { id: 'conceptual_issue', name: 'Conceptual Issue', color: '#60a5fa' },
    { id: 'calculation_error', name: 'Calc Error', color: '#fbbf24' },
    { id: 'new_for_me', name: 'New/Unseen', color: '#34d399' },
    { id: 'unattempted_time', name: 'Time Mgmt', color: '#a78bfa' },
];
const TYPES = { full: 'Full mock', part: 'Part test', chapter: 'Chapter test', pyq: 'PYQ paper' };
const SUBJECT_COLORS = { physics: '#3b82f6', chemistry: '#f59e0b', biology: '#10b981' };
const CHAPTERS = {
    physics: ['Units and Measurements', 'Kinematics', 'Laws of Motion', 'Work Energy Power', 'Rotational Motion', 'Gravitation', 'Properties of Solids and Liquids', 'Thermodynamics', 'Kinetic Theory', 'Oscillations and Waves', 'Electrostatics', 'Current Electricity', 'Magnetism', 'EMI and AC', 'Electromagnetic Waves', 'Optics', 'Dual Nature', 'Atoms and Nuclei', 'Semiconductors'],
    chemistry: ['Mole Concept', 'Atomic Structure', 'Chemical Bonding', 'Thermodynamics', 'Solutions', 'Equilibrium', 'Redox and Electrochemistry', 'Chemical Kinetics', 'Periodicity', 'p-Block', 'd and f Block', 'Coordination Compounds', 'GOC', 'Hydrocarbons', 'Haloalkanes', 'Alcohols Phenols Ethers', 'Aldehydes Ketones Acids', 'Amines', 'Biomolecules'],
    biology: ['The Living World', 'Biological Classification', 'Plant Kingdom', 'Animal Kingdom', 'Morphology and Anatomy', 'Cell and Cell Cycle', 'Plant Physiology', 'Human Physiology', 'Reproduction in Plants', 'Human Reproduction', 'Reproductive Health', 'Genetics', 'Molecular Basis of Inheritance', 'Evolution', 'Health and Disease', 'Microbes', 'Biotechnology', 'Ecology'],
};

let tests = [];
let editingId = null;
let filter = 'all';
let unsubscribe = null;
let isLoginMode = true;
const charts = {};

function toast(message) {
    const box = $('message-box');
    box.querySelector('span').textContent = message;
    box.classList.remove('opacity-0', 'translate-y-4');
    clearTimeout(box.timer);
    box.timer = setTimeout(() => box.classList.add('opacity-0', 'translate-y-4'), 3000);
}

function confirmModal(title, body, onConfirm) {
    const modal = $('modal');
    $('modal-title').textContent = title;
    $('modal-body').textContent = body;
    modal.classList.remove('hidden');
    $('modal-cancel-btn').onclick = () => modal.classList.add('hidden');
    $('modal-confirm-btn').onclick = () => { modal.classList.add('hidden'); onConfirm(); };
}

/* ---------- Entry / edit form ---------- */

const field = (id, label, extra = '') => `<div><label for="${id}" class="text-xs text-gray-500 uppercase font-bold">${label}</label><input type="number" id="${id}" min="0" value="0" ${extra} class="modern-input w-full rounded-lg p-2 text-sm mt-1"></div>`;

function buildForm() {
    S.SUBJECTS.forEach((s) => {
        $(`${s}-panel`).innerHTML = `
            <div class="grid grid-cols-3 gap-2">${field(`${s}-total`, 'Total Qs')}${field(`${s}-correct`, 'Correct')}${field(`${s}-wrong`, 'Wrong')}</div>
            <div class="grid grid-cols-2 gap-2 items-end">
                <p class="text-xs text-gray-500 font-semibold pb-2">Skipped: <span id="${s}-skipped">0</span> · Marks: <span id="${s}-marks" class="text-indigo-600">0</span></p>
                ${field(`${s}-minutes`, 'Minutes (optional)')}
            </div>
            <div id="${s}-mistakes" class="hidden bg-white p-3 rounded-lg border border-gray-100 space-y-2">
                <h6 class="text-xs font-bold text-gray-400 uppercase">Mistake types</h6>
                ${CATEGORIES.map((c) => `<div class="flex justify-between items-center"><label for="${s}-${c.id}" class="text-xs font-medium text-gray-600">${c.name}</label><input type="number" id="${s}-${c.id}" min="0" value="0" class="w-16 text-center rounded border border-gray-200 text-sm p-1"></div>`).join('')}
                <p class="text-xs text-right font-semibold">Remaining: <span id="${s}-remaining">0</span></p>
                <h6 class="text-xs font-bold text-gray-400 uppercase pt-2 border-t">Weak chapters (optional)</h6>
                <div id="${s}-chapters" class="space-y-2"></div>
                <button type="button" data-add-chapter="${s}" class="text-xs font-bold text-indigo-600">+ Add chapter</button>
                <datalist id="${s}-chapter-list">${CHAPTERS[s].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
            </div>`;
        $(`${s}-panel`).addEventListener('input', () => refreshSubject(s));
    });
    $('subject-form-panels').addEventListener('click', (e) => {
        const add = e.target.closest('[data-add-chapter]');
        if (add) addChapterRow(add.dataset.addChapter);
        const remove = e.target.closest('[data-remove-chapter]');
        if (remove) remove.parentElement.remove();
    });
    document.querySelectorAll('.subject-tab').forEach((tab) => tab.addEventListener('click', () => showSubject(tab.dataset.subject)));
}

function showSubject(s) {
    document.querySelectorAll('.subject-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `${s}-panel`));
    document.querySelectorAll('.subject-tab').forEach((t) => t.classList.toggle('active', t.dataset.subject === s));
}

function addChapterRow(s, chapter = { name: '', count: 1 }) {
    const row = document.createElement('div');
    row.className = 'chapter-row flex gap-2';
    row.innerHTML = `<input type="text" list="${s}-chapter-list" maxlength="60" placeholder="Chapter" aria-label="Chapter name" class="chapter-name flex-1 min-w-0 rounded border border-gray-200 text-sm p-1">
        <input type="number" min="1" aria-label="Questions lost" class="chapter-count w-14 text-center rounded border border-gray-200 text-sm p-1">
        <button type="button" data-remove-chapter class="text-gray-400 px-1" aria-label="Remove chapter">&times;</button>`;
    row.querySelector('.chapter-name').value = chapter.name;
    row.querySelector('.chapter-count').value = chapter.count;
    $(`${s}-chapters`).appendChild(row);
}

function readSubject(s) {
    const v = (k) => int($(`${s}-${k}`).value);
    const total = v('total'), correct = v('correct'), wrong = v('wrong');
    const missed = Math.max(0, total - correct);
    const mistakeBreakdown = {};
    CATEGORIES.forEach((c) => { mistakeBreakdown[c.id] = missed ? v(c.id) : 0; });
    const chapters = missed ? [...$(`${s}-chapters`).querySelectorAll('.chapter-row')]
        .map((r) => ({ name: r.querySelector('.chapter-name').value.trim(), count: int(r.querySelector('.chapter-count').value) }))
        .filter((c) => c.name && c.count) : [];
    return { total, correct, wrong, skipped: Math.max(0, total - correct - wrong), incorrectUnattempted: missed, minutes: v('minutes'), mistakeBreakdown, chapters };
}

function refreshSubject(s) {
    const d = readSubject(s);
    $(`${s}-skipped`).textContent = d.skipped;
    $(`${s}-marks`).textContent = S.marks(d.correct, d.wrong);
    $(`${s}-mistakes`).classList.toggle('hidden', d.incorrectUnattempted === 0);
    const left = d.incorrectUnattempted - Object.values(d.mistakeBreakdown).reduce((a, b) => a + b, 0);
    const el = $(`${s}-remaining`);
    el.textContent = left;
    el.className = left === 0 ? 'text-emerald-500 font-bold' : left < 0 ? 'text-red-500 font-bold' : 'text-indigo-500 font-bold';
    updateGrandTotals();
}

function updateGrandTotals() {
    const all = S.SUBJECTS.map(readSubject);
    const sum = (k) => all.reduce((a, d) => a + d[k], 0);
    $('grand-total-questions').textContent = sum('total');
    $('grand-total-correct').textContent = sum('correct');
    $('grand-total-incorrect').textContent = `${sum('wrong')} / ${sum('skipped')}`;
    $('grand-total-marks').textContent = `${S.marks(sum('correct'), sum('wrong'))} / ${sum('total') * 4}`;
}

function resetForm() {
    editingId = null;
    $('result-form').reset();
    $('testDate').value = today();
    S.SUBJECTS.forEach((s) => { $(`${s}-chapters`).innerHTML = ''; refreshSubject(s); });
    showSubject('physics');
    $('form-title').textContent = 'New Result';
    $('save-label').textContent = 'Save Result';
    $('cancel-edit-btn').classList.add('hidden');
    $('edit-note').textContent = '';
    $('validation-message').textContent = '';
}

function startEdit(t) {
    resetForm();
    editingId = t.id;
    $('testDate').value = t.date;
    $('testName').value = t.name || '';
    $('testType').value = t.type || 'full';
    S.SUBJECTS.forEach((s) => {
        const d = t.subjects && t.subjects[s];
        if (!d) return;
        $(`${s}-total`).value = d.total;
        $(`${s}-correct`).value = d.correct;
        $(`${s}-wrong`).value = d.wrong ?? d.incorrectUnattempted;
        $(`${s}-minutes`).value = d.minutes || 0;
        CATEGORIES.forEach((c) => { $(`${s}-${c.id}`).value = (d.mistakeBreakdown || {})[c.id] || 0; });
        (d.chapters || []).forEach((c) => addChapterRow(s, c));
        refreshSubject(s);
    });
    if (!t.subjects) $('edit-note').textContent = `Old result (${t.correct}/${t.totalQuestions} correct). Re-enter it subject by subject.`;
    else if (!S.hasMarks(t)) $('edit-note').textContent = 'Old result: skipped questions are counted as wrong here. Please correct the Wrong numbers.';
    $('form-title').textContent = 'Edit Result';
    $('save-label').textContent = 'Update Result';
    $('cancel-edit-btn').classList.remove('hidden');
    $('result-form').scrollIntoView({ behavior: 'smooth' });
}

async function saveResult(e) {
    e.preventDefault();
    const message = $('validation-message');
    message.textContent = '';
    const data = { date: $('testDate').value, name: $('testName').value.trim(), type: $('testType').value, totalQuestions: 0, correct: 0, wrong: 0, skipped: 0, incorrectUnattempted: 0, subjects: {} };
    if (!data.date) return;

    for (const s of S.SUBJECTS) {
        const d = readSubject(s);
        if (!d.total) {
            if (d.correct || d.wrong) { message.textContent = `Enter total questions for ${s}.`; return; }
            continue;
        }
        if (d.correct + d.wrong > d.total) { message.textContent = `${cap(s)}: correct + wrong is more than total.`; return; }
        const tagged = Object.values(d.mistakeBreakdown).reduce((a, b) => a + b, 0);
        if (tagged !== d.incorrectUnattempted) { message.textContent = `${cap(s)}: mistake types must add up to ${d.incorrectUnattempted} (wrong + skipped).`; return; }
        if (d.chapters.reduce((a, c) => a + c.count, 0) > d.incorrectUnattempted) { message.textContent = `${cap(s)}: chapter counts are more than the questions lost.`; return; }
        data.subjects[s] = d;
        data.totalQuestions += d.total;
        ['correct', 'wrong', 'skipped', 'incorrectUnattempted'].forEach((k) => { data[k] += d[k]; });
    }
    if (!data.totalQuestions) { message.textContent = 'Enter data for at least one subject.'; return; }

    const button = $('save-btn');
    const user = auth.currentUser;
    if (!user) return;
    button.disabled = true;
    try {
        const path = `users/${user.uid}/testResults`;
        // Firestore resolves writes only once the server confirms them.
        if (editingId) await updateDoc(doc(db, path, editingId), { ...data, updatedAt: serverTimestamp() });
        else await addDoc(collection(db, path), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        toast(editingId ? 'Result updated' : 'Result saved');
        resetForm();
    } catch (error) {
        message.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

/* ---------- Analytics ---------- */

function draw(id, type, data, options = {}) {
    if (typeof Chart === 'undefined') return;
    if (charts[id]) { charts[id].data = data; charts[id].update(); return; }
    charts[id] = new Chart($(id), { type, data, options: { responsive: true, maintainAspectRatio: false, ...options } });
}

const visibleTests = () => (filter === 'all' ? tests : tests.filter((t) => (t.type || 'untyped') === filter));

function render() {
    const list = visibleTests();
    const scored = list.filter(S.hasMarks);
    const scores = scored.map(S.score720);
    $('total-tests-ui').textContent = list.length;
    $('average-score-ui').textContent = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : '—';
    $('highest-score-ui').textContent = scores.length ? Math.max(...scores) : '—';
    // The rank always uses full mocks, whatever filter is selected.
    const projection = S.projectedScore(tests);
    $('rank-projection-ui').textContent = projection ? projection.rank : 'N/A';
    $('rank-note').textContent = projection ? `Indicative · last ${projection.count} full mock(s)` : 'Add a full mock (180 Qs)';

    const labels = list.map((t) => fmtDate(t.date));
    draw('totalScoreChart', 'line', { labels, datasets: [
        { label: 'NEET marks %', data: list.map(S.marksPercent), borderColor: '#4f46e5', tension: 0.3, spanGaps: true },
        { label: 'Accuracy %', data: list.map((t) => S.accuracy(t.correct, t.totalQuestions)), borderColor: '#94a3b8', borderDash: [4, 4], tension: 0.3 },
    ] }, { scales: { y: { max: 100, suggestedMin: 0 } } });
    draw('combinedChart', 'bar', { labels, datasets: [
        { label: 'Correct', data: list.map((t) => t.correct), backgroundColor: '#10b981' },
        { label: 'Wrong', data: list.map((t) => (S.hasMarks(t) ? t.wrong : t.incorrectUnattempted)), backgroundColor: '#ef4444' },
        { label: 'Skipped', data: list.map((t) => t.skipped || 0), backgroundColor: '#cbd5e1' },
    ] }, { scales: { x: { stacked: true }, y: { stacked: true } }, plugins: { legend: { position: 'bottom' } } });

    const totals = S.mistakeTotals(list);
    draw('profileChart', 'bar', { labels: CATEGORIES.map((c) => c.name), datasets: [{ data: CATEGORIES.map((c) => totals[c.id] || 0), backgroundColor: CATEGORIES.map((c) => c.color) }] },
        { indexAxis: 'y', plugins: { legend: { display: false } } });

    S.SUBJECTS.forEach((s) => {
        const rows = list.filter((t) => t.subjects?.[s]?.total > 0);
        draw(`${s}ScoreChart`, 'line', { labels: rows.map((t) => fmtDate(t.date)), datasets: [{ label: 'Accuracy %', data: rows.map((t) => S.accuracy(t.subjects[s].correct, t.subjects[s].total)), borderColor: SUBJECT_COLORS[s], tension: 0.3, pointRadius: 2 }] },
            { plugins: { legend: { display: false } }, scales: { x: { display: false }, y: { display: false, min: 0, max: 100 } } });
    });

    renderTarget();
    renderAdvice(list);
    renderChapters(list);
    renderTable(list);
}

const targetKey = () => `neet-target-${auth.currentUser?.uid}`;

function readTarget() {
    try { return JSON.parse(localStorage.getItem(targetKey())) || {}; } catch { return {}; }
}

function renderTarget() {
    const target = readTarget();
    $('target-score').value = target.score || '';
    $('exam-date').value = target.date || '';
    const parts = [];
    if (target.score) {
        const projection = S.projectedScore(tests);
        if (!projection) parts.push('Add a full mock to see your gap.');
        else if (projection.score >= target.score) parts.push(`You're averaging ${projection.score}, at or above your target.`);
        else parts.push(`You're averaging ${projection.score}. ${target.score - projection.score} marks to go.`);
    }
    if (target.date) {
        const days = Math.round((Date.parse(target.date) - Date.parse(today())) / 86400000);
        if (days >= 0) parts.push(`${days} days left.`);
    }
    $('target-status').textContent = parts.join(' ') || 'Set a target score and exam date.';
}

function renderAdvice(list) {
    const recent = list.slice(-3);
    const lines = [];
    if (recent.length) {
        const totals = S.mistakeTotals(recent);
        const top = CATEGORIES.map((c) => ({ ...c, n: totals[c.id] || 0 })).sort((a, b) => b.n - a.n)[0];
        const where = `your last ${recent.length} test(s)`;
        if (top.n) lines.push(`${top.name} is your biggest leak: ${top.n} questions in ${where}.`);
        const wrong = recent.filter(S.hasMarks).reduce((a, t) => a + t.wrong, 0);
        if (wrong) lines.push(`Negative marking cost you ${wrong} marks in ${where}. Skip pure guesses.`);
        const accuracies = S.SUBJECTS.map((s) => {
            const rows = recent.map((t) => t.subjects?.[s]).filter((d) => d?.total);
            const total = rows.reduce((a, d) => a + d.total, 0);
            return { s, total, pct: S.accuracy(rows.reduce((a, d) => a + d.correct, 0), total), minutes: rows.filter((d) => d.minutes).reduce((a, d) => a + d.minutes, 0), timed: rows.filter((d) => d.minutes).reduce((a, d) => a + d.total, 0) };
        }).filter((r) => r.total);
        if (accuracies.length > 1) {
            const weakest = [...accuracies].sort((a, b) => a.pct - b.pct)[0];
            lines.push(`Weakest subject: ${cap(weakest.s)} at ${weakest.pct}% accuracy.`);
        }
        const timed = accuracies.filter((r) => r.timed);
        if (timed.length) lines.push(`Time per question: ${timed.map((r) => `${cap(r.s)} ${Math.round((r.minutes * 60) / r.timed)}s`).join(', ')}.`);
    }
    $('advice-list').innerHTML = (lines.length ? lines : ['Log a test to get advice.']).map((l) => `<li>${esc(l)}</li>`).join('');
}

function renderChapters(list) {
    const rows = S.weakChapters(list);
    $('chapter-list').innerHTML = rows.length
        ? rows.map((r) => `<li class="flex justify-between gap-2"><span>${esc(r.name)} <span class="text-gray-400 text-xs">${cap(r.subject)}</span></span><b class="text-red-500">${r.count}</b></li>`).join('')
        : '<li class="text-gray-400">Tag chapters on a result to see them here.</li>';
}

function renderTable(list) {
    $('analysis-table-body').innerHTML = [...list].reverse().map((t) => {
        const totals = S.mistakeTotals([t]);
        const score = S.score720(t);
        const percent = S.marksPercent(t) ?? S.accuracy(t.correct, t.totalQuestions);
        const color = percent >= 70 ? 'text-emerald-600 bg-emerald-50' : percent >= 50 ? 'text-yellow-600 bg-yellow-50' : 'text-red-600 bg-red-50';
        const cell = 'px-4 py-3 whitespace-nowrap text-sm';
        return `<tr>
            <td class="${cell}">${fmtDate(t.date)}<div class="text-xs text-gray-400">${esc(t.name || TYPES[t.type] || '')}</div></td>
            <td class="${cell}"><span class="px-2 py-1 rounded text-xs font-bold ${color}">${score === null ? `${percent}% acc.` : `${score}/720`}</span></td>
            <td class="${cell} text-emerald-600">${Number(t.correct) || 0}</td>
            <td class="${cell} text-red-500">${Number(S.hasMarks(t) ? t.wrong : t.incorrectUnattempted) || 0}</td>
            <td class="${cell} hidden md:table-cell">${S.hasMarks(t) ? Number(t.skipped) || 0 : '—'}</td>
            <td class="${cell} hidden md:table-cell">${totals.silly_mistake || 0}</td>
            <td class="${cell} hidden md:table-cell">${totals.conceptual_issue || 0}</td>
            <td class="${cell} text-center no-print">
                <button data-id="${esc(t.id)}" class="view-btn text-indigo-600 mx-2" title="Analyze"><i class="fas fa-chart-pie"></i></button>
                <button data-id="${esc(t.id)}" class="edit-btn text-gray-400 hover:text-yellow-600 mx-2" title="Edit"><i class="fas fa-pen"></i></button>
                <button data-id="${esc(t.id)}" class="delete-btn text-gray-400 hover:text-red-600 mx-2" title="Delete"><i class="fas fa-trash"></i></button>
            </td></tr>`;
    }).join('');
    $('no-data-msg').style.display = list.length ? 'none' : 'block';
    if (!list.length) $('individual-chart-container').classList.add('hidden');
}

function showTestChart(t) {
    $('individual-chart-container').classList.remove('hidden');
    $('individual-chart-title').textContent = `${fmtDate(t.date)} • Missed: ${t.incorrectUnattempted}`;
    const totals = S.mistakeTotals([t]);
    draw('individualTestChart', 'doughnut', { labels: CATEGORIES.map((c) => c.name), datasets: [{ data: CATEGORIES.map((c) => totals[c.id] || 0), backgroundColor: CATEGORIES.map((c) => c.color), borderWidth: 0 }] },
        { cutout: '70%', plugins: { legend: { position: 'right' } } });
}

function exportCsv() {
    // Prefix text that a spreadsheet would otherwise run as a formula.
    const cell = (v) => {
        let s = String(v ?? '');
        if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
        return `"${s.replace(/"/g, '""')}"`;
    };
    const head = ['Date', 'Name', 'Type', 'Total', 'Correct', 'Wrong', 'Skipped', 'Score (/720)', ...CATEGORIES.map((c) => c.name)];
    const rows = visibleTests().map((t) => {
        const m = S.mistakeTotals([t]);
        return [t.date, t.name || '', TYPES[t.type] || '', t.totalQuestions, t.correct, S.hasMarks(t) ? t.wrong : t.incorrectUnattempted, S.hasMarks(t) ? t.skipped : '', S.score720(t) ?? '', ...CATEGORIES.map((c) => m[c.id] || 0)];
    });
    const url = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'neet-results.csv' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Auth ---------- */

function setMode(login) {
    isLoginMode = login;
    $('auth-title').textContent = login ? 'Welcome Back' : 'Create Account';
    $('auth-submit-btn').textContent = login ? 'Log In' : 'Sign Up';
    $('auth-name-field').classList.toggle('hidden', login);
    $('auth-name').required = !login;
    $('forgot-password-btn').classList.toggle('hidden', !login);
    const on = 'flex-1 py-2.5 text-sm font-semibold rounded-lg transition-all shadow-sm bg-white text-gray-900';
    const off = 'flex-1 py-2.5 text-sm font-medium rounded-lg text-gray-500 hover:text-gray-700 transition-all';
    $('login-tab').className = login ? on : off;
    $('signup-tab').className = login ? off : on;
    $('auth-message').textContent = '';
}

const authError = (err) => (err.code === 'auth/account-exists-with-different-credential'
    ? 'An account already exists for this email with a different sign-in method.'
    : err.code === 'auth/operation-not-allowed' ? "This sign-in method isn't enabled yet." : err.message);

async function submitAuth(e) {
    e.preventDefault();
    const button = $('auth-submit-btn');
    button.disabled = true;
    try {
        const email = $('auth-email').value, password = $('auth-password').value;
        if (isLoginMode) await signInWithEmailAndPassword(auth, email, password);
        else {
            const name = $('auth-name').value.trim();
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            if (name) {
                await updateProfile(cred.user, { displayName: name }).then(() => showUser(cred.user)).catch(console.warn);
            }
        }
    } catch (err) {
        $('auth-message').textContent = authError(err);
    } finally {
        button.disabled = false;
    }
}

async function resetPassword() {
    const email = $('auth-email').value.trim();
    if (!email) { $('auth-message').textContent = 'Type your email above, then tap "Forgot password".'; return; }
    try {
        await sendPasswordResetEmail(auth, email);
        $('auth-message').textContent = 'If an account exists for that email, a reset link has been sent.';
    } catch (err) {
        $('auth-message').textContent = authError(err);
    }
}

async function socialSignIn(provider) {
    $('auth-message').textContent = '';
    try {
        await signInWithPopup(auth, provider);
    } catch (err) {
        if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code)) $('auth-message').textContent = authError(err);
    }
}

function showUser(user) {
    $('auth-status').innerHTML = `<i class="fas fa-user-circle mr-2"></i> ${esc(user.displayName || user.email)}`;
}

function onUser(user) {
    unsubscribe?.();
    unsubscribe = null;
    tests = [];
    $('auth-container').style.display = user ? 'none' : 'block';
    $('dashboard').style.display = user ? 'block' : 'none';
    $('auth-status-container').classList.toggle('hidden', !user);
    $('logout-btn').classList.toggle('hidden', !user);
    if (!user) return;
    resetForm();
    showUser(user);
    render();
    unsubscribe = onSnapshot(collection(db, `users/${user.uid}/testResults`), (snap) => {
        tests = snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => String(a.date).localeCompare(String(b.date)));
        render();
    }, (error) => { console.error(error); toast('Could not load your results. Check your connection.'); });
}

buildForm();
$('login-tab').addEventListener('click', () => setMode(true));
$('signup-tab').addEventListener('click', () => setMode(false));
$('auth-form').addEventListener('submit', submitAuth);
$('forgot-password-btn').addEventListener('click', resetPassword);
$('google-signin-btn').addEventListener('click', () => {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account' });
    socialSignIn(p);
});
$('yahoo-signin-btn').addEventListener('click', () => socialSignIn(new OAuthProvider('yahoo.com')));
$('logout-btn').addEventListener('click', () => signOut(auth));
$('result-form').addEventListener('submit', saveResult);
$('cancel-edit-btn').addEventListener('click', resetForm);
$('type-filter').addEventListener('change', (e) => { filter = e.target.value; $('individual-chart-container').classList.add('hidden'); render(); });
$('export-csv-btn').addEventListener('click', exportCsv);
$('print-btn').addEventListener('click', () => window.print());
$('target-form').addEventListener('submit', (e) => {
    e.preventDefault();
    try { localStorage.setItem(targetKey(), JSON.stringify({ score: int($('target-score').value), date: $('exam-date').value })); toast('Target saved on this device'); }
    catch { toast('This browser blocks saving'); }
    renderTarget();
});
$('analysis-table-body').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    const t = button && tests.find((x) => x.id === button.dataset.id);
    if (!t) return;
    if (button.classList.contains('view-btn')) showTestChart(t);
    else if (button.classList.contains('edit-btn')) startEdit(t);
    else confirmModal('Delete Result', 'This cannot be undone.', async () => {
        try {
            if (editingId === t.id) resetForm();
            await deleteDoc(doc(db, `users/${auth.currentUser.uid}/testResults`, t.id));
            toast('Deleted');
        } catch (error) { toast(error.message); }
    });
});
onAuthStateChanged(auth, onUser);
