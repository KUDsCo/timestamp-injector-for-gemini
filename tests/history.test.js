const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');

const id = 'abcdef0123456789';
const iso = '2026-11-25T02:31:43.123456Z';
const seconds = Math.floor(Date.parse(iso) / 1000);
const modern = (key = id) => `<div id="${key}"><div>
    <section data-test-id="user-query"><div>Question</div></section>
    <section data-test-id="model-response"><div data-model-response-turn-id="r_${key}">Answer</div></section>
</div></div>`;
const history = (key = id, timestamp = iso) => ({
    data: { viewer: { conversationTurns: { edges: [{ node: {
        currentTurnIdentifiers: { requestId: 'r_' + key },
        parentTurnIdentifiers: { parentRequestId: 'r_1234' },
        timestamp
    } }] } } }, path: []
});
function page(html, saved) {
    const { window, document } = parseHTML('<html><body>' + html + '</body></html>');
    Object.defineProperty(document, 'readyState', { value: 'loading' });
    const frames = [];
    let notify;
    const chrome = saved && {
        storage: {
            sync: { get: (defaults, cb) => queueMicrotask(() => cb({ ...defaults, ...saved })) },
            onChanged: { addListener: fn => { notify = fn; } }
        },
        runtime: {
            getURL: file => 'chrome-extension://test/' + file,
            onMessage: { addListener() {} }
        }
    };
    const ctx = vm.createContext({
        chrome,
        window, document, MutationObserver: window.MutationObserver, CustomEvent: window.CustomEvent,
        requestAnimationFrame: fn => frames.push(fn)
    });
    for (const script of ['content', 'inject']) {
        vm.runInContext(fs.readFileSync(`${__dirname}/../extension/${script}.js`, 'utf8'), ctx);
    }
    document.dispatchEvent(new window.Event('DOMContentLoaded'));
    return {
        document,
        change(values) {
            notify(Object.fromEntries(Object.entries(values).map(([k, newValue]) => [k, { newValue }])), 'sync');
        },
        parse: vm.runInContext('JSON.parse', ctx),
        times() {
            while (frames.length) frames.shift()();
            return Array.from(document.querySelectorAll('time.gemini-timestamp'), t => Number(t.dataset.timestamp));
        }
    };
}

test('history navigation renders a searchable time under both messages only once', () => {
    const p = page(modern() + modern('1234'));
    p.parse(JSON.stringify(history()));
    p.parse(JSON.stringify([history()]));
    assert.deepEqual(p.times(), [seconds, seconds]);
    const sections = p.document.querySelectorAll('section');
    for (const el of [sections[0], sections[1]]) {
        assert.match(el.lastElementChild.textContent, /^\d{4}\/\d\d\/\d\d \d\d:\d\d:43$/);
    }
});

test('direct load joins preload chunks by request, including the closing bracket', () => {
    const chunk = JSON.stringify([history()]);
    const tag = events => '<script type="application/json" data-bg3-relay-preload>' +
        JSON.stringify({ events }) + '</script>';
    const p = page(tag([{ id: 'a', kind: 'chunk', chunk: chunk.slice(0, -1) }]) +
        tag([{ id: 'b', kind: 'chunk', chunk: 'invalid' }, { id: 'a', kind: 'chunk', chunk: ']' },
             { id: 'a', kind: 'complete' }]) + modern());
    assert.deepEqual(p.times(), [seconds, seconds]);
});

test('missing or invalid history never falls back to the page time', () => {
    const p = page(modern());
    for (const stamp of [null, '2026', 'yesterday', '1970-01-01T00:00:00Z']) {
        p.parse(JSON.stringify(history(id, stamp)));
    }
    p.parse(JSON.stringify(history('1234')));
    assert.deepEqual(p.times(), []);
});

test('old array history and legacy message elements still render', () => {
    const p = page(`<div class="conversation-container" id="${id}"><user-query></user-query><model-response></model-response></div>`);
    p.parse(JSON.stringify([[['c_abc', 'r_' + id], null, null, null, [seconds, 123], null, null, null]]));
    assert.deepEqual(p.times(), [seconds, seconds]);
});

test('a recycled turn must not retain a previous time', async () => {
    const p = page(modern());
    p.parse(JSON.stringify(history()));
    assert.equal(p.times().length, 2);
    p.document.getElementById(id).id = '1234';
    await Promise.resolve();
    assert.deepEqual(p.times(), []);
    p.parse(JSON.stringify(history('1234', '2026-11-25T02:32:43Z')));
    assert.deepEqual(p.times(), [seconds + 60, seconds + 60]);
});

