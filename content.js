(function() {
    'use strict';

    let myUsername = '';
    let isEnabled = true;
    let isReady = false;
    const BOT_NAME = 'twishgamebot';
    const BLOCKED_WORDS = ['$pescar', '$fish', '$aceitar', '$entrar', '$duelar', '$duel', '$cooldown', '$cd'];

    let pendingFiltered = 0;
    let saveTimer = null;

    function isContextValid() {
        return typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id;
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
                        if (chrome.runtime.lastError) return;
                        const total = (res.filteredCount || 0) + toAdd;
                        chrome.storage.local.set({ filteredCount: total });
                    });
                } catch (e) {
                }
            }, 500);
        }
    }

    function refreshAllMessages() {
        document.querySelectorAll('[data-a-target="chat-line-message"], .chat-line__message, .seventv-message').forEach(el => {
            delete el.dataset.whitelisted;
            evaluateMessage(el);
        });
    }

    function evaluateMessage(container) {
        if (!container || !isReady) return;

        if (!isEnabled) {
            container.style.removeProperty('display');
            container.querySelectorAll('[data-hidden-by-filter="true"]').forEach(el => {
                el.style.removeProperty('display');
                delete el.dataset.hiddenByFilter;
            });
            return;
        }

        const fullText = (container.textContent || '').toLowerCase();

        const userAttrEl = container.querySelector('[data-a-user]');
        const userLogin = userAttrEl ? (userAttrEl.getAttribute('data-a-user') || '').toLowerCase().trim() : '';

        const displayEl = container.querySelector('[data-a-target="chat-message-username"], .chat-author__display-name, .seventv-chat-user-username');
        const displayName = displayEl ? (displayEl.textContent || '').toLowerCase().trim() : '';

        const isTargetBot = userLogin === BOT_NAME || displayName === BOT_NAME || fullText.includes(BOT_NAME);
        const hasCommand = BLOCKED_WORDS.some(word => fullText.includes(word));

        const isMyMessage = myUsername !== '' && (userLogin === myUsername || displayName === myUsername);
        const mentionsMe = myUsername !== '' && fullText.includes(`@${myUsername}`);

        if (isMyMessage || mentionsMe) {
            const wasHidden = container.dataset.hiddenByFilter === 'true';
            container.style.removeProperty('display');
            container.querySelectorAll('[data-hidden-by-filter="true"]').forEach(el => {
                el.style.removeProperty('display');
                delete el.dataset.hiddenByFilter;
            });
            container.dataset.whitelisted = 'true';

            if (wasHidden && container.dataset.counted === 'true') {
                delete container.dataset.counted;
                if (pendingFiltered > 0) {
                    pendingFiltered--;
                } else if (isContextValid()) {
                    try {
                        chrome.storage.local.get(['filteredCount'], (res) => {
                            if (chrome.runtime.lastError) return;
                            const total = Math.max(0, (res.filteredCount || 0) - 1);
                            chrome.storage.local.set({ filteredCount: total });
                        });
                    } catch (e) {}
                }
            }
            return;
        }

        if (container.dataset.whitelisted === 'true') return;

        if (isTargetBot || hasCommand) {
            container.style.setProperty('display', 'none', 'important');
            container.dataset.hiddenByFilter = 'true';

            if (!container.dataset.counted) {
                container.dataset.counted = 'true';
                queueFilteredCount();
            }
        }
    }

    function scanNode(node) {
        if (!isReady) return;
        const target = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        if (!target || target.nodeType !== Node.ELEMENT_NODE) return;

        const messageSelectors = '[data-a-target="chat-line-message"], .chat-line__message, .seventv-message';

        const parentMessage = target.closest(messageSelectors);
        if (parentMessage) evaluateMessage(parentMessage);

        if (target.matches && target.matches(messageSelectors)) evaluateMessage(target);
        if (target.querySelectorAll) target.querySelectorAll(messageSelectors).forEach(evaluateMessage);
    }

    const observer = new MutationObserver((mutations) => {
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
            }
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
    });

    if (isContextValid() && chrome.storage) {
        chrome.storage.local.get(['twitchUsername', 'filterEnabled', 'installDate'], (result) => {
            if (result.twitchUsername) myUsername = result.twitchUsername.toLowerCase().trim();
            isEnabled = result.filterEnabled !== undefined ? result.filterEnabled : true;
            if (!result.installDate) {
                chrome.storage.local.set({ installDate: Date.now() });
            }
            isReady = true;
            scanNode(document.body);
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
    }
})();
