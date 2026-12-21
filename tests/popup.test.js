const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { parseHTML } = require('linkedom');
const read = file => readFileSync(__dirname + '/../extension/' + file, 'utf8');
const { document } = parseHTML(read('popup.html'));

test('support links stay available when timestamps are disabled and contain no user data', () => {
    const links = [...document.querySelectorAll('a')];
    assert.deepEqual(links.map(link => link.getAttribute('href')), [
        'https://github.com/KUDsCo/timestamp-injector-for-gemini/issues/new',
        'https://kuds.blog/google/timestamp-injector-for-gemini/#comment-reply-btn',
        'https://kuds.jp/#about'
    ]);
    for (const link of links) {
        for (const file of ['README.md', 'PRIVACY_POLICY.md']) {
            assert.ok(readFileSync(__dirname + '/../' + file, 'utf8').includes(link.href));
        }
        assert.equal(link.target, '_blank');
        assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
        assert.equal(link.closest('#settingsPanel'), null);
    }
});

test('both locales cover all labels and the manifest without new permissions', () => {
    const manifest = JSON.parse(read('manifest.json'));
    assert.equal(manifest.default_locale, 'en');
    assert.equal(manifest.name, '__MSG_extensionName__');
    assert.equal(manifest.description, '__MSG_extensionDescription__');
    assert.deepEqual(manifest.permissions, ['storage']);
    assert.deepEqual(manifest.web_accessible_resources, [{
        resources: [
            'fonts/google-sans-timestamp-400-normal.woff2',
            'fonts/google-sans-timestamp-400-italic.woff2'
        ],
        matches: ['https://gemini.google.com/*']
    }]);
    assert.equal(document.querySelectorAll('#fontFamily option').length, 9);
    assert.ok(document.querySelector('#fontFamily option[value="\'Timestamp Google Sans\', \'Google Sans\', sans-serif"]'));
    assert.ok(document.querySelector('#italic'));
    for (const lang of ['en', 'ja']) {
        const messages = JSON.parse(read('_locales/' + lang + '/messages.json'));
        assert.match(messages.extensionName.message, /Gemini/);
        assert.ok(messages.extensionDescription.message.length <= 132);
        for (const el of document.querySelectorAll('[data-i18n], [data-i18n-title]')) {
            assert.ok(messages[el.getAttribute('data-i18n') || el.getAttribute('data-i18n-title')]?.message);
        }
    }
});

for (const locale of ['ja-JP', 'en-US']) {
    test('popup restores, changes and resets settings in ' + locale, () => {
        const { document, window } = parseHTML(read('popup.html'));
        // linkedom exposes select.value as a getter only.
        for (const el of document.querySelectorAll('select')) {
            Object.defineProperty(el, 'value', { writable: true, value: '' });
        }
        const messages = JSON.parse(read('_locales/' + locale.slice(0, 2) + '/messages.json'));
        const manifest = JSON.parse(read('manifest.json'));
        const saved = { fontFamily: 'monospace', italic: false, enabled: false };
        const chrome = {
            runtime: { getManifest: () => manifest },
            i18n: { getUILanguage: () => locale, getMessage: key => messages[key].message },
            storage: { sync: {
                get(defaults, cb) { cb({ ...defaults, ...saved }); },
                set(values, cb) { Object.assign(saved, values); cb?.(); }
            } },
            tabs: { query(_, cb) { cb([]); } }
        };
        require('node:vm').runInNewContext(read('popup.js'), { document, chrome, navigator: { userAgent: 'Firefox' } });
        const byId = id => document.getElementById(id);
        assert.equal(document.documentElement.lang, locale.slice(0, 2));
        assert.equal(byId('version').textContent, 'v' + manifest.version);
        assert.equal(byId('fontFamily').value, 'monospace');
        assert.equal(byId('italic').checked, false);
        assert.equal(byId('settingsPanel').inert, true);
        assert.equal(byId('customColorWrapper').style.display, 'none');
        assert.equal(document.querySelector('footer a span').textContent, messages.issues.message);
        assert.equal(document.querySelector('footer p').textContent, messages.notice.message);
        byId('enableToggle').checked = true;
        byId('enableToggle').dispatchEvent(new window.Event('change'));
        byId('fontFamily').value = 'Georgia, serif';
        byId('fontFamily').dispatchEvent(new window.Event('change'));
        assert.equal(saved.italic, false);
        assert.equal(saved.fontFamily, 'Georgia, serif');
        byId('italic').checked = true;
        byId('italic').dispatchEvent(new window.Event('change'));
        assert.equal(saved.italic, true);
        assert.equal(saved.fontFamily, 'Georgia, serif');
        byId('resetBtn').click();
        assert.equal(saved.fontFamily, 'inherit');
        assert.equal(saved.italic, true);
        assert.equal(byId('settingsPanel').inert, false);
    });
}
