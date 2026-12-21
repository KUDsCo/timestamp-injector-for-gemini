const GOOGLE_SANS_FAMILY = 'Timestamp Google Sans';
const GOOGLE_SANS_STYLE_ID = 'gemini-timestamp-google-sans';

function ensureBundledFont(fontFamily) {
    if (!fontFamily?.includes(GOOGLE_SANS_FAMILY)) return;
    if (document.getElementById(GOOGLE_SANS_STYLE_ID)) return;
    if (typeof chrome === 'undefined' || !chrome.runtime?.getURL) return;
    const target = document.head || document.documentElement;
    if (!target) return;

    const normalUrl = chrome.runtime.getURL('fonts/google-sans-timestamp-400-normal.woff2');
    const italicUrl = chrome.runtime.getURL('fonts/google-sans-timestamp-400-italic.woff2');
    const styleEl = document.createElement('style');
    styleEl.id = GOOGLE_SANS_STYLE_ID;
    styleEl.textContent = `
@font-face {
    font-family: '${GOOGLE_SANS_FAMILY}';
    font-style: normal;
    font-weight: 400;
    font-display: swap;
    unicode-range: U+0020, U+002D, U+002F-003A, U+0041, U+004D, U+0050;
    src: url('${normalUrl}') format('woff2');
}
@font-face {
    font-family: '${GOOGLE_SANS_FAMILY}';
    font-style: italic;
    font-weight: 400;
    font-display: swap;
    unicode-range: U+0020, U+002D, U+002F-003A, U+0041, U+004D, U+0050;
    src: url('${italicUrl}') format('woff2');
}`;
    target.appendChild(styleEl);
}

let currentSettings = {
    enabled: true,
    textColor: '#888888',
    fontSize: '0.875rem',
    fontFamily: 'inherit',
    italic: true,
    dateFormat: 'YYYY/MM/DD HH:mm:ss',
    hourCycle: '24'
};

if (typeof chrome !== 'undefined' && chrome.storage) {
    chrome.storage.sync.get(currentSettings, (items) => {
        currentSettings = items;
        scheduleRender();
        refreshSettings();
    });

    chrome.storage.onChanged.addListener((changes, namespace) => {
        if (namespace !== 'sync') return;
        if (changes.hourCycle) currentSettings.hourCycle = changes.hourCycle.newValue;
        if (changes.enabled !== undefined) currentSettings.enabled = changes.enabled.newValue;
        if (changes.textColor) currentSettings.textColor = changes.textColor.newValue;
        if (changes.fontFamily) currentSettings.fontFamily = changes.fontFamily.newValue ?? 'inherit';
        if (changes.italic) currentSettings.italic = changes.italic.newValue ?? true;
        if (changes.fontSize) currentSettings.fontSize = changes.fontSize.newValue;
        if (changes.dateFormat) currentSettings.dateFormat = changes.dateFormat.newValue;

        refreshSettings();
    });

    function refreshSettings() {
        ensureBundledFont(currentSettings.fontFamily);
        document.querySelectorAll('.gemini-timestamp').forEach(el => {
            el.style.display = currentSettings.enabled ? 'block' : 'none';
            el.style.color = currentSettings.textColor;
            el.style.fontSize = currentSettings.fontSize;
            el.style.fontFamily = currentSettings.fontFamily;
            el.style.fontStyle = currentSettings.italic ? 'italic' : 'normal';
            
            // Re-format text
            const timestampStr = el.getAttribute('data-timestamp');
            if (timestampStr) {
                const date = new Date(parseInt(timestampStr, 10) * 1000);
                el.textContent = formatTimestamp(date, currentSettings.dateFormat);
            }
        });
    }
    
    // Listen for real-time preview messages from popup
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === 'previewSetting') {
            if (message.type === 'textColor') {
                document.querySelectorAll('.gemini-timestamp').forEach(el => {
                    el.style.color = message.value;
                });
            }
        }
    });
}

const timestampMap = new Map();
let pending = false;
function scheduleRender() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
        pending = false;
        processAllContainers();
    });
}

