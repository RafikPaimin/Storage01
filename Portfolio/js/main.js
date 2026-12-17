// Resume PDF on Google Drive: /preview for the embedded viewer, uc?export=download for saving.
const RESUME_ID = '1_9vGzt6GhDTFYdNr7kzGIZCMuckrp0xO';
const RESUME_URL = `https://drive.google.com/file/d/${RESUME_ID}/preview`;
const RESUME_DOWNLOAD_URL = `https://drive.google.com/uc?export=download&id=${RESUME_ID}`;

// Time Update Logic
const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'long',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
});

function updateTime() {
    const clockElement = document.getElementById('clock');
    if (!clockElement) return;
    clockElement.textContent = timeFormatter.format(new Date());
}

// Initialize Timer
updateTime();
setInterval(updateTime, 1000);

// Global State Variables
let isDarkMode = false;
let isDragEnabled = false; // Default: Off
let isSingleClickOpen = true; // Default: On ("Disable Double-Click" toggle on = single click opens)

// Load Settings from LocalStorage
function loadSettings() {
    const savedDarkMode = localStorage.getItem('darkMode');
    const savedDragIcons = localStorage.getItem('dragIcons');
    const savedTaskbarBottom = localStorage.getItem('taskbarBottom');
    const savedSingleClick = localStorage.getItem('singleClick');

    // Get elements locally since global consts might not be initialized yet
    const _toggleDark = document.getElementById('dark-mode-toggle');
    const _toggleDrag = document.getElementById('drag-icon-toggle');
    const _toggleSingleClick = document.getElementById('single-click-toggle');
    const _btnTop = document.getElementById('pos-top');
    const _btnBottom = document.getElementById('pos-bottom');

    // Apply Dark Mode
    if (savedDarkMode === 'true') {
        document.body.classList.add('dark-mode');
        isDarkMode = true;
        if (_toggleDark) _toggleDark.checked = true;
    }

    // Apply Drag Icons
    if (savedDragIcons === 'true') {
        isDragEnabled = true;
        if (_toggleDrag) _toggleDrag.checked = true;
        // Function declarations are hoisted, so this is safe
        if (typeof updateIconCursors === 'function') updateIconCursors();
    }

    // Apply Taskbar Position
    if (savedTaskbarBottom === 'true') {
        document.body.classList.add('taskbar-bottom');
        if (_btnBottom) _btnBottom.classList.add('active');
        if (_btnTop) _btnTop.classList.remove('active');
        if (typeof updateMaximizedWindows === 'function') updateMaximizedWindows(true);
    }

    // Apply Single Click
    if (savedSingleClick === 'false') {
        isSingleClickOpen = false;
    }
    if (_toggleSingleClick) _toggleSingleClick.checked = isSingleClickOpen;
}

// Call loadSettings on startup
loadSettings();

// Updates Popup Logic
const latestBtn = document.getElementById('latestBtn');
const updatesPopup = document.getElementById('updates-popup');
const updatesList = document.getElementById('updates-list');
const refreshUpdatesBtn = document.getElementById('refresh-updates');

// Helper: Calculate Time Ago
function timeAgo(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);
    
    let interval = Math.floor(seconds / 31536000);
    if (interval >= 1) return interval + (interval === 1 ? " year ago" : " years ago");
    
    interval = Math.floor(seconds / 2592000);
    if (interval >= 1) return interval + (interval === 1 ? " month ago" : " months ago");
    
    interval = Math.floor(seconds / 604800);
    if (interval >= 1) return interval + (interval === 1 ? " week ago" : " weeks ago");
    
    interval = Math.floor(seconds / 86400);
    if (interval >= 1) return interval + (interval === 1 ? " day ago" : " days ago");
    
    interval = Math.floor(seconds / 3600);
    if (interval >= 1) return interval + (interval === 1 ? " hour ago" : " hours ago");
    
    interval = Math.floor(seconds / 60);
    if (interval >= 1) return interval + (interval === 1 ? " minute ago" : " minutes ago");
    
    return "just now";
}

// Update Badge Count Only (no DOM/image build - keeps initial load network-light)
function updateBadgeCount() {
    if (!window.updatesData) return;
    const latestBtn = document.getElementById('latestBtn');
    const dot = latestBtn ? latestBtn.querySelector('.notification-dot') : null;
    if (!dot) return;

    const count = window.updatesData.length;
    if (count > 0) {
        dot.textContent = count > 9 ? '9+' : count;
        dot.style.display = 'flex';
        latestBtn.classList.add('shaking');
    } else {
        dot.style.display = 'none';
        latestBtn.classList.remove('shaking');
    }
}

// Render Updates Function (builds list items + images - only call when popup is actually opened)
function renderUpdates() {
    // Check if updatesData is available globally
    if (!window.updatesData || !updatesList) return;
    updatesList.innerHTML = '';

    window.updatesData.forEach(update => {
        const timeString = timeAgo(update.date);
        const item = document.createElement('div');
        item.className = 'update-item';
        item.innerHTML = `
            <img src="${update.profileImage}" alt="Profile" class="update-img" loading="lazy">
            <div class="update-content">
                <div class="update-msg">${update.message}</div>
                <div class="update-time">${timeString}</div>
            </div>
        `;
        updatesList.appendChild(item);
    });
}

// Initialize Updates Logic
if (latestBtn && updatesPopup) {
    // Badge only on load - defer image-heavy list render until popup first opens
    updateBadgeCount();
    let updatesRendered = false;

    latestBtn.addEventListener('click', (e) => {
        e.stopPropagation();

        if (!updatesRendered) {
            renderUpdates();
            updatesRendered = true;
        }

        // Remove dot logic
        const dot = latestBtn.querySelector('.notification-dot');
        if (dot) {
            dot.style.display = 'none'; // Hide instead of remove
            latestBtn.classList.remove('shaking');
        }

        // Toggle Popup
        const isVisible = updatesPopup.style.display === 'block';
        updatesPopup.style.display = isVisible ? 'none' : 'block';

        // Hide settings popup if open
        if (settingsPopup) settingsPopup.style.display = 'none';
        // Hide context menu if open
        if (contextMenu) contextMenu.style.display = 'none';
    });
}

// Refresh Button Logic
if (refreshUpdatesBtn) {
    refreshUpdatesBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        updatesList.innerHTML = '<div style="padding: 20px; text-align: center; opacity: 0.6;">Refreshing...</div>';
        // Simulate network delay
        setTimeout(renderUpdates, 500);
    });
}

// Draggable Icon Logic (Generic for all desktop icons)
const desktopIcons = document.querySelectorAll('.desktop-icon');

// Use a shared z-index counter to bring clicked icons to front
let highestZIndex = 100; 

