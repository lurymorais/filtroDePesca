(function() {
    'use strict';

    let myUsername = '';
    let isEnabled = true;
    let isReady = false;
    let observer = null;
    let observedBody = null;

    const BOT_NAME = 'twishgamebot';
    const BOT_ALLOWED_KEYWORDS = ['torneio', 'evento'];

    const BLOCKED_WORDS = [
        '$pescar', '$fish', '$aceitar',
        '$entrar', '$duelar', '$duel',
        '$cooldown', '$cd', '$inventario',
        '$coins', '$ranking', '$rankingpts',
        '$rankingascensao', '$ra',
        '$rankingcoins', '$rc', '$meurank',
        '$points', '$pts', '$nivel',
        '$level', '$hoje', '$destaque',
        '$apoio', '$titulo', '$loja',
        '$comprar', '$vender', '$autovenda',
        '$recusar', '$join', '$rankingtorneio',
        '$rt', '$tempotorneio', '$tt',
        '$evento', '$comandos', '$tutorial',
        '$desequiparanzol', '$da', '$isca',
        '$desequiparisca', '$di', '$cancelarduelo',
        '$embarcar', '$tridente'
    ];

    const MESSAGE_SELECTORS = '[data-a-target="chat-line-message"], .chat-line__message, .seventv-message';

    let pendingFiltered = 0;
    let saveTimer = null;

    function isContextValid() {
        try {
            return typeof chrome !== 'undefined' && Boolean(chrome.runtime) && Boolean(chrome.runtime.id);
        } catch (e) {
            return false;
        }
    }

    function getStreamerUsername() {
        const host = (window.location.hostname || '').toLowerCase();
        if (!host.endsWith('twitch.tv')) return '';

        const segments = (window.location.pathname || '')
            .split('/')
            .filter(Boolean);

        const reservedRoutes = [
            'directory', 'settings', 'subscriptions', 'inventory',
            'wallet', 'drops', 'turbo', 'p', 'u', 'moderator',
            'manager', 'broadcast', 'search', 'downloads', 'jobs', 'popout'
        ];

        if (segments.length === 1) {
            const candidate = segments[0].toLowerCase().trim();
            if (candidate && !reservedRoutes.includes(candidate)) {
                return candidate;
            }
            return '';
        }

        if (segments.length >= 2 && segments[0].toLowerCase() === 'popout') {
            const candidate = segments[1].toLowerCase().trim();
            if (candidate && !reservedRoutes.includes(candidate)) {
                return candidate;
            }
            return '';
        }

        return '';
    }

    function queueFilteredCount() {
        if (!isContextValid()) return;
        pendingFiltered++;

        if (!saveTimer) {
            saveTimer = setTimeout(() => {
                const toAdd = pendingFiltered;
                pendingFiltered = 0;
                saveTimer = null;

                if (!isContextValid()) return;
                try {
                    chrome.storage.local.get(['filteredCount'], (res) => {
                        if (!isContextValid() || chrome.runtime.lastError) return;
                        const total = ((res && res.filteredCount) || 0) + toAdd;
                        chrome.storage.local.set({ filteredCount: total });
                    });
                } catch (e) {}
            }, 500);
        }
    }

    function queueUnfilteredCount() {
        if (!isContextValid()) return;
        try {
            chrome.storage.local.get(['filteredCount'], (res) => {
                if (!isContextValid() || chrome.runtime.lastError) return;
                const total = Math.max(0, ((res && res.filteredCount) || 0) - 1);
                chrome.storage.local.set({ filteredCount: total });
            });
        } catch (e) {}
    }

    function matchesBlockedCommand(text, cmd) {
        const escaped = cmd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(?:^|\\s)${escaped}(?=\\s|$)`, 'i');
        return regex.test(text);
    }

    function showMessage(container) {
        container.style.removeProperty('display');
        delete container.dataset.hiddenByFilter;
        container.querySelectorAll('[data-hidden-by-filter="true"]').forEach(el => {
            el.style.removeProperty('display');
            delete el.dataset.hiddenByFilter;
        });
    }

    function whitelistMessage(container) {
        const wasHidden = container.dataset.hiddenByFilter === 'true';
        showMessage(container);
        container.dataset.whitelisted = 'true';

        if (wasHidden && container.dataset.counted === 'true') {
            delete container.dataset.counted;
            queueUnfilteredCount();
        }
    }

    function hideMessage(container) {
        if (container.style.getPropertyValue('display') !== 'none') {
            container.style.setProperty('display', 'none', 'important');
        }
        container.dataset.hiddenByFilter = 'true';

        if (!container.dataset.counted) {
            container.dataset.counted = 'true';
            queueFilteredCount();
        }
    }

    function evaluateMessage(container) {
        if (!container || !container.isConnected || !isReady) return;

        if (!isEnabled) {
            showMessage(container);
            delete container.dataset.whitelisted;
            return;
        }

        const fullText = (container.textContent || '').toLowerCase();

        const userAttrEl = container.querySelector('[data-a-user]');
        const userLogin = userAttrEl ? (userAttrEl.getAttribute('data-a-user') || '').toLowerCase().trim() : '';

        const displayEl = container.querySelector('[data-a-target="chat-message-username"], .chat-author__display-name, .seventv-chat-user-username');
        const displayName = displayEl ? (displayEl.textContent || '').toLowerCase().trim() : '';

        const streamerUsername = getStreamerUsername();
        const isStreamerMessage =
            streamerUsername !== '' &&
            (userLogin === streamerUsername || displayName === streamerUsername);

        const isFromBot = userLogin === BOT_NAME || displayName === BOT_NAME;
        const isTargetBot = isFromBot || fullText.includes(BOT_NAME);
        const hasAllowedBotKeyword = isFromBot && BOT_ALLOWED_KEYWORDS.some(kw => fullText.includes(kw));
        const hasCommand = BLOCKED_WORDS.some(word => matchesBlockedCommand(fullText, word));

        const isMyMessage = myUsername !== '' && (userLogin === myUsername || displayName === myUsername);
        const mentionsMe = myUsername !== '' && fullText.includes(`@${myUsername}`);

        if (isMyMessage || mentionsMe || isStreamerMessage || hasAllowedBotKeyword) {
            whitelistMessage(container);
            return;
        }

        if (isTargetBot || hasCommand) {
            hideMessage(container);
        } else {
            showMessage(container);
        }
    }

    function scanNode(node) {
        if (!isReady || !node) return;
        const target = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        if (!target || target.nodeType !== Node.ELEMENT_NODE) return;

        const parentMessage = target.closest(MESSAGE_SELECTORS);
        if (parentMessage) evaluateMessage(parentMessage);

        if (target.matches && target.matches(MESSAGE_SELECTORS)) {
            evaluateMessage(target);
        }
        if (target.querySelectorAll) {
            target.querySelectorAll(MESSAGE_SELECTORS).forEach(evaluateMessage);
        }
    }

    function refreshAllMessages() {
        if (!document.body) return;
        document.querySelectorAll(MESSAGE_SELECTORS).forEach(evaluateMessage);
    }

    function ensureObserver() {
        if (!document.body) return;
        if (!isContextValid()) {
            if (observer) observer.disconnect();
            return;
        }

        if (observedBody === document.body && observer) {
            return;
        }

        if (observer) {
            observer.disconnect();
        }

        observedBody = document.body;
        observer = new MutationObserver((mutations) => {
            if (!isContextValid()) {
                observer.disconnect();
                return;
            }
            for (const mutation of mutations) {
                if (mutation.type === 'characterData') {
                    scanNode(mutation.target);
                } else {
                    for (const addedNode of mutation.addedNodes) {
                        scanNode(addedNode);
                    }
                    if (mutation.target) {
                        scanNode(mutation.target);
                    }
                }
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true
        });
    }

    function startSafetySweep() {
        setInterval(() => {
            if (!isContextValid()) return;
            ensureObserver();
            if (isReady && isEnabled) {
                refreshAllMessages();
            }
        }, 1500);
    }

    function init() {
        if (isContextValid() && chrome.storage) {
            chrome.storage.local.get(['twitchUsername', 'filterEnabled', 'installDate'], (result) => {
                if (!isContextValid()) return;
                if (result && result.twitchUsername) {
                    myUsername = result.twitchUsername.toLowerCase().trim();
                }
                isEnabled = result && result.filterEnabled !== undefined ? result.filterEnabled : true;
                if (result && !result.installDate) {
                    chrome.storage.local.set({ installDate: Date.now() });
                }
                isReady = true;
                ensureObserver();
                refreshAllMessages();
                startSafetySweep();
            });

            chrome.storage.onChanged.addListener((changes, area) => {
                if (area !== 'local' || !isContextValid()) return;
                if (changes.twitchUsername) {
                    myUsername = (changes.twitchUsername.newValue || '').toLowerCase().trim();
                    refreshAllMessages();
                }
                if (changes.filterEnabled) {
                    isEnabled = changes.filterEnabled.newValue;
                    refreshAllMessages();
                }
            });
        } else {
            isReady = true;
            ensureObserver();
            refreshAllMessages();
            startSafetySweep();
        }
    }

    if (document.body) {
        init();
    } else {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    }
})();