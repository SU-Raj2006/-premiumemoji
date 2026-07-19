/**
 * Premium Emoji Gallery Core Architecture
 * Built purely using Vanilla ES6+ Execution Standard.
 */

document.addEventListener('DOMContentLoaded', () => {

    // API Configurations
    const EMOJI_API_URL = "https://emoji-api.com/emojis?access_key=68eba42428de4811e7ec51f43a08a185fb96f11a";

    // Core Engine States
    let masterEmojiData = [];       // Complete clean record from remote host
    let activeFilteredDataSet = []; // Currently filtered/searched subset
    let displayedDataSet = [];     // Set mapped directly into the visible grid
    let clientFavoritesSet = JSON.parse(localStorage.getItem('premium_fav_emojis')) || [];
    let localCopiedCounter = parseInt(localStorage.getItem('premium_copied_count')) || 0;

    // Infinite Scroll & Render Threshold Settings
    const CHUNK_RENDER_SIZE = 100;
    let currentRenderIndex = 0;
    let currentActiveCategory = 'all';
    let currentActiveSearchQuery = '';
    let isViewingFavoritesOnly = false;

    // DOM Registry Elements
    const elements = {
        skeletonGrid: document.getElementById('skeletonGrid'),
        emojiGrid: document.getElementById('emojiGrid'),
        errorState: document.getElementById('errorState'),
        emptyState: document.getElementById('emptyState'),
        scrollLoader: document.getElementById('scrollLoader'),
        retryBtn: document.getElementById('retryBtn'),
        searchInput: document.getElementById('searchInput'),
        clearSearch: document.getElementById('clearSearch'),
        categoryChips: document.getElementById('categoryChips'),
        favFilterBtn: document.getElementById('favFilterBtn'),
        favBadge: document.getElementById('favBadge'),
        themeToggle: document.getElementById('themeToggle'),
        mouseGlow: document.getElementById('mouseGlow'),
        scrollToTop: document.getElementById('scrollToTop'),
        toast: document.getElementById('toast'),
        statTotal: document.getElementById('statTotal'),
        statFavs: document.getElementById('statFavs'),
        statCopied: document.getElementById('statCopied')
    };

    /* ==========================================================================
       1. INITIALIZATION & DATA PIPELINE
       ========================================================================== */
    async function initializeGalleryEngine() {
        showLoadingState();
        updateClientStatsDisplay();

        try {
            const response = await fetch(EMOJI_API_URL);
            if (!response.ok) throw new Error('API server delivered abnormal operational headers.');
            const rawData = await response.json();

            // Clean out malformed dataset anomalies before caching
            masterEmojiData = rawData.filter(emoji => emoji && emoji.character && emoji.slug);

            // Populate metric targets dynamically
            elements.statTotal.setAttribute('data-target', masterEmojiData.length);
            runMetricCounterAnimation(elements.statTotal);

            processFiltersAndSearch();
        } catch (error) {
            console.error('Critical Pipeline Interruption:', error);
            showErrorState();
        }
    }

    /* ==========================================================================
       2. RE-RENDERING & FILTERS ENGINE
       ========================================================================== */
    function processFiltersAndSearch() {
        currentRenderIndex = 0;
        elements.emojiGrid.innerHTML = '';

        if (isViewingFavoritesOnly) {
            activeFilteredDataSet = masterEmojiData.filter(emoji => clientFavoritesSet.includes(emoji.slug));
        } else {
            activeFilteredDataSet = masterEmojiData.filter(emoji => {
                const matchesCategory = (currentActiveCategory === 'all') || (emoji.group === currentActiveCategory);
                const matchesSearch = emoji.unicodeName.toLowerCase().includes(currentActiveSearchQuery.toLowerCase()) ||
                    emoji.slug.toLowerCase().includes(currentActiveSearchQuery.toLowerCase());
                return matchesCategory && matchesSearch;
            });
        }

        if (activeFilteredDataSet.length === 0) {
            showEmptyState();
        } else {
            hideStatusOverlays();
            renderNextEmojiChunk();
        }
    }

    function renderNextEmojiChunk() {
        const nextSliceBoundary = currentRenderIndex + CHUNK_RENDER_SIZE;
        const itemsToRender = activeFilteredDataSet.slice(currentRenderIndex, nextSliceBoundary);

        if (itemsToRender.length === 0) {
            elements.scrollLoader.classList.add('hidden');
            return;
        }

        const computationalFragment = document.createDocumentFragment();

        itemsToRender.forEach(emoji => {
            const isFav = clientFavoritesSet.includes(emoji.slug);
            const cardNode = document.createElement('div');
            cardNode.className = 'emoji-card animate-fade-in';
            cardNode.setAttribute('role', 'button');
            cardNode.setAttribute('tabindex', '0');
            cardNode.setAttribute('aria-label', `Emoji representation: ${emoji.unicodeName}`);
            cardNode.dataset.slug = emoji.slug;
            cardNode.dataset.character = emoji.character;

            cardNode.innerHTML = `
                <button class="card-fav-btn ${isFav ? 'is-favorite' : ''}" aria-label="Toggle favorite status">
                    <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                </button>
                <div class="emoji-char">${emoji.character}</div>
                <div class="emoji-name">${emoji.slug.replace(/-/g, ' ')}</div>
            `;

            attachCardInteractionListeners(cardNode, emoji);
            computationalFragment.appendChild(cardNode);
        });

        elements.emojiGrid.appendChild(computationalFragment);
        currentRenderIndex = nextSliceBoundary;

        if (currentRenderIndex >= activeFilteredDataSet.length) {
            elements.scrollLoader.classList.add('hidden');
        } else {
            elements.scrollLoader.classList.remove('hidden');
        }
    }

    /* ==========================================================================
       3. INTERACTIVE CARD LOGIC (COPY, FAVORITE, RIPPLE)
       ========================================================================== */
    function attachCardInteractionListeners(card, emoji) {
        // Direct execution copy on body select
        card.addEventListener('click', (e) => {
            if (e.target.closest('.card-fav-btn')) return; // Redirect attention if dealing with favorite button
            triggerCardRippleEffect(e, card);
            executeSystemClipboardCopy(emoji.character, emoji.slug);
        });

        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                executeSystemClipboardCopy(emoji.character, emoji.slug);
            }
        });

        // Favorite Toggle Activation Event
        const favBtn = card.querySelector('.card-fav-btn');
        favBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleEmojiFavoriteState(emoji.slug, favBtn);
        });
    }

    function triggerCardRippleEffect(event, card) {
        const boundaryBox = card.getBoundingClientRect();
        const rippleCircle = document.createElement('span');
        rippleCircle.className = 'ripple';

        const dimension = Math.max(boundaryBox.width, boundaryBox.height);
        rippleCircle.style.width = rippleCircle.style.height = `${dimension}px`;

        const coordinateX = event.clientX - boundaryBox.left - dimension / 2;
        const coordinateY = event.clientY - boundaryBox.top - dimension / 2;

        rippleCircle.style.left = `${coordinateX}px`;
        rippleCircle.style.top = `${coordinateY}px`;

        card.appendChild(rippleCircle);
        rippleCircle.addEventListener('animationend', () => rippleCircle.remove());
    }

    async function executeSystemClipboardCopy(character, slug) {
        try {
            await navigator.clipboard.writeText(character);
            localCopiedCounter++;
            localStorage.setItem('premium_copied_count', localCopiedCounter);
            animateMetricCounter(elements.statCopied, localCopiedCounter);
            invokeToastNotification(`✅ Copied "${character}" (${slug.replace(/-/g, ' ')}) to clipboard!`);
        } catch (err) {
            invokeToastNotification(`❌ Failed copy operation.`);
        }
    }

    function toggleEmojiFavoriteState(slug, buttonNode) {
        const storageIndex = clientFavoritesSet.indexOf(slug);
        const iconNode = buttonNode.querySelector('i');

        if (storageIndex > -1) {
            clientFavoritesSet.splice(storageIndex, 1);
            buttonNode.classList.remove('is-favorite');
            iconNode.className = 'fa-regular fa-heart';
        } else {
            clientFavoritesSet.push(slug);
            buttonNode.classList.add('is-favorite');
            iconNode.className = 'fa-solid fa-heart';
        }

        localStorage.setItem('premium_fav_emojis', JSON.stringify(clientFavoritesSet));
        updateClientStatsDisplay();

        // Dynamic viewport ejection if user unfavorites inside favorites tracking filter view
        if (isViewingFavoritesOnly) {
            const targetedCard = buttonNode.closest('.emoji-card');
            targetedCard.style.transform = 'scale(0.5)';
            targetedCard.style.opacity = '0';
            setTimeout(() => processFiltersAndSearch(), 300);
        }
    }

    /* ==========================================================================
       4. FILTER INTERFACES & DEBOUNCED ENGINE SEARCH
       ========================================================================== */
    elements.categoryChips.addEventListener('click', (e) => {
        const clickedChip = e.target.closest('.chip');
        if (!clickedChip) return;

        isViewingFavoritesOnly = false;
        elements.favFilterBtn.classList.remove('surface-active');

        document.querySelectorAll('.chip').forEach(c => {
            c.classList.remove('active');
            c.setAttribute('aria-selected', 'false');
        });

        clickedChip.classList.add('active');
        clickedChip.setAttribute('aria-selected', 'true');

        currentActiveCategory = clickedChip.dataset.category;
        processFiltersAndSearch();
    });

    // Debounced Search Implementation
    let systemSearchTimeoutDebounce;
    elements.searchInput.addEventListener('input', (e) => {
        currentActiveSearchQuery = e.target.value.trim();

        if (currentActiveSearchQuery.length > 0) {
            elements.clearSearch.style.display = 'block';
        } else {
            elements.clearSearch.style.display = 'none';
        }

        clearTimeout(systemSearchTimeoutDebounce);
        systemSearchTimeoutDebounce = setTimeout(() => {
            processFiltersAndSearch();
        }, 350);
    });

    elements.clearSearch.addEventListener('click', () => {
        elements.searchInput.value = '';
        currentActiveSearchQuery = '';
        elements.clearSearch.style.display = 'none';
        processFiltersAndSearch();
        elements.searchInput.focus();
    });

    elements.favFilterBtn.addEventListener('click', () => {
        isViewingFavoritesOnly = !isViewingFavoritesOnly;

        if (isViewingFavoritesOnly) {
            elements.favFilterBtn.classList.add('surface-active');
            // Remove active style representation from standard chips
            document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        } else {
            elements.favFilterBtn.classList.remove('surface-active');
            // Revert fallback tracking configuration back onto standard "all" block element
            document.querySelector('.chip[data-category="all"]').classList.add('active');
            currentActiveCategory = 'all';
        }
        processFiltersAndSearch();
    });

    /* ==========================================================================
       5. PREMIUM HOVER ACCENT GLOW & INTERACTION INTERFACES
       ========================================================================== */
    window.addEventListener('mousemove', (e) => {
        elements.mouseGlow.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    });

    // Infinite Scroll Monitor Execution
    window.addEventListener('scroll', () => {
        if ((window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 600)) {
            if (currentRenderIndex < activeFilteredDataSet.length) {
                renderNextEmojiChunk();
            }
        }

        // Scroll To Top Element Monitor
        if (window.scrollY > 500) {
            elements.scrollToTop.classList.add('visible');
        } else {
            elements.scrollToTop.classList.remove('visible');
        }
    });

    elements.scrollToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    /* ==========================================================================
       6. THEMING ARCHITECTURE
       ========================================================================== */
    const computedLocalThemeSetting = localStorage.getItem('premium_emoji_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', computedLocalThemeSetting);
    synchronizeThemeIconRepresentation(computedLocalThemeSetting);

    elements.themeToggle.addEventListener('click', () => {
        const updatedTargetTheme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', updatedTargetTheme);
        localStorage.setItem('premium_emoji_theme', updatedTargetTheme);
        synchronizeThemeIconRepresentation(updatedTargetTheme);
    });

    function synchronizeThemeIconRepresentation(theme) {
        const iconInstance = elements.themeToggle.querySelector('i');
        if (theme === 'dark') {
            iconInstance.className = 'fa-solid fa-sun';
        } else {
            iconInstance.className = 'fa-solid fa-moon';
        }
    }

    /* ==========================================================================
       7. UI STATUS STATE ENGINE OVERLAYS
       ========================================================================== */
    function showLoadingState() {
        elements.skeletonGrid.classList.remove('hidden');
        elements.emojiGrid.classList.add('hidden');
        elements.errorState.classList.add('hidden');
        elements.emptyState.classList.add('hidden');
    }

    function hideStatusOverlays() {
        elements.skeletonGrid.classList.add('hidden');
        elements.emojiGrid.classList.remove('hidden');
        elements.errorState.classList.add('hidden');
        elements.emptyState.classList.add('hidden');
    }

    function showErrorState() {
        elements.skeletonGrid.classList.add('hidden');
        elements.emojiGrid.classList.add('hidden');
        elements.errorState.classList.remove('hidden');
        elements.emptyState.classList.add('hidden');
        elements.scrollLoader.classList.add('hidden');
    }

    function showEmptyState() {
        elements.skeletonGrid.classList.add('hidden');
        elements.emojiGrid.classList.add('hidden');
        elements.errorState.classList.add('hidden');
        elements.emptyState.classList.remove('hidden');
        elements.scrollLoader.classList.add('hidden');
    }

    elements.retryBtn.addEventListener('click', initializeGalleryEngine);

    /* ==========================================================================
       8. ANIMATION COUNTERS & METRIC UTILITIES
       ========================================================================== */
    function updateClientStatsDisplay() {
        elements.favBadge.textContent = clientFavoritesSet.length;
        animateMetricCounter(elements.statFavs, clientFavoritesSet.length);
        animateMetricCounter(elements.statCopied, localCopiedCounter);
    }

    function runMetricCounterAnimation(element) {
        const absoluteTarget = parseInt(element.getAttribute('data-target'), 10) || 0;
        animateMetricCounter(element, absoluteTarget);
    }

    function animateMetricCounter(element, target) {
        let initialStart = 0;
        const speedBoundary = 30; // Execution tick step rate
        const layoutTextValue = parseInt(element.textContent, 10) || 0;
        if (layoutTextValue === target) return;

        const dynamicCounterIncrement = Math.ceil(target / speedBoundary);

        const counterTaskInterval = setInterval(() => {
            initialStart += dynamicCounterIncrement;
            if (initialStart >= target) {
                element.textContent = target.toLocaleString();
                clearInterval(counterTaskInterval);
            } else {
                element.textContent = initialStart.toLocaleString();
            }
        }, 20);
    }

    let toastDismissalTimer;
    function invokeToastNotification(message) {
        const messageNode = elements.toast.querySelector('.toast-message');
        messageNode.textContent = message;

        elements.toast.classList.add('visible');
        elements.toast.setAttribute('aria-hidden', 'false');

        clearTimeout(toastDismissalTimer);
        toastDismissalTimer = setTimeout(() => {
            elements.toast.classList.remove('visible');
            elements.toast.setAttribute('aria-hidden', 'true');
        }, 2000);
    }

    // Fire Up Execution Loop
    initializeGalleryEngine();
});

// Open selected full-screen layout smoothly
function openPage(id) {
    document.getElementById(id).style.display = "flex";
    document.body.style.overflow = "hidden"; /* Hides primary background scrolling */
}

// Close active full-screen layout smoothly
function closePage(id) {
    document.getElementById(id).style.display = "none";
    document.body.style.overflow = "auto"; /* Re-enables background scrolling */
}