test('late action toolbar leaves one timestamp below the answer', async () => {
    const p = page(modern());
    p.parse(JSON.stringify(history()));
    assert.deepEqual(p.times(), [seconds, seconds]);
    const model = p.document.querySelector('[data-test-id="model-response"]');
    model.append(p.document.createElement('div'));
    await Promise.resolve();
    assert.deepEqual(p.times(), [seconds, seconds]);
    assert.equal(model.lastElementChild.tagName, 'TIME');
});

test('independent history pages and a question without an answer', () => {
    const p = page(modern() + '<div id="1234"><section data-test-id="user-query"></section></div>');
    p.parse(JSON.stringify(history()));
    assert.deepEqual(p.times(), [seconds, seconds]);
    p.parse(JSON.stringify(history('1234', '2026-11-25T02:32:43Z')));
    assert.deepEqual(p.times(), [seconds, seconds, seconds + 60]);
});

test('font and italic settings are independent for existing and later turns', async () => {
    const p = page(modern() + modern('1234'), { fontSize: '1rem' });
    p.parse(JSON.stringify(history()));
    await Promise.resolve();
    function check(font, style, count = 2) {
        assert.equal(p.times().length, count);
        for (const el of p.document.querySelectorAll('time')) {
            assert.equal(el.style.fontFamily, font);
            assert.equal(el.style.fontStyle, style);
            assert.equal(el.style.fontSize, '1rem');
        }
    }
    check('inherit', 'italic');
    p.change({ italic: false });
    check('inherit', 'normal');
    p.change({ fontFamily: 'Georgia, serif' });
    p.parse(JSON.stringify(history('1234')));
    check('Georgia, serif', 'normal', 4);
    p.change({ italic: true });
    check('Georgia, serif', 'italic', 4);
    p.change({ fontFamily: 'inherit' });
    check('inherit', 'italic', 4);
});

test('saved typography applies to legacy history immediately', async () => {
    const p = page(`<div class="conversation-container" id="${id}"><user-query></user-query></div>`,
        { italic: false, fontFamily: 'monospace' });
    p.parse(JSON.stringify([[['c_abc', 'r_' + id], null, null, null, [seconds, 123]]]));
    assert.deepEqual(p.times(), [seconds]);
    await Promise.resolve();
    const time = p.document.querySelector('time');
    assert.equal(time.style.fontStyle, 'normal');
    assert.equal(time.style.fontFamily, 'monospace');
});

for (const [browser, site] of [['en', 'ja'], ['ja', 'en']]) {
    test('font settings from ' + browser + ' popup work on ' + site + ' site after navigation', async () => {
        const p = page(modern(), {});
        await Promise.resolve();
        const { document: popup } = parseHTML(fs.readFileSync(__dirname + '/../extension/popup.html', 'utf8'));
        const labels = require('../extension/_locales/' + browser + '/messages.json');
        assert.ok(labels.font.message && labels.italic.message);
        const font = popup.querySelector('option[value="Georgia, serif"]').value;
        p.document.documentElement.lang = site;
        p.change({ fontFamily: font, italic: false });
        p.parse(JSON.stringify(history()));
        p.times();
        p.document.body.innerHTML = modern('1234').replace('Answer', site === 'ja' ? '回答' : 'Answer');
        p.parse(JSON.stringify(history('1234')));
        assert.deepEqual(p.times(), [seconds, seconds]);
        for (const time of p.document.querySelectorAll('time')) {
            assert.equal(time.style.fontStyle, 'normal');
            assert.equal(time.style.fontFamily, 'Georgia, serif');
        }
    });
}

test('bundled Google Sans injects local @font-face rules once when selected', async () => {
    const googleSans = "'Timestamp Google Sans', 'Google Sans', sans-serif";
    const p = page(modern(), { fontFamily: 'inherit' });
    p.parse(JSON.stringify(history()));
    await Promise.resolve();
    assert.deepEqual(p.times(), [seconds, seconds]);
    assert.equal(p.document.getElementById('gemini-timestamp-google-sans'), null);

    p.change({ fontFamily: googleSans });
    p.change({ fontFamily: googleSans });
    const styles = p.document.querySelectorAll('#gemini-timestamp-google-sans');
    assert.equal(styles.length, 1);
    assert.match(styles[0].textContent, /font-family: 'Timestamp Google Sans'/);
    assert.match(styles[0].textContent, /chrome-extension:\/\/test\/fonts\/google-sans-timestamp-400-normal\.woff2/);
    assert.match(styles[0].textContent, /chrome-extension:\/\/test\/fonts\/google-sans-timestamp-400-italic\.woff2/);
    assert.match(styles[0].textContent, /unicode-range: U\+0020, U\+002D, U\+002F-003A, U\+0041, U\+004D, U\+0050/);
    assert.match(styles[0].textContent, /font-style: normal/);
    assert.match(styles[0].textContent, /font-style: italic/);
    for (const time of p.document.querySelectorAll('time')) {
        assert.equal(time.style.fontFamily, googleSans);
    }
});
