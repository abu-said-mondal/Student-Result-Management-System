import json, subprocess, time, os
from playwright.sync_api import sync_playwright

ROOT = '/home/claude/srms'
SHOT = ROOT + '/screenshots'
srv = subprocess.Popen(['python3','-m','http.server','8765','--directory',ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
URL = 'http://localhost:8765/index.html'
results = []

def rec(tid, scenario, inp, expected, actual, ok):
    results.append(dict(id=tid, scenario=scenario, input=inp, expected=expected, actual=actual, status='Pass' if ok else 'FAIL'))
    print(('PASS ' if ok else 'FAIL '), tid, scenario, '|', actual)

BASE = dict(name='Ananya Sen', roll='IT2024015', reg='241230010015', dept='Information Technology', sem='3', year='2025-26')
SUBJ5 = [('Data Structures and Algorithms',100,86),('Web Technology',100,92),('Database Management Systems',100,78),('Computer Organization',100,71),('Discrete Mathematics',100,64)]

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width':1440,'height':1000}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: d.accept())
    page.goto(URL)

    def go(v): page.click(f'.nav-btn[data-view="{v}"]')
    def fill_info(d):
        page.fill('#name', d['name']); page.fill('#roll', d['roll']); page.fill('#reg', d['reg'])
        page.select_option('#dept', d['dept'] if d['dept'] else ''); page.select_option('#sem', d['sem'] if d['sem'] else '')
        page.fill('#year', d['year'])
    def set_subjects(subs):
        while page.locator('#subjectRows .sub-row').count() < len(subs): page.click('#addSubject')
        while page.locator('#subjectRows .sub-row').count() > len(subs): page.locator('#subjectRows .rm').last.click()
        rows = page.locator('#subjectRows .sub-row')
        for i,(n,mx,mk) in enumerate(subs):
            r = rows.nth(i)
            r.locator('.s-name').fill(n); r.locator('.s-max').fill(str(mx)); r.locator('.s-marks').fill(str(mk))
    def submit(): page.click('button[type=submit]')
    def result():
        v = page.locator('#resultCard .sum-box b').all_inner_texts()
        return dict(total=v[0], pct=v[1], avg=v[2], grade=v[3], status=v[4])
    def run(d, subs):
        go('entry'); page.click('#resetBtn'); fill_info(d); set_subjects(subs); submit(); page.wait_for_timeout(350)
    def nerr(): return page.locator('.field.invalid').count()

    # ---------- Screenshots: empty entry form ----------
    go('entry'); page.wait_for_timeout(400)
    page.screenshot(path=SHOT+'/fig02_entry_form_empty.png')

    # T4 empty fields
    submit(); page.wait_for_timeout(300)
    n = nerr(); shown = page.locator('#view-result').evaluate('e=>e.classList.contains("active")')
    page.screenshot(path=SHOT+'/fig07_validation_errors.png')
    rec('TC-04','Empty fields (blank form submitted)','All fields left blank','Validation errors shown; no result generated',
        f'{n} fields flagged; summary alert shown; result view active = {shown}', n>=15 and not shown and page.locator('#formAlert').is_visible())

    # ---------- T1 valid (sample) ----------
    page.click('#sampleBtn'); page.wait_for_timeout(200)
    page.locator('#view-entry').screenshot(path=SHOT+'/fig03_entry_filled.png')
    page.locator('#subjectRows').locator('xpath=../..').screenshot(path=SHOT+'/fig04_subject_marks.png') if False else None
    # subject card only
    page.locator('#view-entry .card').nth(1).screenshot(path=SHOT+'/fig04_subject_marks.png')
    submit(); page.wait_for_timeout(500)
    r = result()
    page.screenshot(path=SHOT+'/fig05_result_pass.png')
    rec('TC-01','Valid student details and marks','86, 92, 78, 71, 64 (each out of 100)','Total 391 / 500; 78.2%; avg 78.2; Grade A; PASS',
        f"Total {r['total']}; {r['pct']}; avg {r['avg']}; Grade {r['grade']}; {r['status']}",
        r['total']=='391 / 500' and r['pct']=='78.2%' and r['avg']=='78.2' and r['grade']=='A' and r['status']=='PASS')
    # save
    page.click('#saveBtn'); page.wait_for_timeout(200)

    # T2 maximum marks
    d = dict(BASE, name='Rohan Das', roll='IT2024021', reg='241230010021')
    run(d, [(n,100,100) for n,_,_ in SUBJ5]); r = result(); page.click('#saveBtn')
    rec('TC-02','Maximum marks in all subjects','100 in each of 5 subjects','Total 500 / 500; 100%; Grade O; PASS',
        f"Total {r['total']}; {r['pct']}; Grade {r['grade']}; {r['status']}", r['total']=='500 / 500' and r['pct']=='100%' and r['grade']=='O' and r['status']=='PASS')

    # T3 invalid marks
    go('entry'); page.click('#resetBtn'); fill_info(BASE); set_subjects([('Web Technology',100,105),('DBMS',100,-5),('OS',100,70),('CN',100,60),('DM',100,55)])
    submit(); page.wait_for_timeout(300)
    errs = page.locator('.s-marks').evaluate_all('els=>els.map(e=>e.closest(".field").querySelector(".err").textContent)')
    rec('TC-03','Invalid marks (above maximum / negative)','105 out of 100; -5 out of 100','Both fields rejected with messages; no result generated',
        f"Messages: “{errs[0]}” and “{errs[1]}”; result generated = {page.locator('#view-result').evaluate('e=>e.classList.contains(\"active\")')}",
        'Exceeds' in errs[0] and 'negative' in errs[1])

    # T3b non-numeric via number input type
    page.locator('.s-marks').nth(0).fill('0'); 
    typ = page.locator('.s-marks').first.get_attribute('type')
    rec('TC-03b','Non-numeric entry in marks field','Input type of marks field','Browser restricts the field to numeric input',
        f'Marks fields use type="{typ}", so letters cannot be entered', typ=='number')

    # T14 invalid format fields
    go('entry'); page.click('#resetBtn'); fill_info(dict(BASE, name='12345', year='2025-27', reg='12')); set_subjects(SUBJ5); submit(); page.wait_for_timeout(250)
    msgs = [page.locator(f'#{i}').locator('xpath=..').locator('.err').inner_text() for i in ('name','reg','year')]
    rec('TC-05','Invalid name, registration number and academic year','Name “12345”; Reg “12”; Year “2025-27”','Each field rejected with a format message',
        ' | '.join(msgs), all(msgs))

    # T15 duplicate subject
    go('entry'); page.click('#resetBtn'); fill_info(BASE); set_subjects([('Maths',100,60),('maths',100,70)]); submit(); page.wait_for_timeout(250)
    m = page.locator('.s-name').nth(1).locator('xpath=..').locator('.err').inner_text()
    rec('TC-06','Duplicate subject names','“Maths” and “maths”','Second subject rejected as duplicate', f'Message: “{m}”', 'Duplicate' in m)

    # T5 fail one subject
    d = dict(BASE, name='Sneha Roy', roll='IT2024033', reg='241230010033')
    run(d, [('Web Technology',100,35),('DBMS',100,90),('OS',100,90),('CN',100,90),('DM',100,90)]); r = result()
    page.screenshot(path=SHOT+'/fig06_result_fail.png'); page.click('#saveBtn')
    rec('TC-07','Pass/Fail – one subject below 40%','35, 90, 90, 90, 90','Overall 79%, but status FAIL and Grade F',
        f"{r['pct']}; Grade {r['grade']}; {r['status']}", r['pct']=='79%' and r['grade']=='F' and r['status']=='FAIL')

    # boundary 40 and 39
    run(dict(BASE,roll='B40'), [(n,100,40) for n,_,_ in SUBJ5]); r = result()
    rec('TC-08','Pass boundary – exactly 40%','40 in each subject','40%; Grade C; PASS', f"{r['pct']}; Grade {r['grade']}; {r['status']}", r['pct']=='40%' and r['grade']=='C' and r['status']=='PASS')
    run(dict(BASE,roll='B39'), [(n,100,39) for n,_,_ in SUBJ5]); r = result()
    rec('TC-09','Fail boundary – 39%','39 in each subject','39%; Grade F; FAIL', f"{r['pct']}; Grade {r['grade']}; {r['status']}", r['pct']=='39%' and r['grade']=='F' and r['status']=='FAIL')

    # grade scale
    for tid, mk, eg in [('TC-10a',95,'O'),('TC-10b',85,'A+'),('TC-10c',75,'A'),('TC-10d',65,'B+'),('TC-10e',55,'B'),('TC-10f',45,'C')]:
        run(dict(BASE,roll='G'+str(mk)), [('Subject',100,mk)]); r = result()
        rec(tid, f'Grade calculation – {mk}%', f'Single subject, {mk}/100', f'Grade {eg}; PASS', f"{r['pct']}; Grade {r['grade']}; {r['status']}", r['grade']==eg and r['status']=='PASS')
    for tid, mk, eg in [('TC-10g',90,'O'),('TC-10h',80,'A+'),('TC-10i',70,'A'),('TC-10j',60,'B+'),('TC-10k',50,'B')]:
        run(dict(BASE,roll='G'+str(mk)), [('Subject',100,mk)]); r = result()
        rec(tid, f'Grade boundary – exactly {mk}%', f'Single subject, {mk}/100', f'Grade {eg}', f"{r['pct']}; Grade {r['grade']}", r['grade']==eg)

    # percentage with differing max marks
    run(dict(BASE,roll='PM1'), [('Lab',50,45),('Theory',100,70)]); r = result()
    rec('TC-11','Percentage with different maximum marks','45 / 50 and 70 / 100','Total 115 / 150; 76.67%; avg 57.5; Grade A',
        f"Total {r['total']}; {r['pct']}; avg {r['avg']}; Grade {r['grade']}", r['total']=='115 / 150' and r['pct']=='76.67%' and r['avg']=='57.5' and r['grade']=='A')

    # reset
    go('entry'); page.click('#sampleBtn'); page.click('#resetBtn'); page.wait_for_timeout(200)
    vals = [page.input_value(s) for s in ('#name','#roll','#reg','#year','#dept','#sem')]
    rows = page.locator('#subjectRows .sub-row').count(); marks = page.locator('.s-marks').evaluate_all('e=>e.every(x=>x.value==="")')
    rec('TC-12','Reset functionality','Sample data loaded, then “Reset Form” clicked','All fields empty; five blank subject rows; result hidden',
        f"Text/select fields empty = {all(v=='' for v in vals)}; rows = {rows}; marks empty = {marks}; result hidden = {page.locator('#resultWrap').is_hidden()}",
        all(v=='' for v in vals) and rows==5 and marks and page.locator('#resultWrap').is_hidden())

    # print
    page.click('#sampleBtn'); submit(); page.wait_for_timeout(300)
    page.evaluate('window.__p=0; window.print=()=>{window.__p++}; null'); page.click('#printBtn'); called = page.evaluate('window.__p')
    page.emulate_media(media='print')
    vis = dict(side=page.locator('#sidebar').is_visible(), card=page.locator('#resultCard').is_visible(), form=page.locator('#view-entry').is_visible(), btns=page.locator('#printBtn').is_visible())
    page.pdf(path='/home/claude/print_output.pdf', format='A4', print_background=True)
    page.emulate_media(media='screen')
    rec('TC-13','Print result','“Print Result” clicked; print stylesheet applied (print media emulation)','window.print() invoked; only the result sheet is visible in print layout',
        f"print() calls = {called}; in print media: sidebar visible = {vis['side']}, result sheet visible = {vis['card']}, entry form visible = {vis['form']}, action buttons visible = {vis['btns']}",
        called==1 and not vis['side'] and vis['card'] and not vis['form'] and not vis['btns'])

    # persistence
    page.click('#saveBtn'); page.wait_for_timeout(200)
    n_before = len(json.loads(page.evaluate('localStorage.getItem("srms.records.v1")')))
    page.reload(); go('records'); page.wait_for_timeout(300)
    n_after = page.locator('#recordsTable tbody tr').count()
    stored = len(json.loads(page.evaluate('localStorage.getItem("srms.records.v1")')))
    rec('TC-14','Data persistence after page reload','Results saved, then browser page reloaded','Saved records still listed after reload',
        f'{n_before} records saved; after reload table shows {n_after} rows; Local Storage holds {stored}', n_after==n_before==stored and n_after==3)

    # duplicate save updates
    cnt0 = n_after
    go('entry'); page.click('#resetBtn'); fill_info(BASE); set_subjects(SUBJ5); submit(); page.wait_for_timeout(250); page.click('#saveBtn'); page.wait_for_timeout(200)
    go('records'); cnt1 = page.locator('#recordsTable tbody tr').count()
    rec('TC-15','Saving the same roll number and semester again','Same roll number and semester saved a second time','Existing record updated; no duplicate row',
        f'Rows before = {cnt0}; after = {cnt1}', cnt1==cnt0)

    # search
    page.fill('#search','sneha'); page.wait_for_timeout(200); sr = page.locator('#recordsTable tbody tr').count()
    rec('TC-16','Search saved records','Search text “sneha”','Only the matching record is listed', f'{sr} row(s) shown', sr==1)
    page.fill('#search','')

    # records screenshot & dashboard
    page.wait_for_timeout(2900); page.screenshot(path=SHOT+'/fig08_saved_records.png')
    go('dashboard'); page.wait_for_timeout(1000); page.screenshot(path=SHOT+'/fig01_dashboard.png')

    # delete
    go('records'); before = page.locator('#recordsTable tbody tr').count()
    page.locator('button[data-act=del]').first.click(); page.wait_for_timeout(200)
    after = page.locator('#recordsTable tbody tr').count()
    rec('TC-17','Delete a saved record','“Delete” clicked and confirmed','Record removed from table and storage', f'Rows before = {before}; after = {after}', after==before-1)

    # responsive
    m = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2)
    mp = m.new_page(); mp.on('dialog', lambda d:d.accept()); mp.goto(URL)
    mp.click('.nav-btn[data-view="entry"]'); mp.click('#sampleBtn'); mp.click('button[type=submit]'); mp.wait_for_timeout(400)
    ow = mp.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    mp.screenshot(path=SHOT+'/fig09_mobile_result.png', full_page=False)
    mp.click('.nav-btn[data-view="entry"]'); ow2 = mp.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    mp.screenshot(path=SHOT+'/fig10_mobile_entry.png')
    rec('TC-18','Responsive layout (mobile viewport 390 × 844)','Entry form and result sheet at 390 px width','No horizontal page scrolling; layout adapts',
        f'No horizontal overflow on result view = {ow}; on entry view = {ow2}', ow and ow2)
    t = b.new_context(viewport={'width':820,'height':1100}); tp = t.new_page(); tp.goto(URL)
    tp.click('.nav-btn[data-view="entry"]'); ot = tp.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    rec('TC-19','Responsive layout (tablet viewport 820 × 1100)','Entry form at 820 px width','No horizontal page scrolling', f'No horizontal overflow = {ot}', ot)

    rec('TC-20','JavaScript console errors during the whole test run','All scenarios above','No uncaught exceptions', f'{len(errors)} uncaught exceptions', len(errors)==0)
    b.close()
srv.terminate()
json.dump(results, open('/home/claude/test_results.json','w'), indent=1)
print(sum(r['status']=='Pass' for r in results), '/', len(results))