desktopIcons.forEach(icon => {
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    icon.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return; // Only the left button starts a drag - right-click must reach the context menu untouched
        if (!isDragEnabled) return; // Prevent drag if disabled

        // Bring to front
        highestZIndex++;
        icon.style.zIndex = highestZIndex;

        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        
        // Get initial position
        const rect = icon.getBoundingClientRect();
        
        // If absolute styling isn't set yet (first drag), set it relative to viewport
        if (icon.style.position !== 'absolute') {
            // Create placeholder to prevent layout shift of siblings
            const placeholder = document.createElement('div');
            placeholder.style.width = rect.width + 'px';
            placeholder.style.height = rect.height + 'px';
            placeholder.style.flexShrink = '0'; // Prevent flex shrinking
            placeholder.classList.add('icon-placeholder'); // Mark as placeholder for cleanup
            
            // Insert placeholder where the icon is currently
            icon.parentNode.insertBefore(placeholder, icon);
            
            // Now switch to absolute
            icon.style.position = 'absolute';
            // Account for scroll
            icon.style.left = (rect.left + window.scrollX) + 'px';
            icon.style.top = (rect.top + window.scrollY) + 'px';
            
            // Move to body to allow free dragging without container constraints
            document.body.appendChild(icon); 
        }
        
        // Update initial values based on current absolute position
        initialLeft = parseFloat(icon.style.left) || 0;
        initialTop = parseFloat(icon.style.top) || 0;
        
        icon.style.cursor = 'grabbing';
        e.preventDefault(); 
        
        // Setup move/up listeners specifically for this drag session
        const onMouseMove = (moveEvent) => {
            if (!isDragging) return;
            moveEvent.preventDefault();
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            icon.style.left = `${initialLeft + dx}px`;
            icon.style.top = `${initialTop + dy}px`;
        };

        const onMouseUp = () => {
            isDragging = false;
            icon.style.cursor = 'default';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });

    // Right Click (Context Menu) for Desktop Icons
    icon.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation(); // Prevent global context menu

        currentClickedIcon = icon; // Store reference

        // Position the menu
        let x = e.clientX;
        let y = e.clientY;
        
        // Adjust bounds
        const winWidth = window.innerWidth;
        const winHeight = window.innerHeight;
        const menuWidth = 150; 
        const menuHeight = 80; 
        
        if (x + menuWidth > winWidth) x -= menuWidth;
        if (y + menuHeight > winHeight) y -= menuHeight;
        
        // Show/Hide Download option based on icon ID
        if (icon.id === 'icon-about') {
            menuIconDownload.style.display = 'flex';
        } else {
            menuIconDownload.style.display = 'none';
        }

        closeAllContextMenus();
        iconContextMenu.style.left = `${x}px`;
        iconContextMenu.style.top = `${y}px`;
        iconContextMenu.style.display = 'block';
    });
});

// Context Menu Logic
const contextMenu = document.getElementById('context-menu');
const taskbarContextMenu = document.getElementById('taskbar-context-menu'); // New context menu
const iconContextMenu = document.getElementById('icon-context-menu'); // Desktop Icon context menu
const menuRefresh = document.getElementById('menu-refresh');
const menuCloseAll = document.getElementById('menu-close-all');
const menuReload = document.getElementById('menu-reload');
const menuCloseApp = document.getElementById('menu-close-app'); // New close item
const menuIconOpen = document.getElementById('menu-icon-open');
const menuIconDownload = document.getElementById('menu-icon-download');

// Only one context menu (desktop / taskbar-app / desktop-icon) should ever be visible at once -
// call this before showing any of them so opening a new one always closes whichever is open.
function closeAllContextMenus() {
    if (contextMenu) contextMenu.style.display = 'none';
    if (taskbarContextMenu) taskbarContextMenu.style.display = 'none';
    if (iconContextMenu) iconContextMenu.style.display = 'none';
}

let currentTaskbarApp = null; // Store reference to right-clicked app
let currentClickedIcon = null; // Store reference to right-clicked icon

// Window Elements (Removed static reference)
// const portfolioWindow = document.getElementById('portfolio-window'); // No longer needed
// const winCloseBtn = document.getElementById('win-close-btn'); // No longer needed
// const windowGrid = document.getElementById('window-grid'); // No longer needed
// const windowTitle = document.getElementById('window-title-text'); // No longer needed
// const crumbCurrent = document.getElementById('crumb-current'); // No longer needed

// Content Data
const contentData = {
    'icon-about': {
        title: 'Resume',
        items: [
            { icon: '📄', label: 'My Resume.pdf', sub: 'PDF Document' },
            { icon: '📄', label: 'Cover_Letter.docx', sub: 'Word Document' },
            { icon: '🎓', label: 'Certificates', sub: 'Folder' },
            { icon: '👤', label: 'Profile', sub: 'Personal Info' }
        ]
    },
    'icon-games': {
        title: 'Games Portfolio',
        items: [
            { icon: '🎮', label: 'Unity Projects', sub: 'Folder' },
            { icon: '🕹️', label: 'Unreal Engine', sub: 'Folder' },
            { icon: '👾', label: 'Game Jam 2023', sub: 'Build Build' },
            { icon: '🎲', label: 'Mobile Casual', sub: 'Prototype' }
        ]
    },
    'icon-web': {
        title: 'Web Portfolio',
        items: [
            { icon: '🌐', label: 'E-Commerce Site', sub: 'React Project' },
            { icon: '🎨', label: 'Portfolio v1', sub: 'HTML/CSS' },
            { icon: '📱', label: 'Dashboard App', sub: 'Vue.js' },
            { icon: '🖌️', label: 'UI Designs', sub: 'Figma' }
        ]
    }
};

