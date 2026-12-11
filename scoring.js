/* Shared NEET scoring helpers, used by index.html and dashboard.html. */
(function (root) {
    const SUBJECTS = ['physics', 'chemistry', 'biology'];

    // Indicative bands only; real ranks change every year.
    const RANK_TABLE = [
        { min: 95, rank: 'Top 100', pct: '99.99+' },
        { min: 90, rank: 'Top 1,000', pct: '99.9+' },
        { min: 80, rank: 'Top 10,000', pct: '99.5+' },
        { min: 70, rank: 'Top 30,000', pct: '98.5+' },
        { min: 60, rank: 'Top 75,000', pct: '96+' },
        { min: 50, rank: '~1.5 Lakh', pct: '90+' },
        { min: -Infinity, rank: '2 Lakh+', pct: 'Below 90' },
    ];
    const rankBand = (percent) => RANK_TABLE.find((r) => percent >= r.min);

    // NEET marking: +4 correct, -1 wrong, 0 skipped.
    const marks = (correct, wrong) => correct * 4 - wrong;

    // Results saved before the upgrade have no wrong/skipped split.
    const hasMarks = (t) => Number.isFinite(t.wrong) && t.totalQuestions > 0;
    const marksPercent = (t) => (hasMarks(t) ? (marks(t.correct, t.wrong) / (t.totalQuestions * 4)) * 100 : null);
    const score720 = (t) => (hasMarks(t) ? Math.round(marksPercent(t) * 7.2) : null);
    const accuracy = (correct, total) => (total ? Math.round((correct / total) * 100) : 0);
    const isFullMock = (t) => t.type === 'full' && t.totalQuestions >= 180 && hasMarks(t);

    // Average of the last three full mocks (input sorted oldest first).
    function projectedScore(tests) {
        const mocks = tests.filter(isFullMock).slice(-3);
        if (!mocks.length) return null;
        const percent = mocks.reduce((s, t) => s + marksPercent(t), 0) / mocks.length;
        return { percent, score: Math.round(percent * 7.2), count: mocks.length, ...rankBand(percent) };
    }

    function mistakeTotals(tests) {
        const totals = {};
        tests.forEach((t) => {
            const parts = t.subjects ? SUBJECTS.map((s) => t.subjects[s]) : [t];
            parts.forEach((p) => {
                Object.entries((p && p.mistakeBreakdown) || {}).forEach(([k, v]) => {
                    totals[k] = (totals[k] || 0) + (Number(v) || 0);
                });
            });
        });
        return totals;
    }

    function weakChapters(tests, limit = 5) {
        const map = new Map();
        tests.forEach((t) => SUBJECTS.forEach((s) => {
            ((t.subjects && t.subjects[s] && t.subjects[s].chapters) || []).forEach((c) => {
                const key = s + '|' + c.name.trim().toLowerCase();
                const row = map.get(key) || { subject: s, name: c.name.trim(), count: 0 };
                row.count += Number(c.count) || 0;
                map.set(key, row);
            });
        }));
        return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
    }

    const api = { SUBJECTS, RANK_TABLE, rankBand, marks, hasMarks, marksPercent, score720, accuracy, isFullMock, projectedScore, mistakeTotals, weakChapters };
    if (typeof module !== 'undefined') module.exports = api;
    else root.Scoring = api;
})(this);