window.addEventListener('gemini-timestamp-extracted', event => {
    if (typeof event.detail !== 'string') return;
    let turns;
    try {
        turns = JSON.parse(event.detail);
    } catch {
        return;
    }
    if (!Array.isArray(turns)) return;
    for (const turn of turns) {
        if (!Array.isArray(turn)) continue;
        const [id, seconds] = turn;
        if (typeof id === 'string' && /^[a-f0-9]+$/i.test(id) &&
                Number.isInteger(seconds) && seconds >= 1000000000 && seconds <= 253402300799) {
            timestampMap.set(id, seconds);
        }
    }
    scheduleRender();
});

function formatTimestamp(date, format) {
    const pad = n => String(n).padStart(2, '0');
    const hours = date.getHours();
    const use12 = currentSettings.hourCycle === '12';
    const tokens = {
        YYYY: date.getFullYear(), MM: pad(date.getMonth() + 1), DD: pad(date.getDate()),
        HH: pad(use12 ? hours % 12 || 12 : hours), mm: pad(date.getMinutes()), ss: pad(date.getSeconds())
    };
    const pattern = use12 ? format.replace(/HH:mm(:ss)?/, '$& A') : format;
    return pattern.replace(/YYYY|MM|DD|HH|mm|ss|A/g, token =>
        token === 'A' ? (hours < 12 ? 'AM' : 'PM') : tokens[token]);
}

// 4. Inject Time Element
function renderTimestamp(targetElem, timestamp, role, inside = false) {
    if (!targetElem) return;
    const existing = inside
        ? targetElem.querySelector(':scope > time.gemini-timestamp')
        : targetElem.nextElementSibling?.matches('time.gemini-timestamp') ? targetElem.nextElementSibling : null;
    if (!timestamp) {
        existing?.remove();
        return;
    }
    // Gemini can add the action bar after rendering the message body.
    if (inside && existing && existing !== targetElem.lastElementChild) targetElem.append(existing);
    if (existing?.dataset.timestamp === String(timestamp)) return;

    const date = new Date(timestamp * 1000);
    const timeText = formatTimestamp(date, currentSettings.dateFormat);
    const timeEl = existing || document.createElement('time');
    timeEl.className = 'gemini-timestamp';
    timeEl.dateTime = date.toISOString();
    timeEl.title = date.toLocaleString();
    timeEl.textContent = timeText;
    timeEl.setAttribute('data-timestamp', timestamp);

    Object.assign(timeEl.style, {
        color: currentSettings.textColor,
        fontSize: currentSettings.fontSize,
        fontFamily: currentSettings.fontFamily,
        fontStyle: currentSettings.italic ? 'italic' : 'normal',
        opacity: '0.8',
        display: currentSettings.enabled ? 'block' : 'none',
        width: '100%',
        padding: role === 'user' ? '4px 16px' : '4px 0',
        boxSizing: 'border-box',
        textAlign: role === 'user' ? 'right' : 'left'
    });

    ensureBundledFont(currentSettings.fontFamily);
    if (!existing) targetElem.insertAdjacentElement(inside ? 'beforeend' : 'afterend', timeEl);
}

function processAllContainers() {
    for (const container of document.querySelectorAll('.conversation-container[id]')) {
        const timestamp = timestampMap.get(container.id);
        for (const [selector, role] of [['user-query', 'user'], ['model-response', 'model']]) {
            renderTimestamp(container.querySelector(selector), timestamp, role);
        }
    }

    // The new UI groups both sections under the turn ID. Keep the time
    // inside each section so it shares the message's layout and lifecycle.
    for (const section of document.querySelectorAll('section[data-test-id="user-query"], section[data-test-id="model-response"]')) {
        const id = section.parentElement?.closest('[id]')?.id;
        const role = section.getAttribute('data-test-id') === 'user-query' ? 'user' : 'model';
        renderTimestamp(section, timestampMap.get(id), role, true);
    }
}

new MutationObserver(scheduleRender).observe(document, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['id']
});