// Games Portfolio: grid of games -> click opens detail (info, video, screenshots).
function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setupGamesBrowser(windowEl, grid, games) {
    const bc = windowEl.querySelector('.breadcrumb');
    const root = windowEl.querySelector('.crumb-current').textContent;
    function setCrumbs(detail) {
        bc.innerHTML = '<span class="crumb-item no-hover">Rafik Paimin</span><span class="crumb-separator">›</span>' +
            (detail
                ? '<span class="crumb-item crumb-parent">' + escHtml(root) + '</span><span class="crumb-separator">›</span><span class="crumb-item crumb-current">' + escHtml(detail) + '</span>'
                : '<span class="crumb-item crumb-current">' + escHtml(root) + '</span>');
        const p = bc.querySelector('.crumb-parent');
        if (p) p.addEventListener('click', () => showGrid(searchInput.value));
    }
    const searchInput = windowEl.querySelector('.search-bar input');
    const searchBar = windowEl.querySelector('.search-bar');
    let view = 'grid';
    try { view = localStorage.getItem('portfolioView') === 'list' ? 'list' : 'grid'; } catch (e) {}
    const tools = document.createElement('div');
    tools.className = 'header-tools';
    searchBar.parentNode.insertBefore(tools, searchBar);
    tools.innerHTML = `<div class="view-toggle" role="group" aria-label="View">
        <button type="button" data-view="grid" title="Grid view" aria-label="Grid view"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg></button>
        <button type="button" data-view="list" title="List view" aria-label="List view"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/></svg></button>
    </div>`;
    tools.appendChild(searchBar);
    const toggleEl = tools.querySelector('.view-toggle');
    function syncToggle() {
        tools.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    }
    tools.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
        view = b.dataset.view;
        try { localStorage.setItem('portfolioView', view); } catch (e) {}
        syncToggle();
        if (!grid.querySelector('.game-detail')) showGrid(searchInput.value);
    }));
    syncToggle();

    function showGrid(filter) {
        const q = (filter || '').trim().toLowerCase();
        grid.className = 'content-grid ' + (view === 'list' ? 'game-list' : 'game-grid');
        setCrumbs();
        toggleEl.style.display = '';
        grid.innerHTML = '';
        games.filter(g => !q || (g.title + ' ' + g.tags.join(' ') + ' ' + g.platform).toLowerCase().includes(q))
            .forEach(g => {
                const i = games.indexOf(g);
                const div = document.createElement('div');
                div.className = view === 'list' ? 'game-row' : 'game-tile';
                const art = g.cover
                    ? `<img class="${g.fit === 'contain' ? 'fit-contain' : ''}${g.blend ? ' blend' : ''}" src="${escHtml(g.cover)}" alt="${escHtml(g.title)}" loading="lazy">`
                    : `<span class="game-tile-emoji">${g.icon || '🎮'}</span>`;
                const artHtml = `<div class="game-tile-art" style="--h:${(i * 47 + 200) % 360}${g.bg ? ';background:' + escHtml(g.bg) : ''}">${art}</div>`;
                if (view === 'list') {
                    div.innerHTML = `${artHtml}
                    <div class="game-row-main">
                        <div class="game-tile-title">${escHtml(g.title)}</div>
                        <div class="game-tile-sub">${escHtml(g.platform)}</div>
                    </div>
                    <div class="game-row-meta">${escHtml(g.year)}${g.studio ? ' · ' + escHtml(g.studio) : ''}</div>`;
                } else div.innerHTML = `
                    ${artHtml}
                    <div class="game-tile-info">
                        <div class="game-tile-title">${escHtml(g.title)}</div>
                        <div class="game-tile-sub">${escHtml(g.platform)}</div>
                    </div>`;
                div.addEventListener('click', () => showDetail(g));
                grid.appendChild(div);
            });
    }

    function showDetail(g) {
        grid.className = 'content-grid game-detail-wrap';
        setCrumbs(g.title);
        toggleEl.style.display = 'none';
        const media = g.video
            ? `<div class="game-video"><iframe src="https://www.youtube.com/embed/${encodeURIComponent(g.video)}" title="${escHtml(g.title)} video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`
            : '';
        const shots = g.screenshots && g.screenshots.length
            ? g.screenshots.map((u, i) => `<a href="${escHtml(u)}" data-shot="${i}"><img src="${escHtml(u)}" alt="${escHtml(g.title)} screenshot" loading="lazy"></a>`).join('')
            : `<div class="game-shot-empty">${g.confidential ? '🔒 Confidential' : 'Screenshots coming soon'}</div>`;
        grid.innerHTML = `
            <div class="game-detail">
                <button class="game-back" type="button">‹ Back</button>
                <div class="game-head">
                    ${g.cover ? (g.bg ? `<div class="game-cover game-cover-bg" style="background:${escHtml(g.bg)}"><img class="fit-contain${g.blend ? ' blend' : ''}" src="${escHtml(g.cover)}" alt=""></div>` : `<img class="game-cover ${g.fit === 'contain' ? 'fit-contain' : ''}" src="${escHtml(g.cover)}" alt="">`) : `<div class="game-cover game-cover-emoji">${g.icon || '🎮'}</div>`}
                    <div>
                        <h2 class="game-title">${escHtml(g.title)}</h2>
                        <div class="game-meta"><b>Role:</b> ${escHtml(g.role)}</div>
                        <div class="game-meta"><b>Platform:</b> ${escHtml(g.platform)}</div>
                        <div class="game-meta"><b>Client:</b> ${escHtml(g.client)}</div>
                        <div class="game-meta"><b>Year:</b> ${escHtml(g.year)}</div>
                        ${g.studio ? `<div class="game-meta"><b>Studio:</b> ${escHtml(g.studio)}</div>` : ''}
                    </div>
                </div>
                ${g.link ? `<a class="game-link" href="${escHtml(g.link)}" target="_blank" rel="noopener">Visit site ↗</a>` : ''}
                <p class="game-summary">${escHtml(g.summary)}</p>
                <div class="game-tags">${g.tags.map(t => `<span>${escHtml(t)}</span>`).join('')}</div>
                ${media}
                <h3 class="game-sub">Screenshots</h3>
                <div class="game-shots">${shots}</div>
            </div>`;
        grid.querySelector('.game-back').addEventListener('click', () => showGrid(searchInput.value));
        grid.querySelectorAll('a[data-shot]').forEach(a => a.addEventListener('click', e => {
            e.preventDefault();
            openShotLightbox(g.screenshots, +a.dataset.shot, g.title);
        }));
        grid.scrollTop = 0;
    }

    // In-page modal for screenshots: arrows / swipe-free prev-next, Esc or backdrop click closes.
    function openShotLightbox(list, start, title) {
        let idx = start;
        const lb = document.createElement('div');
        lb.className = 'shot-lb';
        lb.innerHTML = '<img alt=""><button type="button" class="lb-close" aria-label="Close">✕</button>' +
            (list.length > 1 ? '<button type="button" class="lb-prev" aria-label="Previous">‹</button><button type="button" class="lb-next" aria-label="Next">›</button><div class="lb-count"></div>' : '');
        const img = lb.querySelector('img');
        const count = lb.querySelector('.lb-count');
        const show = n => {
            idx = (n + list.length) % list.length;
            img.src = list[idx];
            watchImg(img);
            img.alt = title + ' screenshot ' + (idx + 1);
            if (count) count.textContent = (idx + 1) + ' / ' + list.length;
        };
        const close = () => { document.removeEventListener('keydown', onKey, true); lb.remove(); };
        const onKey = e => {
            if (e.key === 'Escape') { e.stopPropagation(); close(); }
            else if (e.key === 'ArrowLeft') show(idx - 1);
            else if (e.key === 'ArrowRight') show(idx + 1);
        };
        lb.addEventListener('click', e => {
            if (e.target.closest('.lb-close') || e.target === lb) close();
            else if (e.target.closest('.lb-prev')) show(idx - 1);
            else if (e.target.closest('.lb-next')) show(idx + 1);
        });
        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(lb);
        show(idx);
    }

    searchInput.addEventListener('input', () => showGrid(searchInput.value));
    showGrid();
}

