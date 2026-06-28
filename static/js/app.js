// ==========================================================================
// STATE MANAGEMENT & CONFIGURATION
// ==========================================================================
let allEntries = [];
let filteredEntries = [];
let selectedEntry = null;

// Mastodon Config state
let mastodonConfig = {
    instance: '',
    accessToken: '',
    username: '',
    displayName: '',
    avatar: '',
    connected: false
};

// ==========================================================================
// DOM ELEMENTS
// ==========================================================================
const DOM = {
    btnRefresh: document.getElementById('btn-refresh'),
    refreshIcon: document.getElementById('refresh-icon'),
    cacheTimeText: document.getElementById('cache-time-text'),
    entriesCountBadge: document.getElementById('entries-count-badge'),
    searchInput: document.getElementById('search-input'),
    datesListContainer: document.getElementById('dates-list-container'),
    emptyState: document.getElementById('empty-state'),
    detailsPanel: document.getElementById('details-panel'),
    selectedDateTitle: document.getElementById('selected-date-title'),
    selectedUpdateCount: document.getElementById('selected-update-count'),
    selectedSourceLink: document.getElementById('selected-source-link'),
    updatesCardsContainer: document.getElementById('updates-cards-container'),
    
    // Mastodon Setup Modal Elements
    btnMastodonConfig: document.getElementById('btn-mastodon-config'),
    mastodonConnectionIndicator: document.getElementById('mastodon-connection-indicator'),
    modalMastodonSetup: document.getElementById('modal-mastodon-setup'),
    btnCloseSetup: document.getElementById('btn-close-setup'),
    mastodonSetupStatus: document.getElementById('mastodon-setup-status'),
    mastodonInstanceInput: document.getElementById('mastodon-instance'),
    mastodonTokenInput: document.getElementById('mastodon-token'),
    btnToggleTokenVisibility: document.getElementById('btn-toggle-token-visibility'),
    btnVerifyMastodon: document.getElementById('btn-verify-mastodon'),
    btnSaveMastodon: document.getElementById('btn-save-mastodon'),
    btnDisconnectMastodon: document.getElementById('btn-disconnect-mastodon'),
    
    // Toot Composer Modal Elements
    modalTootComposer: document.getElementById('modal-toot-composer'),
    btnCloseToot: document.getElementById('btn-close-toot'),
    composerAvatar: document.getElementById('composer-avatar'),
    composerDisplayName: document.getElementById('composer-display-name'),
    composerHandle: document.getElementById('composer-handle'),
    tootStatusTextarea: document.getElementById('toot-status-textarea'),
    charCounter: document.getElementById('char-counter'),
    tootAlert: document.getElementById('toot-alert'),
    btnWebShare: document.getElementById('btn-web-share'),
    btnCancelToot: document.getElementById('btn-cancel-toot'),
    btnSubmitToot: document.getElementById('btn-submit-toot'),
    tootSubmitIcon: document.getElementById('toot-submit-icon'),
    tootSubmitText: document.getElementById('toot-submit-text')
};

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    loadMastodonConfig();
    fetchReleaseNotes(false);
    setupEventListeners();
});

// ==========================================================================
// API & NETWORK REQUESTS
// ==========================================================================

