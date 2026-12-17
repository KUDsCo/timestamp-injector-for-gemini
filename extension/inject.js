// Runs before the page parses its initial or paginated history.
(() => {
    const parse = JSON.parse;
    function isTimestamp(value) {
        return Array.isArray(value) && value.length === 2 &&
            Number.isInteger(value[0]) && value[0] >= 1000000000 && value[0] <= 253402300799 &&
            Number.isInteger(value[1]) && value[1] >= 0 && value[1] < 1000000000;
    }

    // The new chat UI receives separate history pages, sometimes in a batch.
    function collectHistory(payload, turns) {
        const edges = payload?.data?.viewer?.conversationTurns?.edges;
        if (!Array.isArray(edges)) return;
        for (const edge of edges) {
            const node = edge?.node;
            const id = node?.currentTurnIdentifiers?.requestId;
            const stamp = node?.timestamp;
            if (typeof id !== 'string' || !/^r_[\da-f]+$/i.test(id) ||
                    typeof stamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(stamp)) continue;
            const seconds = Math.floor(Date.parse(stamp) / 1000);
            if (Number.isFinite(seconds)) turns.push([id.slice(2), seconds]);
        }
    }

    function collect(data) {
        const stack = [data];
        const turns = [];
        if (Array.isArray(data)) {
            for (const payload of data) collectHistory(payload, turns);
        } else {
            collectHistory(data, turns);
        }
        while (stack.length) {
            const row = stack.pop();
            if (!Array.isArray(row)) continue;
            if (Array.isArray(row[0]) && typeof row[0][0] === 'string' &&
                    typeof row[0][1] === 'string' && /^c_[\da-f]+$/i.test(row[0][0]) &&
                    /^r_[\da-f]+$/i.test(row[0][1])) {
                // Current history rows retain trailing metadata after the timestamp.
                // Older records expose a timestamp within the last three fields.
                const legacy = isTimestamp(row[4]) ? [] : row.slice(-3).filter(isTimestamp);
                const stamp = isTimestamp(row[4]) ? row[4] : legacy.length === 1 && legacy[0];
                if (stamp) {
                    turns.push([row[0][1].slice(2), stamp[0]]);
                }
            }
            for (const child of row) {
                if (Array.isArray(child)) stack.push(child);
            }
        }
        if (turns.length) {
            // A string is readable from Firefox's isolated content script.
            window.dispatchEvent(new CustomEvent('gemini-timestamp-extracted', {
                detail: JSON.stringify(turns)
            }));
        }
    }

    JSON.parse = function (...args) {
        const result = parse.apply(this, args);
        if (typeof args[1] !== 'function' && (Array.isArray(result) || result?.data?.viewer?.conversationTurns)) {
            collect(result);
        }
        return result;
    };

    // Direct loads can ship a JSON array split across multiple script tags.
    // Join only chunks belonging to the same request, then discard the buffers.
    function readPreloads() {
        const chunks = new Map();
        for (const script of document.querySelectorAll('script[type="application/json"][data-bg3-relay-preload]')) {
            let events;
            try {
                events = parse(script.textContent)?.events;
            } catch {
                continue;
            }
            if (!Array.isArray(events)) continue;
            for (const event of events) {
                if (event?.kind !== 'chunk' || typeof event.chunk !== 'string' || !event.id) continue;
                if (!chunks.has(event.id)) chunks.set(event.id, []);
                chunks.get(event.id).push(event.chunk);
            }
        }
        for (const parts of chunks.values()) {
            const payload = parts.join('');
            if (!payload.includes('conversationTurns')) continue;
            try {
                collect(parse(payload));
            } catch {
                // An incomplete preload can still arrive through the page parser.
            }
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', readPreloads, { once: true });
    } else {
        readPreloads();
    }

    // Some initial history arrives as inline bootstrap data.
    function wrap(callback) {
        if (typeof callback !== 'function') return callback;
        return function (...args) {
            if (Array.isArray(args[0]?.data)) collect(args[0].data);
            return callback.apply(this, args);
        };
    }
    let callback = wrap(window.AF_initDataCallback);
    try {
        Object.defineProperty(window, 'AF_initDataCallback', {
            configurable: true,
            get: () => callback,
            set: value => { callback = wrap(value); }
        });
    } catch {
        // Already defined by the page. JSON history can still be observed.
    }
})();