// Taskbar Apps Container
const taskbarAppsContainer = document.getElementById('taskbar-apps');

// Window Factory Logic
let highestWindowZIndex = 2000;

function createWindow(id) {
    const content = contentData[id];
    if (!content) return;

    // Check if window already exists
    const existingWindow = document.getElementById(`window-${id}`);
    if (existingWindow) {
        // If minimized, restore it
        if (existingWindow.classList.contains('minimized') || existingWindow.style.opacity === '0') {
            restoreWindow(existingWindow, existingWindow.taskbarBtn);
        } else {
            // Just bring to front and focus
            highestWindowZIndex++;
            existingWindow.style.zIndex = highestWindowZIndex;
            
            // Highlight taskbar button
            document.querySelectorAll('.taskbar-app').forEach(btn => btn.classList.remove('active'));
            if (existingWindow.taskbarBtn) existingWindow.taskbarBtn.classList.add('active');
            
            // Add shake/attention effect if needed
        }
        return;
    }

    highestWindowZIndex++;
    
    // Create new window with deterministic ID based on icon ID
    const winId = `window-${id}`;
    const windowEl = document.createElement('div');
    windowEl.className = 'window-container';
    windowEl.id = winId;
    windowEl.style.zIndex = highestWindowZIndex;
    
    // Initial hidden state for animation
    windowEl.style.opacity = '0';
    windowEl.style.transform = 'translate(-50%, -50%) scale(0.5)';
    windowEl.style.display = 'flex';

    // Create Taskbar Button
    const taskbarBtn = document.createElement('div');
    taskbarBtn.className = 'taskbar-app active';
    
    // Get original icon SVG
    const originalIcon = document.getElementById(id);
    const iconSvg = originalIcon ? originalIcon.querySelector('.icon-img').innerHTML : '📂';

    taskbarBtn.innerHTML = `
        <span class="app-icon">${iconSvg}</span>
        <span class="app-title">${content.title}</span>
    `;

    // Deactivate other buttons
    document.querySelectorAll('.taskbar-app').forEach(btn => btn.classList.remove('active'));

    // Taskbar Button Click Logic
    taskbarBtn.addEventListener('click', () => {
        const isMinimized = windowEl.classList.contains('minimized');
        const isActive = parseInt(windowEl.style.zIndex) === highestWindowZIndex && !isMinimized;
        
        if (isActive) {
            // Minimize
            minimizeWindow(windowEl, taskbarBtn);
        } else {
            // Restore / Bring to Front
            restoreWindow(windowEl, taskbarBtn);
        }
    });

    if (taskbarAppsContainer) {
        taskbarAppsContainer.appendChild(taskbarBtn);
    }

    // Link button to window for easy access in events
    windowEl.taskbarBtn = taskbarBtn;
    taskbarBtn.windowEl = windowEl; // Link window to button

    // Taskbar Button Right Click Logic
    taskbarBtn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation(); // Stop bubbling to document context menu

        currentTaskbarApp = taskbarBtn; // Store reference

        // Position the menu
        let x = e.clientX;
        let y = e.clientY;
        
        // Adjust bounds
        const winWidth = window.innerWidth;
        const winHeight = window.innerHeight;
        const menuWidth = 150; // Approx
        const menuHeight = 50; 
        
        // If taskbar is at bottom, position above taskbar
        if (document.body.classList.contains('taskbar-bottom')) {
             // Snap to just above the taskbar (40px)
             y = winHeight - 40 - menuHeight + 10; // +10 because menuHeight (50) is generous for 1 item
        } else {
             if (y + menuHeight > winHeight) y = winHeight - menuHeight - 10;
        }

        closeAllContextMenus();
        taskbarContextMenu.style.left = `${x}px`;
        taskbarContextMenu.style.top = `${y}px`;
        taskbarContextMenu.style.display = 'block';
    });

    // Construct HTML content
    if (id === 'icon-about') {
        // PDF / Resume View Layout
        windowEl.innerHTML = `
            <div class="window-header">
                <div class="window-title">
                    <span class="window-icon">${iconSvg}</span>
                    <span class="window-title-text">My Resume.pdf</span>
                </div>
                <div class="window-controls">
                    <button class="win-btn minimize">─</button>
                    <button class="win-btn maximize">□</button>
                    <button class="win-btn close">✕</button>
                </div>
            </div>
            <div class="window-body pdf-body">
                <div class="pdf-toolbar">
                    <span class="pdf-tool">Resume</span>
                    <div class="pdf-divider"></div>
                    <span class="pdf-tool">-</span>
                    <span class="pdf-tool">100%</span>
                    <span class="pdf-tool">+</span>
                    <button class="pdf-save-btn">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                            <polyline points="7 10 12 15 17 10"></polyline>
                            <line x1="12" y1="15" x2="12" y2="3"></line>
                        </svg>
                        Save as PDF
                    </button>
                </div>
                <div class="pdf-content pdf-embed">
                    <iframe class="pdf-frame" src="${RESUME_URL}" title="My Resume.pdf"></iframe>
                </div>
            </div>
        `;
        document.body.appendChild(windowEl); // Add to DOM
        const saveBtn = windowEl.querySelector('.pdf-save-btn');
        if (saveBtn) saveBtn.addEventListener('click', () => {
            const link = document.createElement('a');
            link.href = RESUME_DOWNLOAD_URL;
            link.download = 'Resume Rafik Paimin.pdf';
            link.target = '_blank';
            document.body.appendChild(link);
            link.click();
            link.remove();
        });
    } else {
        // Standard File Explorer Layout
        windowEl.innerHTML = `
            <div class="window-header">
                <div class="window-title">
                    <span class="window-icon">${iconSvg}</span>
                    <span class="window-title-text">${content.title}</span>
                </div>
                <div class="window-controls">
                    <button class="win-btn minimize">─</button>
                    <button class="win-btn maximize">□</button>
                    <button class="win-btn close">✕</button>
                </div>
            </div>
            <div class="window-body">
                <div class="window-sidebar">
                    <div class="sidebar-group">
                        <div class="sidebar-item active">
                            <span class="sidebar-icon">📁</span> Files
                        </div>
                        <div class="sidebar-item">
                            <span class="sidebar-icon">🕒</span> Recent
                        </div>
                        <div class="sidebar-item">
                            <span class="sidebar-icon">⭐</span> Starred
                        </div>
                    </div>
                    <div class="sidebar-divider"></div>
                    <div class="sidebar-group">
                        <div class="sidebar-title">Locations</div>
                        <div class="sidebar-item">
                            <span class="sidebar-icon">🏠</span> Home
                        </div>
                        <div class="sidebar-item">
                            <span class="sidebar-icon">☁️</span> Drive
                        </div>
                        <div class="sidebar-item">
                            <span class="sidebar-icon">🗑️</span> Trash
                        </div>
                    </div>
                </div>
                <div class="window-content">
                    <div class="content-header">
                        <div class="breadcrumb">
                            <span class="crumb-item no-hover">Rafik Paimin</span>
                            <span class="crumb-separator">›</span>
                            <span class="crumb-item crumb-current">${content.title}</span>
                        </div>
                        <div class="search-bar">
                            <span class="search-icon">🔍</span>
                            <input type="text" placeholder="Search...">
                        </div>
                    </div>
                    <div class="content-grid"></div>
                </div>
            </div>
        `;
        
        document.body.appendChild(windowEl); // Add to DOM

        // Populate Grid (Only for standard windows)
        const grid = windowEl.querySelector('.content-grid');
        const dataset = id === 'icon-games' ? window.gamesData : id === 'icon-web' ? window.webData : null;
        if (grid && Array.isArray(dataset)) {
            setupGamesBrowser(windowEl, grid, dataset);
        } else if (grid) {
            content.items.forEach(item => {
                const div = document.createElement('div');
                div.className = 'grid-item';
                div.innerHTML = `
                    <div class="grid-icon">${item.icon}</div>
                    <div class="grid-label">${item.label}</div>
                    <div class="grid-sub">${item.sub}</div>
                `;
                grid.appendChild(div);
            });
        }
    }

    // Attach Event Listeners
    setupWindowEvents(windowEl);

    // Force layout to commit now (width: min(900px, 94vw) etc.) before the transform-based
    // centering below is applied - otherwise the translate(-50%, -50%) offset can be computed
    // against a stale pre-layout size, leaving the window mis-fitted until something (like a
    // drag) forces a reflow.
    void windowEl.offsetWidth;

    // Animation Logic
    const icon = document.getElementById(id);
    if (icon) {
        const rect = icon.getBoundingClientRect();
        const startX = rect.left + rect.width / 2;
        const startY = rect.top + rect.height / 2;
        
        // Use fixed centering for position, but animate from icon
        windowEl.style.left = '50%';
        windowEl.style.top = '50%';
        windowEl.style.transformOrigin = `calc(${startX}px - 50vw + 50%) calc(${startY}px - 50vh + 50%)`;
        
        // Trigger Animation
        requestAnimationFrame(() => {
            windowEl.style.opacity = '1';
            windowEl.style.transform = 'translate(-50%, -50%) scale(1)';

            setTimeout(() => {
                windowEl.style.transformOrigin = 'center';
                anchorToFixedPosition(windowEl);
            }, 300);
        });
    } else {
        windowEl.style.left = '50%';
        windowEl.style.top = '50%';
        windowEl.style.transform = 'translate(-50%, -50%) scale(1)';
        anchorToFixedPosition(windowEl);
        windowEl.style.opacity = '1';
    }
}