// Fetch Release Notes
async function fetchReleaseNotes(force = false) {
    setLoadingState(true);
    try {
        const url = `/api/notes${force ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.status === 'success') {
            allEntries = data.entries;
            filteredEntries = [...allEntries];
            
            // Update cache display
            DOM.cacheTimeText.textContent = `Cached at ${data.cached_at}`;
            
            // Render sidebar
            renderSidebar();
            
            // Auto-select first entry if available
            if (filteredEntries.length > 0) {
                // If there's already a selected entry, preserve it, else pick the first
                const alreadySelectedDate = selectedEntry ? selectedEntry.date : null;
                const match = filteredEntries.find(e => e.date === alreadySelectedDate);
                selectEntry(match || filteredEntries[0]);
            } else {
                showEmptyState();
            }
        } else {
            console.error('Failed to load notes:', data.message);
            alert(`Error loading release notes: ${data.message}`);
        }
    } catch (error) {
        console.error('Error fetching release notes:', error);
        alert('Failed to connect to the backend server.');
    } finally {
        setLoadingState(false);
    }
}

// Verify Mastodon Credentials
async function apiVerifyMastodon(instance, token) {
    try {
        const response = await fetch('/api/verify_mastodon', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ instance, access_token: token })
        });
        
        return await response.json();
    } catch (error) {
        console.error('Error verifying Mastodon:', error);
        return { status: 'error', message: 'Failed to verify Mastodon account.' };
    }
}

// Direct Toot API
async function apiPostToot(statusText) {
    try {
        const response = await fetch('/api/toot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                instance: mastodonConfig.instance,
                access_token: mastodonConfig.accessToken,
                status: statusText
            })
        });
        
        return await response.json();
    } catch (error) {
        console.error('Error posting toot:', error);
        return { status: 'error', message: 'Network error posting to Mastodon.' };
    }
}

// ==========================================================================
// RENDER METHODS
// ==========================================================================

// Render Sidebar Date Items
function renderSidebar() {
    DOM.entriesCountBadge.textContent = `${filteredEntries.length} Date${filteredEntries.length === 1 ? '' : 's'}`;
    DOM.datesListContainer.innerHTML = '';
    
    if (filteredEntries.length === 0) {
        DOM.datesListContainer.innerHTML = `
            <div class="sidebar-loader">
                <i class="fa-solid fa-folder-open" style="color: var(--text-muted);"></i>
                <p>No release notes match search query.</p>
            </div>
        `;
        return;
    }
    
    filteredEntries.forEach(entry => {
        const dateItem = document.createElement('button');
        dateItem.className = `date-item ${selectedEntry && selectedEntry.date === entry.date ? 'active' : ''}`;
        dateItem.setAttribute('aria-selected', selectedEntry && selectedEntry.date === entry.date ? 'true' : 'false');
        
        // Count category occurrences
        const categories = {};
        entry.updates.forEach(u => {
            categories[u.category.toLowerCase()] = (categories[u.category.toLowerCase()] || 0) + 1;
        });
        
        // Create category pills html
        let categoriesHtml = '';
        Object.keys(categories).forEach(cat => {
            categoriesHtml += `<span class="cat-pill ${cat}">${cat}</span> `;
        });
        
        dateItem.innerHTML = `
            <div class="date-item-header">
                <span class="date-item-title">${entry.date}</span>
                <span class="date-item-meta">${entry.updates.length} updates</span>
            </div>
            <div class="date-item-categories">
                ${categoriesHtml}
            </div>
        `;
        
        dateItem.addEventListener('click', () => selectEntry(entry));
        DOM.datesListContainer.appendChild(dateItem);
    });
}

// Select a release entry to show details
function selectEntry(entry) {
    selectedEntry = entry;
    
    // Highlight active sidebar item
    const dateItems = DOM.datesListContainer.querySelectorAll('.date-item');
    dateItems.forEach((item, index) => {
        const correspondingEntry = filteredEntries[index];
        if (correspondingEntry && correspondingEntry.date === entry.date) {
            item.classList.add('active');
            item.setAttribute('aria-selected', 'true');
        } else {
            item.classList.remove('active');
            item.setAttribute('aria-selected', 'false');
        }
    });
    
    // Fill main details panel
    DOM.emptyState.classList.add('hidden');
    DOM.detailsPanel.classList.remove('hidden');
    
    DOM.selectedDateTitle.textContent = entry.date;
    DOM.selectedUpdateCount.textContent = `${entry.updates.length} Update${entry.updates.length === 1 ? '' : 's'}`;
    DOM.selectedSourceLink.href = entry.link;
    
    DOM.updatesCardsContainer.innerHTML = '';
    
    if (entry.updates.length === 0) {
        DOM.updatesCardsContainer.innerHTML = `
            <div class="update-card">
                <p style="color: var(--text-secondary); text-align: center;">No specific updates defined for this date.</p>
            </div>
        `;
        return;
    }
    
    entry.updates.forEach(update => {
        const updateCard = document.createElement('section');
        updateCard.className = 'update-card';
        
        const categoryClass = update.category.toLowerCase();
        
        updateCard.innerHTML = `
            <div class="update-card-header">
                <span class="category-tag ${categoryClass}">
                    <i class="fa-solid ${getCategoryIcon(update.category)}"></i> ${update.category}
                </span>
            </div>
            <div class="update-card-content">
                ${update.html}
            </div>
            <div class="update-card-footer">
                <button class="btn btn-toot" data-id="${update.id}" title="Share this specific update to Mastodon">
                    <i class="fa-brands fa-mastodon"></i> Toot Update
                </button>
            </div>
        `;
        
        // Event listener for toot button
        const tootBtn = updateCard.querySelector('.btn-toot');
        tootBtn.addEventListener('click', () => openTootComposer(entry, update));
        
        DOM.updatesCardsContainer.appendChild(updateCard);
    });
}

function showEmptyState() {
    DOM.emptyState.classList.remove('hidden');
    DOM.detailsPanel.classList.add('hidden');
}

// Helpers for UI graphics
function getCategoryIcon(category) {
    switch (category.toLowerCase()) {
        case 'feature': return 'fa-rocket';
        case 'change': return 'fa-sliders';
        case 'deprecation': return 'fa-circle-exclamation';
        case 'fix': return 'fa-bug-slash';
        default: return 'fa-circle-info';
    }
}

// Set Loading Spinner
function setLoadingState(isLoading) {
    if (isLoading) {
        DOM.btnRefresh.disabled = true;
        DOM.refreshIcon.classList.add('fa-spin');
    } else {
        DOM.btnRefresh.disabled = false;
        DOM.refreshIcon.classList.remove('fa-spin');
    }
}

// ==========================================================================
// MASTODON CONFIGURATION ACTIONS
// ==========================================================================

// Load config from localStorage
function loadMastodonConfig() {
    const saved = localStorage.getItem('bq_release_mastodon_config');
    if (saved) {
        try {
            mastodonConfig = JSON.parse(saved);
            updateMastodonConnectionUI();
        } catch (e) {
            console.error('Error parsing Mastodon settings:', e);
        }
    }
}

// Save config to localStorage
function saveMastodonConfig() {
    localStorage.setItem('bq_release_mastodon_config', JSON.stringify(mastodonConfig));
    updateMastodonConnectionUI();
}

// Verify credentials and update UI
async function verifyAndLinkCredentials() {
    const instance = DOM.mastodonInstanceInput.value.trim();
    const token = DOM.mastodonTokenInput.value.trim();
    
    if (!instance || !token) {
        alert('Please provide both the Mastodon Instance Domain and Access Token.');
        return;
    }
    
    DOM.btnVerifyMastodon.disabled = true;
    DOM.btnVerifyMastodon.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...';
    
    const result = await apiVerifyMastodon(instance, token);
    
    if (result.status === 'success') {
        mastodonConfig = {
            instance,
            accessToken: token,
            username: result.username,
            displayName: result.display_name,
            avatar: result.avatar,
            connected: true
        };
        
        // Show connected status in verification dialog
        DOM.mastodonSetupStatus.className = 'status-box connected';
        DOM.mastodonSetupStatus.querySelector('.status-icon').className = 'fa-solid fa-circle-check status-icon';
        DOM.mastodonSetupStatus.querySelector('.status-title').textContent = `Connected: @${result.username}`;
        DOM.mastodonSetupStatus.querySelector('.status-desc').textContent = `Successfully verified on ${instance}.`;
        
        DOM.btnSaveMastodon.disabled = false;
        DOM.btnDisconnectMastodon.classList.remove('hidden');
    } else {
        mastodonConfig.connected = false;
        DOM.mastodonSetupStatus.className = 'status-box disconnected';
        DOM.mastodonSetupStatus.querySelector('.status-icon').className = 'fa-solid fa-triangle-exclamation status-icon';
        DOM.mastodonSetupStatus.querySelector('.status-title').textContent = 'Verification Failed';
        DOM.mastodonSetupStatus.querySelector('.status-desc').textContent = result.message || 'Please check your domain and token.';
        
        DOM.btnSaveMastodon.disabled = true;
    }
    
    DOM.btnVerifyMastodon.disabled = false;
    DOM.btnVerifyMastodon.innerHTML = '<i class="fa-solid fa-circle-check"></i> Verify & Link';
}

function disconnectMastodon() {
    mastodonConfig = {
        instance: '',
        accessToken: '',
        username: '',
        displayName: '',
        avatar: '',
        connected: false
    };
    
    localStorage.removeItem('bq_release_mastodon_config');
    updateMastodonConnectionUI();
    
    // Clear inputs
    DOM.mastodonInstanceInput.value = '';
    DOM.mastodonTokenInput.value = '';
    
    // Reset status box
    DOM.mastodonSetupStatus.className = 'status-box disconnected';
    DOM.mastodonSetupStatus.querySelector('.status-icon').className = 'fa-solid fa-circle-info status-icon';
    DOM.mastodonSetupStatus.querySelector('.status-title').textContent = 'Status: Disconnected';
    DOM.mastodonSetupStatus.querySelector('.status-desc').textContent = 'Provide an instance URL and access token to post directly.';
    
    DOM.btnSaveMastodon.disabled = true;
    DOM.btnDisconnectMastodon.classList.add('hidden');
    
    alert('Mastodon integration disconnected.');
}

function updateMastodonConnectionUI() {
    if (mastodonConfig.connected) {
        DOM.mastodonConnectionIndicator.className = 'indicator-dot connected';
        DOM.mastodonConnectionIndicator.title = `Connected as @${mastodonConfig.username}@${mastodonConfig.instance}`;
        DOM.btnMastodonConfig.querySelector('.btn-text').textContent = `@${mastodonConfig.username}`;
    } else {
        DOM.mastodonConnectionIndicator.className = 'indicator-dot disconnected';
        DOM.mastodonConnectionIndicator.title = 'Disconnected';
        DOM.btnMastodonConfig.querySelector('.btn-text').textContent = 'Mastodon Link';
    }
}

// ==========================================================================
// TOOT COMPOSER & POSTING
// ==========================================================================
let currentTootData = {
    text: '',
    link: '',
    category: '',
    date: ''
};

function openTootComposer(entry, update) {
    // Hide alert
    DOM.tootAlert.classList.add('hidden');
    
    // Populate profile section
    if (mastodonConfig.connected) {
        DOM.composerProfileSection.classList.remove('hidden');
        DOM.composerAvatar.src = mastodonConfig.avatar || 'https://placehold.co/40x40/5c35b4/ffffff?text=M';
        DOM.composerDisplayName.textContent = mastodonConfig.displayName;
        DOM.composerHandle.textContent = `@${mastodonConfig.username}@${mastodonConfig.instance}`;
        DOM.btnSubmitToot.classList.remove('hidden');
    } else {
        // Disconnected - direct submit is not possible, prompt they can use web share link
        DOM.composerProfileSection.classList.add('hidden');
        DOM.btnSubmitToot.classList.add('hidden');
    }
    
    // Generate default status content
    // Clean markdown/HTML snippets from text to fit comfortably
    let cleanText = update.text;
    
    // Construct default draft text
    const emoji = getCategoryEmoji(update.category);
    const dateFormatted = entry.date;
    const header = `${emoji} BigQuery Release: ${update.category} (${dateFormatted})\n\n`;
    const hashtags = `\n\n#BigQuery #GoogleCloud #DataWarehouse`;
    const readMore = `\n\nRead details: ${entry.link}`;
    
    // Max characters = 500. Calculate safe text limit
    const wrapperLength = header.length + hashtags.length + readMore.length;
    const maxTextLen = 500 - wrapperLength - 5; // buffer
    
    if (cleanText.length > maxTextLen) {
        cleanText = cleanText.substring(0, maxTextLen) + '...';
    }
    
    const draftText = `${header}${cleanText}${readMore}${hashtags}`;
    
    DOM.tootStatusTextarea.value = draftText;
    currentTootData = {
        text: cleanText,
        link: entry.link,
        category: update.category,
        date: entry.date
    };
    
    updateCharCounter();
    
    // Open Modal
    DOM.modalTootComposer.classList.remove('hidden');
}

function getCategoryEmoji(category) {
    switch (category.toLowerCase()) {
        case 'feature': return '🚀';
        case 'change': return '🔄';
        case 'deprecation': return '⚠️';
        case 'fix': return '🛠️';
        default: return '📢';
    }
}

function updateCharCounter() {
    const textLen = DOM.tootStatusTextarea.value.length;
    DOM.charCounter.textContent = `${textLen} / 500`;
    
    if (textLen > 500) {
        DOM.charCounter.classList.add('warning');
        DOM.btnSubmitToot.disabled = true;
    } else {
        DOM.charCounter.classList.remove('warning');
        DOM.btnSubmitToot.disabled = false;
    }
}

// Send Direct Toot
async function submitToot() {
    const tootText = DOM.tootStatusTextarea.value.trim();
    if (!tootText) return;
    
    DOM.btnSubmitToot.disabled = true;
    DOM.tootSubmitIcon.className = 'fa-solid fa-spinner fa-spin';
    DOM.tootSubmitText.textContent = 'Posting...';
    DOM.tootAlert.classList.add('hidden');
    
    const response = await apiPostToot(tootText);
    
    if (response.status === 'success') {
        DOM.tootAlert.className = 'alert success';
        DOM.tootAlert.querySelector('.alert-icon').className = 'fa-solid fa-circle-check alert-icon';
        DOM.tootAlert.querySelector('.alert-message').innerHTML = `Tooted successfully! <a href="${response.url}" target="_blank" rel="noopener noreferrer">View Post</a>`;
        DOM.tootAlert.classList.remove('hidden');
        
        // Auto close modal after 2 seconds
        setTimeout(() => {
            closeModals();
        }, 2500);
    } else {
        DOM.tootAlert.className = 'alert error';
        DOM.tootAlert.querySelector('.alert-icon').className = 'fa-solid fa-circle-exclamation alert-icon';
        DOM.tootAlert.querySelector('.alert-message').textContent = response.message || 'Error posting status to Mastodon.';
        DOM.tootAlert.classList.remove('hidden');
    }
    
    DOM.btnSubmitToot.disabled = false;
    DOM.tootSubmitIcon.className = 'fa-solid fa-paper-plane';
    DOM.tootSubmitText.textContent = 'Toot Now';
}

// Fallback: Web Share Intent URL
function openWebShareIntent() {
    const statusText = encodeURIComponent(DOM.tootStatusTextarea.value);
    
    // If connected, we use their instance domain. Otherwise, fallback to mastodon.social
    const domain = (mastodonConfig.connected && mastodonConfig.instance) ? mastodonConfig.instance : 'mastodon.social';
    const cleanDomain = domain.replace('https://', '').replace('http://', '').split('/')[0];
    
    const shareUrl = `https://${cleanDomain}/share?text=${statusText}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    closeModals();
}

// ==========================================================================
// SEARCH & FILTER LOGIC
// ==========================================================================
function handleSearch() {
    const query = DOM.searchInput.value.toLowerCase().trim();
    
    if (!query) {
        filteredEntries = [...allEntries];
    } else {
        filteredEntries = allEntries.map(entry => {
            // Find updates that match the query
            const matchingUpdates = entry.updates.filter(update => {
                return update.category.toLowerCase().includes(query) || 
                       update.text.toLowerCase().includes(query);
            });
            
            // Return copy of entry but only with matching updates
            if (matchingUpdates.length > 0) {
                return {
                    ...entry,
                    updates: matchingUpdates
                };
            }
            return null;
        }).filter(entry => entry !== null);
    }
    
    renderSidebar();
    
    // Select first entry from search results or clear details panel
    if (filteredEntries.length > 0) {
        // Try to keep selection if it's still in the results
        const stillPresent = filteredEntries.find(e => e.date === selectedEntry?.date);
        selectEntry(stillPresent || filteredEntries[0]);
    } else {
        showEmptyState();
    }
}

// ==========================================================================
// MODALS MANAGEMENT
// ==========================================================================
function openSetupModal() {
    // Populate fields if config is loaded
    if (mastodonConfig.instance) {
        DOM.mastodonInstanceInput.value = mastodonConfig.instance;
        DOM.mastodonTokenInput.value = mastodonConfig.accessToken;
        
        DOM.mastodonSetupStatus.className = 'status-box connected';
        DOM.mastodonSetupStatus.querySelector('.status-icon').className = 'fa-solid fa-circle-check status-icon';
        DOM.mastodonSetupStatus.querySelector('.status-title').textContent = `Linked Account: @${mastodonConfig.username}`;
        DOM.mastodonSetupStatus.querySelector('.status-desc').textContent = `Connected with instance: ${mastodonConfig.instance}`;
        
        DOM.btnSaveMastodon.disabled = false;
        DOM.btnDisconnectMastodon.classList.remove('hidden');
    } else {
        DOM.mastodonInstanceInput.value = '';
        DOM.mastodonTokenInput.value = '';
        
        DOM.mastodonSetupStatus.className = 'status-box disconnected';
        DOM.mastodonSetupStatus.querySelector('.status-icon').className = 'fa-solid fa-circle-info status-icon';
        DOM.mastodonSetupStatus.querySelector('.status-title').textContent = 'Status: Disconnected';
        DOM.mastodonSetupStatus.querySelector('.status-desc').textContent = 'Provide an instance URL and access token to post directly.';
        
        DOM.btnSaveMastodon.disabled = true;
        DOM.btnDisconnectMastodon.classList.add('hidden');
    }
    
    DOM.modalMastodonSetup.classList.remove('hidden');
}

function closeModals() {
    DOM.modalMastodonSetup.classList.add('hidden');
    DOM.modalTootComposer.classList.add('hidden');
}

// ==========================================================================
// EVENTS LISTENERS SETUP
// ==========================================================================
function setupEventListeners() {
    // Refresh feed button
    DOM.btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search input typing
    let searchTimeout;
    DOM.searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(handleSearch, 200);
    });
    
    // Mastodon config button (top-right)
    DOM.btnMastodonConfig.addEventListener('click', openSetupModal);
    
    // Setup modal closing
    DOM.btnCloseSetup.addEventListener('click', closeModals);
    
    // Setup Modal Verify credentials
    DOM.btnVerifyMastodon.addEventListener('click', verifyAndLinkCredentials);
    
    // Setup Modal Save credentials
    DOM.btnSaveMastodon.addEventListener('click', () => {
        saveMastodonConfig();
        closeModals();
        alert('Mastodon connection settings saved!');
    });
    
    // Setup Modal Disconnect/Reset credentials
    DOM.btnDisconnectMastodon.addEventListener('click', disconnectMastodon);
    
    // Toggle token input visibility
    DOM.btnToggleTokenVisibility.addEventListener('click', () => {
        const input = DOM.mastodonTokenInput;
        const icon = DOM.btnToggleTokenVisibility.querySelector('i');
        if (input.type === 'password') {
            input.type = 'text';
            icon.className = 'fa-solid fa-eye-slash';
        } else {
            input.type = 'password';
            icon.className = 'fa-solid fa-eye';
        }
    });
    
    // Close composer modal
    DOM.btnCloseToot.addEventListener('click', closeModals);
    DOM.btnCancelToot.addEventListener('click', closeModals);
    
    // Composer text area input
    DOM.tootStatusTextarea.addEventListener('input', updateCharCounter);
    
    // Share buttons
    DOM.btnWebShare.addEventListener('click', openWebShareIntent);
    DOM.btnSubmitToot.addEventListener('click', submitToot);
    
    // Close modals on clicking outside the card
    window.addEventListener('click', (e) => {
        if (e.target === DOM.modalMastodonSetup) {
            closeModals();
        }
        if (e.target === DOM.modalTootComposer) {
            closeModals();
        }
    });
}
