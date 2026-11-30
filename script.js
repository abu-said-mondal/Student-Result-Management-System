/* ===== Student Result Management System – Application Logic ===== */
(function () {
  'use strict';

  /* ---------- Configuration ---------- */
  var STORAGE_KEY = 'srms.records.v1';
  var PASS_PERCENT = 40;          // minimum % per subject and overall
  var MAX_SUBJECTS = 10;
  var DEFAULT_ROWS = 5;

  // Grading scale (checked from the top; first match wins)
  var GRADES = [
    { min: 90, grade: 'O',  remark: 'Outstanding',  label: '90 – 100' },
    { min: 80, grade: 'A+', remark: 'Excellent',    label: '80 – 89.99' },
    { min: 70, grade: 'A',  remark: 'Very Good',    label: '70 – 79.99' },
    { min: 60, grade: 'B+', remark: 'Good',         label: '60 – 69.99' },
    { min: 50, grade: 'B',  remark: 'Above Average',label: '50 – 59.99' },
    { min: 40, grade: 'C',  remark: 'Satisfactory', label: '40 – 49.99' },
    { min: 0,  grade: 'F',  remark: 'Fail',         label: 'Below 40' }
  ];

  var SAMPLE = {
    name: 'Ananya Sen', roll: 'IT2024015', reg: '241230010015',
    dept: 'Information Technology', sem: '3', year: '2025-26',
    subjects: [
      ['Data Structures and Algorithms', 100, 86], ['Web Technology', 100, 92],
      ['Database Management Systems', 100, 78], ['Computer Organization', 100, 71],
      ['Discrete Mathematics', 100, 64]
    ]
  };

  /* ---------- Helpers ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function round2(n) { return Math.round(n * 100) / 100; }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* ---------- Local Storage ---------- */
  function loadRecords() {
    try {
      var data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  }
  function saveRecords(list) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); return true; }
    catch (e) { toast('Could not save: browser storage unavailable.'); return false; }
  }

  /* ---------- Core calculation ---------- */
  function gradeFor(pct) {
    for (var i = 0; i < GRADES.length; i++) if (pct >= GRADES[i].min) return GRADES[i];
    return GRADES[GRADES.length - 1];
  }

  function calculate(subjects) {
    var total = 0, max = 0, failed = [];
    subjects.forEach(function (s) {
      total += s.marks; max += s.max;
      s.percent = round2(s.marks / s.max * 100);
      s.pass = s.percent >= PASS_PERCENT;
      if (!s.pass) failed.push(s.name);
    });
    var pct = round2(total / max * 100);
    var pass = failed.length === 0 && pct >= PASS_PERCENT;
    var g = pass ? gradeFor(pct) : GRADES[GRADES.length - 1];   // any failure => grade F
    return {
      total: round2(total), max: max, percentage: pct,
      average: round2(total / subjects.length),
      grade: g.grade, remark: g.remark,
      status: pass ? 'PASS' : 'FAIL', failedSubjects: failed
    };
  }

  /* ---------- Navigation ---------- */
  var TITLES = {
    dashboard: ['Dashboard', 'Overview of saved results and the grading scheme'],
    entry:     ['Enter Marks', 'Provide student details and subject-wise marks'],
    result:    ['Result Sheet', 'Generated academic result'],
    records:   ['Saved Records', 'Results stored in this browser']
  };
  function show(view) {
    $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
    $$('.nav-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    $('#pageTitle').textContent = TITLES[view][0];
    $('#pageSub').textContent = TITLES[view][1];
    if (view === 'dashboard') renderDashboard();
    if (view === 'records') renderRecords();
    window.scrollTo(0, 0);
  }

  /* ---------- Form construction ---------- */
  function buildSemesters() {
    var sel = $('#sem');
    for (var i = 1; i <= 8; i++) sel.insertAdjacentHTML('beforeend', '<option value="' + i + '">Semester ' + i + '</option>');
  }

  function addRow(name, max, marks) {
    var wrap = $('#subjectRows');
    if (wrap.children.length >= MAX_SUBJECTS) { toast('Maximum ' + MAX_SUBJECTS + ' subjects allowed.'); return; }
    var row = document.createElement('div');
    row.className = 'sub-row';
    row.innerHTML =
      '<span class="idx"></span>' +
      '<div class="field f-name"><input type="text" class="s-name" placeholder="Subject name" aria-label="Subject name" value="' + esc(name || '') + '"><small class="err"></small></div>' +
      '<div class="field"><input type="number" class="s-max" min="1" max="1000" step="any" aria-label="Maximum marks" value="' + (max || 100) + '"><small class="err"></small></div>' +
      '<div class="field"><input type="number" class="s-marks" min="0" step="any" placeholder="0" aria-label="Marks obtained" value="' + (marks === undefined ? '' : marks) + '"><small class="err"></small></div>' +
      '<button type="button" class="rm" title="Remove subject" aria-label="Remove subject">&times;</button>';
    wrap.appendChild(row);
    renumber();
  }
  function renumber() {
    $$('#subjectRows .sub-row').forEach(function (r, i) { $('.idx', r).textContent = i + 1; });
  }
  function resetRows() {
    $('#subjectRows').innerHTML = '';
    for (var i = 0; i < DEFAULT_ROWS; i++) addRow();
  }

  /* ---------- Validation ---------- */
  function setErr(input, msg) {
    var box = input.closest('.field');
    if (box) { box.classList.toggle('invalid', !!msg); $('.err', box).textContent = msg || ''; }
  }
  function clearErrors() {
    $$('.field').forEach(function (f) { f.classList.remove('invalid'); $('.err', f).textContent = ''; });
    $('#formAlert').hidden = true;
  }

  function validateForm() {
    clearErrors();
    var errors = 0;
    function bad(el, msg) { setErr(el, msg); errors++; }

    var name = $('#name').value.trim(), roll = $('#roll').value.trim(), reg = $('#reg').value.trim();
    var dept = $('#dept').value, sem = $('#sem').value, year = $('#year').value.trim();

    if (!name) bad($('#name'), 'Student name is required.');
    else if (!/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(name)) bad($('#name'), 'Use letters, spaces, . \' - only (2–60 characters).');

    if (!roll) bad($('#roll'), 'Roll number is required.');
    else if (!/^[A-Za-z0-9\/-]{1,20}$/.test(roll)) bad($('#roll'), 'Letters, digits, / and - only (max 20).');

    if (!reg) bad($('#reg'), 'Registration number is required.');
    else if (!/^[A-Za-z0-9\/-]{5,20}$/.test(reg)) bad($('#reg'), 'Enter 5–20 letters/digits.');

    if (!dept) bad($('#dept'), 'Select a department.');
    if (!sem) bad($('#sem'), 'Select a semester.');

    var ym = /^(\d{4})-(\d{2})$/.exec(year);
    if (!year) bad($('#year'), 'Academic year is required.');
    else if (!ym || (+ym[1] + 1) % 100 !== +ym[2]) bad($('#year'), 'Use the format 2025-26.');

    // Subjects
    var subjects = [], seen = {};
    $$('#subjectRows .sub-row').forEach(function (row) {
      var nEl = $('.s-name', row), mxEl = $('.s-max', row), mkEl = $('.s-marks', row);
      var sn = nEl.value.trim(), mx = mxEl.value.trim(), mk = mkEl.value.trim();

      if (!sn) bad(nEl, 'Required.');
      else if (sn.length > 50) bad(nEl, 'Max 50 characters.');
      else if (seen[sn.toLowerCase()]) bad(nEl, 'Duplicate subject.');
      else seen[sn.toLowerCase()] = true;

      var mxv = Number(mx), mkv = Number(mk), maxOk = true;
      if (mx === '' || isNaN(mxv) || mxv < 1 || mxv > 1000) { bad(mxEl, '1–1000.'); maxOk = false; }

      if (mk === '') bad(mkEl, 'Required.');
      else if (isNaN(mkv)) bad(mkEl, 'Enter a number.');
      else if (mkv < 0) bad(mkEl, 'Cannot be negative.');
      else if (maxOk && mkv > mxv) bad(mkEl, 'Exceeds maximum (' + mxv + ').');

      subjects.push({ name: sn, max: mxv, marks: mkv });
    });

    if (!subjects.length) { errors++; $('#formAlert').textContent = 'Add at least one subject.'; $('#formAlert').hidden = false; }
    if (errors) {
      var a = $('#formAlert');
      if (subjects.length) a.textContent = 'Please correct the ' + errors + ' highlighted field' + (errors > 1 ? 's' : '') + ' and try again.';
      a.hidden = false;
      var first = $('.field.invalid input, .field.invalid select');
      if (first) first.focus();
      return null;
    }
    return { name: name, roll: roll.toUpperCase(), reg: reg, dept: dept, sem: sem, year: year, subjects: subjects };
  }

  /* ---------- Result rendering ---------- */
  var current = null;   // result currently displayed

  function renderResult(rec) {
    var pass = rec.status === 'PASS';
    var rows = rec.subjects.map(function (s, i) {
      return '<tr class="' + (s.pass ? '' : 'row-fail') + '"><td>' + (i + 1) + '</td><td>' + esc(s.name) + '</td>' +
        '<td class="num">' + s.max + '</td><td class="num">' + s.marks + '</td><td class="num">' + s.percent + '%</td>' +
        '<td><span class="badge ' + (s.pass ? 'pass' : 'fail') + '">' + (s.pass ? 'PASS' : 'FAIL') + '</span></td></tr>';
    }).join('');
    var note = pass ? '' : '<p class="hint" style="color:var(--bad)">Subjects below ' + PASS_PERCENT + '%: ' + esc(rec.failedSubjects.join(', ') || 'none (overall percentage below ' + PASS_PERCENT + '%)') + '.</p>';

    $('#resultCard').innerHTML =
      '<div class="sheet-head"><div><h2>Provisional Result Sheet</h2><p>Semester ' + esc(rec.sem) + ' &bull; Academic Year ' + esc(rec.year) + '</p></div>' +
      '<span class="badge ' + (pass ? 'pass' : 'fail') + '" style="font-size:.95rem;padding:6px 18px">' + rec.status + '</span></div>' +
      '<div class="sheet-body">' +
      '<div class="info-grid">' +
        '<div><small>Student Name</small><b>' + esc(rec.name) + '</b></div>' +
        '<div><small>Roll Number</small><b>' + esc(rec.roll) + '</b></div>' +
        '<div><small>Registration No.</small><b>' + esc(rec.reg) + '</b></div>' +
        '<div><small>Department</small><b>' + esc(rec.dept) + '</b></div>' +
        '<div><small>Semester</small><b>' + esc(rec.sem) + '</b></div>' +
        '<div><small>Academic Year</small><b>' + esc(rec.year) + '</b></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Subject</th><th class="num">Max</th><th class="num">Obtained</th><th class="num">Percent</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="summary">' +
        '<div class="sum-box"><small>Total Marks</small><b>' + rec.total + ' / ' + rec.max + '</b></div>' +
        '<div class="sum-box"><small>Percentage</small><b>' + rec.percentage + '%</b></div>' +
        '<div class="sum-box"><small>Average</small><b>' + rec.average + '</b></div>' +
        '<div class="sum-box"><small>Grade</small><b>' + rec.grade + '</b></div>' +
        '<div class="sum-box ' + (pass ? 'pass' : 'fail') + '"><small>Status</small><b>' + rec.status + '</b></div>' +
      '</div>' + note +
      '<div class="sheet-foot"><span>Generated on ' + esc(rec.date) + '</span><span>Remark: ' + esc(rec.remark) + '</span></div></div>';
    $('#resultEmpty').hidden = true;
    $('#resultWrap').hidden = false;
  }

  /* ---------- Dashboard ---------- */
  function renderDashboard() {
    var recs = loadRecords();
    var passed = recs.filter(function (r) { return r.status === 'PASS'; }).length;
    var avg = recs.length ? round2(recs.reduce(function (a, r) { return a + r.percentage; }, 0) / recs.length) : 0;
    var top = recs.length ? Math.max.apply(null, recs.map(function (r) { return r.percentage; })) : 0;
    $('#stats').innerHTML =
      stat('Total Records', recs.length, '') + stat('Passed', passed, 'ok') +
      stat('Failed', recs.length - passed, 'bad') + stat('Average %', avg + '%', 'warn') ;
    // grade chart
    var counts = {}; GRADES.forEach(function (g) { counts[g.grade] = 0; });
    recs.forEach(function (r) { counts[r.grade] = (counts[r.grade] || 0) + 1; });
    var peak = Math.max.apply(null, Object.keys(counts).map(function (k) { return counts[k]; }).concat(1));
    $('#gradeChart').innerHTML = GRADES.map(function (g) {
      return '<div class="bar-col ' + (g.grade === 'F' ? 'f' : '') + '"><span>' + counts[g.grade] + '</span>' +
        '<div class="bar" style="height:' + (counts[g.grade] / peak * 100) + '%"></div><em>' + g.grade + '</em></div>';
    }).join('');
    $('#gradeTable tbody').innerHTML = GRADES.map(function (g) {
      return '<tr><td>' + g.label + '</td><td><span class="grade-tag">' + g.grade + '</span></td><td>' + g.remark + '</td></tr>';
    }).join('');
    function stat(l, v, c) { return '<div class="stat ' + c + '"><small>' + l + '</small><b>' + v + '</b></div>'; }
  }

  /* ---------- Records table ---------- */
  function renderRecords() {
    var q = $('#search').value.trim().toLowerCase();
    var recs = loadRecords().filter(function (r) {
      return !q || (r.name + ' ' + r.roll + ' ' + r.dept).toLowerCase().indexOf(q) !== -1;
    });
    $('#recordsTable tbody').innerHTML = recs.map(function (r) {
      return '<tr><td>' + esc(r.roll) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.dept) + '</td><td>' + esc(r.sem) + '</td>' +
        '<td>' + r.percentage + '%</td><td><span class="grade-tag">' + r.grade + '</span></td>' +
        '<td><span class="badge ' + (r.status === 'PASS' ? 'pass' : 'fail') + '">' + r.status + '</span></td>' +
        '<td><div class="btn-row"><button class="btn outline sm" data-act="view" data-id="' + r.id + '">View</button>' +
        '<button class="btn danger-outline sm" data-act="del" data-id="' + r.id + '">Delete</button></div></td></tr>';
    }).join('');
    $('#recordsEmpty').hidden = recs.length > 0;
  }

  /* ---------- Actions ---------- */
  function onSubmit(e) {
    e.preventDefault();
    var data = validateForm();
    if (!data) return;
    var calc = calculate(data.subjects);
    current = Object.assign({ id: 'r' + Date.now(), date: new Date().toLocaleString('en-IN') }, data, calc);
    renderResult(current);
    show('result');
  }

  function onSave() {
    if (!current) return;
    var list = loadRecords();
    // one record per roll number + semester: update if it already exists
    var idx = list.findIndex(function (r) { return r.roll === current.roll && r.sem === current.sem; });
    if (idx >= 0) { current.id = list[idx].id; list[idx] = current; } else list.push(current);
    if (saveRecords(list)) toast(idx >= 0 ? 'Existing record updated.' : 'Result saved successfully.');
  }

  function onReset() {
    clearErrors();
    resetRows();
    current = null;
    $('#resultWrap').hidden = true;
    $('#resultEmpty').hidden = false;
    toast('Form cleared.');
  }

  function loadSample() {
    clearErrors();
    $('#name').value = SAMPLE.name; $('#roll').value = SAMPLE.roll; $('#reg').value = SAMPLE.reg;
    $('#dept').value = SAMPLE.dept; $('#sem').value = SAMPLE.sem; $('#year').value = SAMPLE.year;
    $('#subjectRows').innerHTML = '';
    SAMPLE.subjects.forEach(function (s) { addRow(s[0], s[1], s[2]); });
  }

  function onRecordClick(e) {
    var btn = e.target.closest('button[data-act]');
    if (!btn) return;
    var list = loadRecords();
    if (btn.dataset.act === 'view') {
      var rec = list.find(function (r) { return r.id === btn.dataset.id; });
      if (rec) { current = rec; renderResult(rec); show('result'); }
    } else if (confirm('Delete this record permanently?')) {
      saveRecords(list.filter(function (r) { return r.id !== btn.dataset.id; }));
      renderRecords(); toast('Record deleted.');
    }
  }

  /* ---------- Init ---------- */
  function init() {
    buildSemesters();
    resetRows();
    $$('.nav-btn').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.view); }); });
    $$('[data-goto]').forEach(function (b) { b.addEventListener('click', function () { show(b.dataset.goto); }); });
    $('#quickNew').addEventListener('click', function () { show('entry'); });
    $('#resultForm').addEventListener('submit', onSubmit);
    $('#resetBtn').addEventListener('click', function (e) { e.preventDefault(); $('#resultForm').reset(); onReset(); });
    $('#addSubject').addEventListener('click', function () { addRow(); });
    $('#sampleBtn').addEventListener('click', loadSample);
    $('#subjectRows').addEventListener('click', function (e) {
      if (!e.target.classList.contains('rm')) return;
      if ($('#subjectRows').children.length <= 1) { toast('At least one subject is required.'); return; }
      e.target.closest('.sub-row').remove(); renumber();
    });
    $('#saveBtn').addEventListener('click', onSave);
    $('#printBtn').addEventListener('click', function () { window.print(); });
    $('#search').addEventListener('input', renderRecords);
    $('#recordsTable').addEventListener('click', onRecordClick);
    $('#clearAll').addEventListener('click', function () {
      if (loadRecords().length && confirm('Delete ALL saved records?')) { saveRecords([]); renderRecords(); toast('All records cleared.'); }
    });
    // clear an error as soon as the user edits that field
    document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('.field')) setErr(e.target, ''); });
    renderDashboard();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