// Swap the "left:50% + translate(-50%,-50%)" centering trick for a plain fixed pixel
// left/top once the window has settled into place (no more visual movement, same spot).
// Without this, resizing via the native corner handle would recompute the translate
// offset against the new size and make the window appear to grow/shrink from its center
// instead of anchoring at the corner being dragged - like a real OS window would.
function anchorToFixedPosition(windowEl) {
    const rect = windowEl.getBoundingClientRect();

    // .window-container transitions `transform`, so swapping it straight to 'none' would
    // animate (a visible jump/flicker) even though the box ends up in the exact same spot.
    // Suspend the transition for this one instant swap, then restore it.
    const prevTransition = windowEl.style.transition;
    windowEl.style.transition = 'none';
    windowEl.style.left = `${rect.left}px`;
    windowEl.style.top = `${rect.top}px`;
    windowEl.style.transform = 'none';
    void windowEl.offsetWidth; // force the instant swap to commit before re-enabling transitions
    windowEl.style.transition = prevTransition;
}

// Minimize Logic
function minimizeWindow(win, taskbarBtn) {
    if (!win || !taskbarBtn) return;
    
    // Get Taskbar Button Position
    const btnRect = taskbarBtn.getBoundingClientRect();
    const targetX = btnRect.left + btnRect.width / 2;
    const targetY = btnRect.top + btnRect.height / 2;
    
    // Save current transform state (if maximized or normal)
    win.dataset.lastTransform = win.style.transform;

    // To ensure accurate animation, we freeze the window at its current visual position in pixels
    // This removes any percentages or transforms that might mess up the calculation
    const winRect = win.getBoundingClientRect();
    
    // Disable transition temporarily to freeze position
    win.style.transition = 'none';
    
    // Set to fixed pixel position
    win.style.left = winRect.left + 'px';
    win.style.top = winRect.top + 'px';
    win.style.transform = 'none';
    win.style.margin = '0'; // Clear any potential margins
    
    // Force Reflow
    void win.offsetWidth;
    
    // Now calculate delta from this fixed position to the target
    const currentCenterX = winRect.left + winRect.width / 2;
    const currentCenterY = winRect.top + winRect.height / 2;
    
    const deltaX = targetX - currentCenterX;
    const deltaY = targetY - currentCenterY;
    
    // Re-enable transition for the animation
    win.style.transition = 'all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)';
    
    // Apply transform to move to button and scale down
    win.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(0.1)`;
    win.style.opacity = '0';
    win.style.pointerEvents = 'none';
    
    win.classList.add('minimized');
    taskbarBtn.classList.remove('active');
}

// Restore Logic
function restoreWindow(win, taskbarBtn) {
    if (!win) return;
    
    highestWindowZIndex++;
    win.style.zIndex = highestWindowZIndex;
    
    // Restore styling
    win.style.display = 'flex';
    win.style.pointerEvents = 'auto';
    
    // Force Reflow
    void win.offsetWidth;
    
    // Restore Logic:
    // Since we froze the position to pixels in minimizeWindow, 
    // simply removing the transform will bring it back to that position.
    // Unless it was maximized, then we need to ensure it fills screen.
    
    if (win.classList.contains('maximized')) {
        // If it was maximized, we want it to go back to 0,0 full width
        // But in minimize we set it to pixel values of the maximized rect (which is 0,0, W, H)
        // So just removing transform works, but let's be explicit to match maximize logic
        const isTaskbarBottom = document.body.classList.contains('taskbar-bottom');
        const taskbarHeight = 40;
        const gap = 1;

        win.style.left = '0';
        win.style.top = isTaskbarBottom ? '0' : `${taskbarHeight + gap}px`;
        win.style.width = '100%';
        // Height calculation is handled by CSS or maximize function, but here we trust the minimize freeze?
        // Actually, minimize froze the rect. If resizing happened while minimized (unlikely), it might be off.
        // Safer to reset to maximizing rules if maximized.
        win.style.height = `calc(100vh - ${taskbarHeight + gap}px)`;
        win.style.transform = 'none';
    } else {
        // Normal window (centered or dragged)
        // It returns to the pixel position we froze it at.
        win.style.transform = 'none';
        
        // Note: If we want it to go back to "centered" (50%/50%) specifically,
        // we would need to check if dataset.lastTransform had the translate(-50%, -50%).
        // But staying at the pixel equivalent is visually identical and stable.
    }

    win.style.opacity = '1';
    win.classList.remove('minimized');
    
    if (taskbarBtn) {
        document.querySelectorAll('.taskbar-app').forEach(btn => btn.classList.remove('active'));
        taskbarBtn.classList.add('active');
    }
}

// Shared Snap-to-Maximize Overlay (Aero Snap style preview shown while dragging toward the taskbar edge)
let snapOverlayEl = null;
function getSnapOverlay() {
    if (!snapOverlayEl) {
        snapOverlayEl = document.createElement('div');
        snapOverlayEl.className = 'snap-overlay';
        document.body.appendChild(snapOverlayEl);
    }
    return snapOverlayEl;
}

function setupWindowEvents(win) {
    const header = win.querySelector('.window-header');
    const closeBtn = win.querySelector('.win-btn.close');
    const maximizeBtn = win.querySelector('.win-btn.maximize');
    const minimizeBtn = win.querySelector('.win-btn.minimize');
    
    // Focus Window on Click
    win.addEventListener('mousedown', () => {
        highestWindowZIndex++;
        win.style.zIndex = highestWindowZIndex;
        
        // Update Taskbar Buttons
        document.querySelectorAll('.taskbar-app').forEach(btn => btn.classList.remove('active'));
        if (win.taskbarBtn) win.taskbarBtn.classList.add('active');
    });

    // Minimize
    if (minimizeBtn) {
        minimizeBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent focusing
            minimizeWindow(win, win.taskbarBtn);
        });
    }

    // Close
    closeBtn.addEventListener('click', () => {
        // Remove Taskbar Button
        if (win.taskbarBtn) win.taskbarBtn.remove();

        win.style.opacity = '0';
        if (win.style.transform === 'none') {
            win.style.transform = 'scale(0.9)'; 
        } else {
            win.style.transform = 'translate(-50%, -50%) scale(0.9)';
        }
        setTimeout(() => win.remove(), 300);
    });

    // Maximize logic
    let isMaximized = false;
    let preState = {};

    maximizeBtn.addEventListener('click', () => {
        if (!isMaximized) {
            preState = {
                width: win.style.width,
                height: win.style.height,
                top: win.style.top,
                left: win.style.left,
                transform: win.style.transform
            };
            
            const isTaskbarBottom = document.body.classList.contains('taskbar-bottom');
            const taskbarHeight = 40;
            const gap = 1; // Padding between taskbar and popup
            
            win.style.transition = 'all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)';
            win.style.width = '100%';
            win.style.height = `calc(100vh - ${taskbarHeight + gap}px)`;
            
            if (isTaskbarBottom) {
                win.style.top = '0';
            } else {
                win.style.top = `${taskbarHeight + gap}px`;
            }
            
            win.style.left = '0';
            win.style.transform = 'none';
            win.style.borderRadius = '0';
            maximizeBtn.textContent = '❐';
            isMaximized = true;
            win.classList.add('maximized');
        } else {
            win.style.width = preState.width || '';
            win.style.height = preState.height || '';
            win.style.top = preState.top;
            win.style.left = preState.left;
            win.style.transform = preState.transform;
            win.style.borderRadius = '';
            maximizeBtn.textContent = '□';
            isMaximized = false;
            win.classList.remove('maximized');
        }
    });

    // Drag Logic
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;
    const taskbarHeight = 40;
    const taskbarGap = 1;
    const snapZone = 15; // px beyond the taskbar edge that arms the snap preview

    header.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return; // Only the left button starts a drag
        if (e.target.closest('.win-btn')) return;

        if (isMaximized) {
            // Standard OS behavior: dragging the title bar of a maximized window restores it
            // to its previous size and lets it follow the cursor, like picking the window up.
            const fullRect = win.getBoundingClientRect();
            const cursorRatioX = fullRect.width > 0 ? (e.clientX - fullRect.left) / fullRect.width : 0.5;

            win.style.transition = 'none';
            win.style.width = preState.width || '';
            win.style.height = preState.height || '';
            win.style.borderRadius = '';
            maximizeBtn.textContent = '□';
            isMaximized = false;
            win.classList.remove('maximized');

            void win.offsetWidth; // commit the restored size before measuring it below
            const restoredWidth = win.offsetWidth;

            win.style.transform = 'none';
            win.style.left = `${e.clientX - restoredWidth * cursorRatioX}px`;
            win.style.top = `${e.clientY - 15}px`; // keep the title bar roughly under the cursor
        }

        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        win.style.transition = 'none';

        const rect = win.getBoundingClientRect();
        if (win.style.transform !== 'none') {
            win.style.left = rect.left + 'px';
            win.style.top = rect.top + 'px';
            win.style.transform = 'none';
        }

        initialLeft = parseFloat(win.style.left);
        initialTop = parseFloat(win.style.top);
        header.style.cursor = 'grabbing';

        let snapArmed = false;
        const snapOverlay = getSnapOverlay();

        // Global move/up listeners for this drag session
        function onMove(ev) {
            if (!isDragging) return;
            ev.preventDefault();
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;

            let newLeft = initialLeft + dx;
            let newTop = initialTop + dy;

            // Constraints
            const winWidth = window.innerWidth;
            const winHeight = window.innerHeight;
            const popupWidth = win.offsetWidth;
            const popupHeight = win.offsetHeight;
            const isTaskbarBottom = document.body.classList.contains('taskbar-bottom');

            if (isTaskbarBottom) {
                // Taskbar at bottom: Top limit is 0, Bottom limit is window height - taskbar - popup height
                if (newTop < 0) newTop = 0;
                if (newTop + popupHeight > winHeight - 40) newTop = winHeight - 40 - popupHeight;
            } else {
                // Taskbar at top: Top limit is 40, Bottom limit is window height - popup height
                if (newTop < 40) newTop = 40;
                if (newTop + popupHeight > winHeight) newTop = winHeight - popupHeight;
            }

            if (newLeft < 0) newLeft = 0;
            if (newLeft + popupWidth > winWidth) newLeft = winWidth - popupWidth;

            win.style.left = `${newLeft}px`;
            win.style.top = `${newTop}px`;

            // Snap-to-Maximize Preview: arm when dragging the titlebar toward the taskbar edge,
            // OR to the very top of the screen (standard OS convention - top edge always
            // maximizes, even when the taskbar itself lives at the bottom).
            const nearScreenTop = ev.clientY <= snapZone;
            const nearTaskbarBand = isTaskbarBottom
                ? ev.clientY >= winHeight - taskbarHeight - snapZone
                : ev.clientY <= taskbarHeight + snapZone;
            const nearTaskbar = nearScreenTop || nearTaskbarBand;

            if (nearTaskbar && !snapArmed) {
                snapArmed = true;
                const overlayTop = isTaskbarBottom ? 0 : taskbarHeight + taskbarGap;
                snapOverlay.style.left = '0px';
                snapOverlay.style.top = `${overlayTop}px`;
                snapOverlay.style.width = `${winWidth}px`;
                snapOverlay.style.height = `${winHeight - taskbarHeight - taskbarGap}px`;
                snapOverlay.classList.add('active');
            } else if (!nearTaskbar && snapArmed) {
                snapArmed = false;
                snapOverlay.classList.remove('active');
            }
        }

        function onUp() {
            isDragging = false;
            header.style.cursor = 'grab';
            win.style.transition = '';
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);

            snapOverlay.classList.remove('active');
            if (snapArmed) {
                snapArmed = false;
                maximizeBtn.click();
            }
        }

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });
}

// Toggle Window Function (Updated to create new windows)
function openWindow(id) {
    createWindow(id);
}

function closeWindow() {
    // "Close All" feature with smooth animation
    
    // 1. Close Windows
    document.querySelectorAll('.window-container').forEach(win => {
        // Remove Taskbar Button
        if (win.taskbarBtn) win.taskbarBtn.remove();
        
        // Add fading out animation
        win.style.opacity = '0';
        
        // Check if dragging (transform is none) or centered (transform has translate)
        if (win.style.transform === 'none') {
            win.style.transform = 'scale(0.9)'; 
        } else {
            win.style.transform = 'translate(-50%, -50%) scale(0.9)';
        }
        
        // Wait for animation to finish before removing
        setTimeout(() => {
            win.remove();
        }, 300);
    });

    // 2. Close Popups
    if (updatesPopup) updatesPopup.style.display = 'none';
    if (settingsPopup) settingsPopup.style.display = 'none';
}

// Phone layout (css/mobile.css): icons sit in a dock and open with a single tap, like apps
const mobileLayoutQuery = window.matchMedia('(max-width: 767px)');

// Event Listeners for Desktop Icons (Double Click)
desktopIcons.forEach(icon => {
    // Standard Double Click
    icon.addEventListener('dblclick', () => {
        if (!isSingleClickOpen && !mobileLayoutQuery.matches) {
            openWindow(icon.id);
        }
    });

    // Single Click (if enabled, or always on the phone layout)
    icon.addEventListener('click', (e) => {
        if (isSingleClickOpen || mobileLayoutQuery.matches) {
            // Check if it was a drag, not a click
            // (Using simple logic: if mouseup happened quickly after mousedown at same spot - handled by browser click)
            // But we have drag logic that might interfere. 
            // The drag logic stops propagation on mousemove, so a click event implies no significant drag.
            openWindow(icon.id);
        }
    });
    
    // Touch support for mobile (Tap to select, double tap to open simulation)
    let lastTap = 0;
    icon.addEventListener('touchend', (e) => {
        if (mobileLayoutQuery.matches) return; // Single tap already opens via 'click' on the phone layout
        const currentTime = new Date().getTime();
        const tapLength = currentTime - lastTap;
        if (tapLength < 500 && tapLength > 0) {
            openWindow(icon.id);
            e.preventDefault();
        }
        lastTap = currentTime;
    });
});

// Close Button
// if (winCloseBtn) {
//     winCloseBtn.addEventListener('click', closeWindow);
// }

// 1. Show Menu on Right Click
document.addEventListener('contextmenu', (e) => {
    // Always use our own menus - never the browser's native right-click menu, anywhere on the page.
    e.preventDefault();

    // Desktop icons have their own context menu (icon.addEventListener('contextmenu', ...)
    // above), which normally stops this from running at all. Guard here too, geometrically -
    // by cursor position against each icon's actual rectangle, rather than by DOM target -
    // so overlap/stacking quirks (something else being the hit-test target right over an
    // icon) can't let the generic desktop menu (Refresh/Close All) slip through anyway.
    const overIcon = [...document.querySelectorAll('.desktop-icon')].some(icon => {
        const r = icon.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (overIcon) return;

    // No custom menu defined for window content yet - just suppress the native one above,
    // don't show the desktop menu (Refresh/Close All) over it either.
    if (e.target.closest('.window-container')) return;

    // Check if any windows or popups are open
    const openWindows = document.querySelectorAll('.window-container');
    const isUpdatesOpen = updatesPopup && updatesPopup.style.display === 'block';
    const isSettingsOpen = settingsPopup && settingsPopup.style.display === 'block';
    
    const isAnyOpen = openWindows.length > 0 || isUpdatesOpen || isSettingsOpen;
    
    // Enable/Disable Close All Option
    if (menuCloseAll) {
        if (isAnyOpen) {
            menuCloseAll.style.opacity = '1';
            menuCloseAll.style.pointerEvents = 'auto';
            menuCloseAll.classList.remove('disabled');
        } else {
            menuCloseAll.style.opacity = '0.5';
            menuCloseAll.style.pointerEvents = 'none';
            menuCloseAll.classList.add('disabled');
        }
    }
    
    // Position the menu
    let x = e.clientX;
    let y = e.clientY;
    
    // Adjust if menu goes off screen (basic logic)
    const winWidth = window.innerWidth;
    const winHeight = window.innerHeight;
    const menuWidth = 200;
    const menuHeight = 150; // Approx height
    
    if (x + menuWidth > winWidth) x -= menuWidth;
    if (y + menuHeight > winHeight) y -= menuHeight;
    
    closeAllContextMenus();
    contextMenu.style.left = `${x}px`;
    contextMenu.style.top = `${y}px`;
    contextMenu.style.display = 'block';
});

// 2. Hide Menu on Left Click (and Settings/Updates Popup)
document.addEventListener('click', (e) => {
    // Hide context menu
    if (contextMenu) contextMenu.style.display = 'none';
    // Hide taskbar context menu
    if (taskbarContextMenu) taskbarContextMenu.style.display = 'none';
    // Hide icon context menu
    if (iconContextMenu) iconContextMenu.style.display = 'none';
    
    // Hide Settings Popup if clicked outside
    if (settingsPopup && 
        !settingsPopup.contains(e.target) && 
        !settingsBtn.contains(e.target)) {
        settingsPopup.style.display = 'none';
    }

    // Hide Updates Popup if clicked outside
    if (updatesPopup && 
        !updatesPopup.contains(e.target) && 
        !latestBtn.contains(e.target)) {
        updatesPopup.style.display = 'none';
    }
});

// Settings Popup Logic
const settingsPopup = document.getElementById('settings-popup');
const toggleDark = document.getElementById('dark-mode-toggle');
const toggleDrag = document.getElementById('drag-icon-toggle');
const toggleSingleClick = document.getElementById('single-click-toggle'); // New Toggle
const btnTop = document.getElementById('pos-top');
const btnBottom = document.getElementById('pos-bottom');
const settingsBtn = document.querySelector('.settings-btn');

if (settingsBtn && settingsPopup) {
    settingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = settingsPopup.style.display === 'block';
        settingsPopup.style.display = isVisible ? 'none' : 'block';
    });
}

// Dark Mode Toggle
if (toggleDark) {
    toggleDark.addEventListener('change', (e) => {
        if (e.target.checked) {
            document.body.classList.add('dark-mode');
            isDarkMode = true;
            localStorage.setItem('darkMode', 'true');
        } else {
            document.body.classList.remove('dark-mode');
            isDarkMode = false;
            localStorage.setItem('darkMode', 'false');
        }
    });
}

// Drag Icon Toggle
if (toggleDrag) {
    // Initialize state
    // toggleDrag.checked = isDragEnabled; // Removed to avoid overwriting localStorage load
    updateIconCursors();

    toggleDrag.addEventListener('change', (e) => {
        isDragEnabled = e.target.checked;
        updateIconCursors();
        localStorage.setItem('dragIcons', isDragEnabled);
    });
}

// Single Click Toggle
if (toggleSingleClick) {
    // Initialize state
    // toggleSingleClick.checked = isSingleClickOpen; // Removed to avoid overwriting localStorage load

    toggleSingleClick.addEventListener('change', (e) => {
        isSingleClickOpen = e.target.checked;
        localStorage.setItem('singleClick', isSingleClickOpen);
    });
}

function updateIconCursors() {
    desktopIcons.forEach(icon => {
        if (isDragEnabled) {
            icon.style.cursor = 'grab';
            icon.setAttribute('draggable', 'true'); // Hint to browser/user
        } else {
            icon.style.cursor = 'default';
            icon.setAttribute('draggable', 'false'); // Disable native ghost preview
        }
    });
}

// Helper to update maximized windows
function updateMaximizedWindows(isBottom) {
    const taskbarHeight = 40;
    const gap = 1;
    document.querySelectorAll('.window-container.maximized').forEach(win => {
        if (isBottom) {
            win.style.top = '0';
        } else {
            win.style.top = `${taskbarHeight + gap}px`;
        }
    });
}

// Taskbar Position Toggle
if (btnTop && btnBottom) {
    btnTop.addEventListener('click', () => {
        document.body.classList.remove('taskbar-bottom');
        btnTop.classList.add('active');
        btnBottom.classList.remove('active');
        updateMaximizedWindows(false);
        localStorage.setItem('taskbarBottom', 'false');
    });

    btnBottom.addEventListener('click', () => {
        document.body.classList.add('taskbar-bottom');
        btnBottom.classList.add('active');
        btnTop.classList.remove('active');
        updateMaximizedWindows(true);
        localStorage.setItem('taskbarBottom', 'true');
    });
}

// Action: Refresh Icons (Reload Page)
if (menuRefresh) {
    menuRefresh.addEventListener('click', () => {
        location.reload();
    });
}

// Action: Close All Apps
if (menuCloseAll) {
    menuCloseAll.addEventListener('click', () => {
        closeWindow();
    });
}

// Action: Reload Website - Removed as functionality moved to Refresh
/* if (menuReload) {
    menuReload.addEventListener('click', () => {
        location.reload();
    });
} */

// Action: Close Single App from Taskbar Menu
if (menuCloseApp) {
    menuCloseApp.addEventListener('click', () => {
        if (currentTaskbarApp && currentTaskbarApp.windowEl) {
            const win = currentTaskbarApp.windowEl;
            
            // Remove Taskbar Button
            currentTaskbarApp.remove();

            // Animate Window Closing
            win.style.opacity = '0';
            if (win.style.transform === 'none') {
                win.style.transform = 'scale(0.9)'; 
            } else {
                win.style.transform = 'translate(-50%, -50%) scale(0.9)';
            }
            setTimeout(() => win.remove(), 300);
        }
        if (taskbarContextMenu) taskbarContextMenu.style.display = 'none';
    });
}

// Action: Desktop Icon Context Menu
if (menuIconOpen) {
    menuIconOpen.addEventListener('click', () => {
        if (currentClickedIcon) {
            openWindow(currentClickedIcon.id);
        }
        if (iconContextMenu) iconContextMenu.style.display = 'none';
    });
}

if (menuIconDownload) {
    menuIconDownload.addEventListener('click', () => {
        // Logic for download - For now, we simulate or link to dummy file
        if (currentClickedIcon && currentClickedIcon.id === 'icon-about') {
            // Create a dummy link to download (or just open PDF in new tab if available)
            // Since we don't have a backend or real file, we'll alert for now or try to download a placeholder
            // Note: The user prompt asked to add the menu, functionality implies downloading 'Resume.pdf'
            
            // Creating a dummy anchor to trigger download
            const link = document.createElement('a');
            link.href = RESUME_DOWNLOAD_URL;
            link.download = 'My Resume.pdf';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            // Fallback user feedback since file likely doesn't exist in this environment
            console.log('Download triggered for Resume.pdf');
        }
        if (iconContextMenu) iconContextMenu.style.display = 'none';
    });
}

// Theme Toggle Logic (via Settings Button)
// Removed old direct toggle logic in favor of popup
// const settingsBtn = document.querySelector('.settings-btn');
// let isDarkMode = false;
// 
// if (settingsBtn) {
//     settingsBtn.addEventListener('click', () => {
//         // Now handled by popup
//     });
// }

// Window Controls Logic
// let isMaximized = false;
// let preMaximizeState = { width: '', height: '', top: '', left: '', transform: '' };

// const maximizeBtn = document.querySelector('.win-btn.maximize');

// if (maximizeBtn) {
//     maximizeBtn.addEventListener('click', toggleMaximize);
// }

// function toggleMaximize() {
//     // (Logic moved to setupWindowEvents)
// }

// Window Drag Logic
// const winHeader = document.querySelector('.window-header');
// (Logic moved to setupWindowEvents)

// Image loading placeholders: any <img> still loading gets a shimmer (class img-loading), fades in when ready.
function watchImg(img) {
    if (img.complete && img.naturalWidth) { img.classList.remove('img-loading'); return; }
    if (img.complete) return; // already failed, leave as is
    img.classList.add('img-loading');
    const done = ok => {
        img.classList.remove('img-loading');
        if (ok) { img.classList.add('img-loaded'); setTimeout(() => img.classList.remove('img-loaded'), 400); }
    };
    img.addEventListener('load', () => done(true), { once: true });
    img.addEventListener('error', () => done(false), { once: true });
}
document.querySelectorAll('img').forEach(watchImg);
new MutationObserver(muts => muts.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType !== 1) return;
    if (n.tagName === 'IMG') watchImg(n);
    else n.querySelectorAll && n.querySelectorAll('img').forEach(watchImg);
}))).observe(document.documentElement, { childList: true, subtree: true });
