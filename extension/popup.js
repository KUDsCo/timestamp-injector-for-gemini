const japanese = chrome.i18n.getUILanguage().split('-')[0] === 'ja';
document.documentElement.lang = japanese ? 'ja' : 'en';
for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = chrome.i18n.getMessage(el.getAttribute('data-i18n'));
}
for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.title = chrome.i18n.getMessage(el.getAttribute('data-i18n-title'));
    el.setAttribute('aria-label', el.title);
}

document.getElementById('version').textContent = 'v' + chrome.runtime.getManifest().version;

const DEFAULT_SETTINGS = {
    enabled: true,
    textColor: '#888888',
    fontSize: '0.875rem',
    fontFamily: 'inherit',
    italic: true,
    dateFormat: 'YYYY/MM/DD HH:mm:ss',
    hourCycle: '24'
};

function updateUIState(enabled) {
    const panel = document.getElementById('settingsPanel');
    panel.inert = !enabled;
    if (enabled) {
        panel.classList.remove('disabled-overlay');
    } else {
        panel.classList.add('disabled-overlay');
    }
}

// Detect Firefox
const isFirefox = navigator.userAgent.toLowerCase().includes('firefox');
if (isFirefox) {
    const customWrapper = document.getElementById('customColorWrapper');
    if (customWrapper) customWrapper.style.display = 'none';
}

function updateColorActiveState(color) {
    // Update swatches
    document.querySelectorAll('.color-swatch').forEach(btn => {
        if (btn.dataset.color.toLowerCase() === color.toLowerCase()) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    // Update custom picker
    const customInput = document.getElementById('textColor');
    customInput.value = color;
    
    // Check if it's a custom color
    const isStandard = Array.from(document.querySelectorAll('.color-swatch')).some(btn => btn.dataset.color.toLowerCase() === color.toLowerCase());
    const customWrapper = document.getElementById('customColorWrapper');
    if (customWrapper) {
        if (!isStandard) {
            customWrapper.classList.add('active');
        } else {
            customWrapper.classList.remove('active');
        }
    }
}

const selects = ['fontFamily', 'fontSize', 'dateFormat', 'hourCycle'];

function showSettings(items) {
    document.getElementById('enableToggle').checked = items.enabled;
    document.getElementById('italic').checked = items.italic;
    for (const key of selects) document.getElementById(key).value = items[key];
    updateColorActiveState(items.textColor);
    updateUIState(items.enabled);
}

chrome.storage.sync.get(DEFAULT_SETTINGS, showSettings);

// Helper to send real-time preview message to content script
function sendPreviewMessage(type, value) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, {
                action: 'previewSetting',
                type: type,
                value: value
            }).catch(err => {
                // Ignore errors (content script might not be injected on this page)
            });
        }
    });
}

// Event Listeners
document.getElementById('enableToggle').addEventListener('change', (e) => {
    const isEnabled = e.target.checked;
    updateUIState(isEnabled);
    chrome.storage.sync.set({ enabled: isEnabled });
});

// Real-time preview for color on input (Custom Picker)
document.getElementById('textColor').addEventListener('input', (e) => {
    const newColor = e.target.value;
    updateColorActiveState(newColor);
    sendPreviewMessage('textColor', newColor);
});

// Save to storage only on change (when drag is complete / picker is closed)
document.getElementById('textColor').addEventListener('change', (e) => {
    chrome.storage.sync.set({ textColor: e.target.value });
});

// Color Swatch Clicks
document.querySelectorAll('.color-swatch').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const newColor = e.target.dataset.color;
        updateColorActiveState(newColor);
        chrome.storage.sync.set({ textColor: newColor });
        sendPreviewMessage('textColor', newColor);
    });
});

for (const key of selects) {
    document.getElementById(key).addEventListener('change', (e) => {
        chrome.storage.sync.set({ [key]: e.target.value });
    });
}

document.getElementById('italic').addEventListener('change', (e) => {
    chrome.storage.sync.set({ italic: e.target.checked });
});

document.getElementById('resetBtn').addEventListener('click', () => {
    chrome.storage.sync.set(DEFAULT_SETTINGS, () => {
        showSettings(DEFAULT_SETTINGS);
        sendPreviewMessage('textColor', DEFAULT_SETTINGS.textColor);
    });
});
