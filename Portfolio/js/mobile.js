/* ============================================================
   Mobile interaction layer (< 768px) - loaded on every viewport,
   inert above 768px. Layers on top of main.js without editing it.

   Model
   - Springs, not tweens: every moving value is a spring that starts from its
     live on-screen value and inherits finger velocity. Nothing is locked
     during a transition; grab a sheet mid-flight and it is yours.
   - Sheets (app windows + settings/updates popups) are dragged 1:1 with the
     finger, rubber-band past the open edge, and on release the resting
     position is PROJECTED from velocity (exponential decay) then snapped.
   - Only `translate`, `scale`, `opacity` are animated (compositor-only).
     `translate`/`scale` are the individual CSS properties so they never
     collide with the inline `transform` main.js writes on windows.
   - Reduced motion: springs resolve instantly; CSS adds a 150ms crossfade.
   ============================================================ */
(() => {
    'use strict';

    const mqMobile = window.matchMedia('(max-width: 767px)');
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isMobile = () => mqMobile.matches;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    /* ---------- Tunables ---------- */
    const HYSTERESIS = 10;          // px of travel before a drag is claimed
    const RUBBER_DIM = 200;         // px the sheet can stretch past open, asymptotically
    const DECEL = 0.998;            // UIScrollView "normal" deceleration, per ms
    const DEPTH = 0.06;             // how far the home screen recedes behind a sheet
    const SCRIM_MAX = 0.5;
    const SPRING = {
        present: { response: 0.4,  damping: 1 },    // enter: no bounce, nothing carried momentum
        dismiss: { response: 0.34, damping: 1 },    // exit: critically damped (off-screen anyway)
        snapBack: { response: 0.3, damping: 1 },    // released with no momentum
        snapBackFling: { response: 0.3, damping: 0.8 }, // Apple drawer: bounce only when momentum was carried
        rubber: { response: 0.35, damping: 1 },
        pressDown: { response: 0.22, damping: 1 },
        pressUp: { response: 0.32, damping: 1 }
    };

    /* ============================================================
       Spring engine (single rAF loop, fixed 240Hz sub-stepping)
       k = (2π/response)², c = 2·ζ·(2π/response), unit mass
       ============================================================ */
    const live = new Set();
    let rafId = 0;
    let lastT = 0;
    const STEP = 1 / 240;

    class Spring {
        constructor(x, onUpdate, eps = 0.3) {
            this.x = x;
            this.v = 0;
            this.to = x;
            this.k = 0;
            this.c = 0;
            this.eps = eps;
            this.onUpdate = onUpdate;
            this.onRest = null;
        }

        go(to, { response = 0.4, damping = 1, velocity = this.v, onRest = null } = {}) {
            this.to = to;
            this.onRest = onRest;
            if (mqReduce.matches) {
                this.stop();
                this.x = to;
                this.v = 0;
                this.onUpdate(to);
                this.finish();
                return;
            }
            this.v = velocity;
            const w = (2 * Math.PI) / response;
            this.k = w * w;
            this.c = 2 * damping * w;
            live.add(this);
            if (!rafId) {
                lastT = performance.now();
                rafId = requestAnimationFrame(tick);
            }
        }

        hold(x) {            // direct manipulation: follow the finger exactly
            this.stop();
            this.x = x;
            this.v = 0;
            this.onRest = null;
        }

        stop() { live.delete(this); }

        finish() {
            const cb = this.onRest;
            this.onRest = null;
            if (cb) cb();
        }
    }

    function tick(now) {
        const dt = Math.min((now - lastT) / 1000, 1 / 20);   // tab-switch / hitch guard
        lastT = now;
        const steps = Math.max(1, Math.ceil(dt / STEP));
        const h = dt / steps;
        for (const s of [...live]) {
            for (let i = 0; i < steps; i++) {
                s.v += (-s.k * (s.x - s.to) - s.c * s.v) * h;
                s.x += s.v * h;
            }
            if (Math.abs(s.x - s.to) < s.eps && Math.abs(s.v) < s.eps * 20) {
                s.x = s.to;
                s.v = 0;
                s.stop();
                s.onUpdate(s.x);
                s.finish();
            } else {
                s.onUpdate(s.x);
            }
        }
        rafId = live.size ? requestAnimationFrame(tick) : 0;
    }

    /* ---------- Physics helpers ---------- */
    // iOS-style rubber band: resistance grows with distance, never a hard stop
    const rubber = (d, dim) => (1 - 1 / ((d * 0.55) / dim + 1)) * dim;
    // Where a fling with velocity v (px/s) would come to rest under exponential decay
    const project = v => (v / 1000) * (DECEL / (1 - DECEL));

    function velocityOf(samples) {                 // px/s over the last 100ms
        const last = samples[samples.length - 1];
        let first = last;
        for (const s of samples) {
            if (last[0] - s[0] <= 100) { first = s; break; }
        }
        const dt = (last[0] - first[0]) / 1000;
        return dt > 0 ? (last[1] - first[1]) / dt : 0;
    }

    /* ============================================================
       Scrim + depth (hint toward the outcome in mid-flight frames)
       ============================================================ */
    const content = document.querySelector('.content');
    const dock = document.querySelector('.desktop-icons-container');
    const scrim = document.createElement('div');
    scrim.id = 'm-scrim';
    document.body.appendChild(scrim);

    const surfaces = new Set();   // sheets currently on screen
    const sheets = new WeakMap(); // element -> Sheet
    const progress = s => clamp(1 - s.y / (s.H || 1), 0, 1);

    function chrome() {
        let top = null;
        let depth = 0;
        for (const s of surfaces) {
            if (!top || s.z > top.z) top = s;
            if (s.kind === 'window') depth = Math.max(depth, progress(s));
        }
        scrim.style.opacity = top ? (progress(top) * SCRIM_MAX).toFixed(3) : '0';
        scrim.style.zIndex = top ? String(top.z - 1) : '0';
        scrim.style.pointerEvents = top ? 'auto' : 'none';
        const sc = depth > 0 ? (1 - DEPTH * depth).toFixed(4) : '';
        if (content) content.style.scale = sc;
        if (dock) dock.style.scale = sc;
    }

    // Tapping the dimmed area dismisses the top sheet with the same spring as a swipe
    scrim.addEventListener('click', e => {
        e.stopPropagation();   // main.js outside-click would hide popups instantly, skipping the spring
        let top = null;
        for (const s of surfaces) if (!top || s.z > top.z) top = s;
        if (top) top.dismiss(0);
    });

    /* ============================================================
       Sheet
       ============================================================ */
    class Sheet {
        constructor(el, kind) {
            this.el = el;
            this.kind = kind;   // 'window' | 'popup'
            this.H = 0;
            this.y = 0;
            this.z = 0;
            this.g = null;      // active gesture
            this.sp = new Spring(0, y => this.render(y));
        }

        measure() { this.H = this.el.offsetHeight + 40; }   // +40: clear the shadow

        render(y) {
            this.y = y;
            this.el.style.translate = `0 ${y.toFixed(2)}px`;
            chrome();
        }

        present() {
            this.measure();
            this.z = parseInt(this.el.style.zIndex, 10) || parseInt(getComputedStyle(this.el).zIndex, 10) || 0;
            surfaces.add(this);
            this.sp.hold(this.H);
            this.render(this.H);
            this.sp.go(0, SPRING.present);
        }

        dismiss(velocity) {
            this.measure();
            this.sp.go(this.H, { ...SPRING.dismiss, velocity, onRest: () => this.finishClose() });
        }

        finishClose() {
            surfaces.delete(this);
            if (this.kind === 'window') {
                // Hand off to main.js's own close handler (removes taskbar button + element)
                const btn = this.el.querySelector('.win-btn.close');
                if (btn) { btn.dataset.mDone = '1'; btn.click(); }
            } else {
                this.el.style.display = 'none';
            }
            chrome();
        }

        drop() {   // hidden/removed by someone else: no animation
            this.sp.stop();
            surfaces.delete(this);
            chrome();
        }
    }

    /* ============================================================
       Gestures
       - Pointer Events on drag zones (header / handle / settings sheet)
       - Touch Events (non-passive) for pulling down from scrollable
         content at scrollTop 0, because touch-action: pan-y hands the
         pan to the browser before Pointer Events could claim it.
       ============================================================ */
    const SCROLLER = '.content-grid, .pdf-content, .updates-list';

    function attach(sheet) {
        const el = sheet.el;
        const isSettings = el.id === 'settings-popup';

        const inPointerZone = t => {
            if (isSettings) return true;
            if (sheet.kind === 'window') return !!t.closest('.window-header');
            return !!t.closest('.popup-arrow, .updates-header');
        };

        function begin(kind, id, x, y, anyDir, scroller) {
            sheet.measure();
            // Interruptible: freeze at the live presented value instead of waiting for rest
            const prev = live.has(sheet.sp)
                ? { to: sheet.sp.to, v: sheet.sp.v, onRest: sheet.sp.onRest }
                : null;
            if (prev) sheet.sp.stop();
            sheet.g = {
                kind, id, x0: x, y0: y, anyDir, scroller, prev,
                engaged: false, base: 0, from: sheet.sp.x,
                samples: [[performance.now(), y]]
            };
        }

        function cancel() {
            const g = sheet.g;
            sheet.g = null;
            if (g && g.prev) sheet.sp.go(g.prev.to, { ...SPRING.snapBack, velocity: g.prev.v, onRest: g.prev.onRest });
        }

        function move(x, y, ev, isTouch) {
            const g = sheet.g;
            if (!g) return;
            if (!g.engaged) {
                const dx = x - g.x0;
                const dy = y - g.y0;
                if (Math.hypot(dx, dy) < HYSTERESIS) return;
                // Parallel recognizers: horizontal wins -> not ours; body drags only start downward
                if (Math.abs(dx) > Math.abs(dy)) return cancel();
                if (!g.anyDir && dy < 0) return cancel();
                if (g.scroller && g.scroller.scrollTop > 0) return cancel();
                if (isTouch && !ev.cancelable) return cancel();
                g.engaged = true;
                g.base = y;                 // 1:1 from here, no jump when the drag is claimed
                g.from = sheet.sp.x;        // respect the grab: continue from the live value
                sheet.sp.onRest = null;     // a grabbed closing sheet is no longer closing
                if (g.kind === 'pointer') { try { el.setPointerCapture(g.id); } catch (_) { /* synthetic pointer */ } }
            }
            if (isTouch) ev.preventDefault();
            const raw = g.from + (y - g.base);
            const shown = raw >= 0 ? raw : -rubber(-raw, RUBBER_DIM);   // rubber-band past open
            sheet.sp.hold(shown);
            sheet.render(shown);
            const now = performance.now();
            g.samples.push([now, y]);
            while (g.samples.length > 2 && now - g.samples[0][0] > 200) g.samples.shift();
        }

        function end(y) {
            const g = sheet.g;
            sheet.g = null;
            if (!g) return;
            if (!g.engaged) {   // it was a tap: carry on exactly where it was
                if (g.prev) sheet.sp.go(g.prev.to, { ...SPRING.snapBack, velocity: g.prev.v, onRest: g.prev.onRest });
                return;
            }
            g.samples.push([performance.now(), y]);
            const v = velocityOf(g.samples);
            sheet.measure();
            const projected = sheet.y + project(v);          // where momentum would carry it
            if (projected > sheet.H / 2) {                   // nearer to "closed" than "open"
                sheet.dismiss(v);
            } else if (sheet.y < 0) {
                sheet.sp.go(0, SPRING.rubber);               // released in the rubber band
            } else {
                const fling = Math.abs(v) > 350;
                sheet.sp.go(0, { ...(fling ? SPRING.snapBackFling : SPRING.snapBack), velocity: v });
            }
        }

        /* Pointer path: drag zones, any pointer type */
        el.addEventListener('pointerdown', e => {
            if (!isMobile() || e.button > 0 || !inPointerZone(e.target)) return;
            begin('pointer', e.pointerId, e.clientX, e.clientY, true, null);
        });
        el.addEventListener('pointermove', e => {
            const g = sheet.g;
            if (g && g.kind === 'pointer' && g.id === e.pointerId) move(e.clientX, e.clientY, e, false);
        });
        const pointerEnd = e => {
            const g = sheet.g;
            if (g && g.kind === 'pointer' && g.id === e.pointerId) end(e.clientY);
        };
        el.addEventListener('pointerup', pointerEnd);
        el.addEventListener('pointercancel', pointerEnd);

        /* Touch path: pull down from content that is scrolled to the top */
        if (!isSettings) {
            el.addEventListener('touchstart', e => {
                if (!isMobile() || e.touches.length !== 1 || inPointerZone(e.target)) return;
                const scroller = e.target.closest(SCROLLER);
                if (scroller && scroller.scrollTop > 0) return;
                const t = e.touches[0];
                begin('touch', t.identifier, t.clientX, t.clientY, false, scroller);
            }, { passive: true });
            el.addEventListener('touchmove', e => {
                const g = sheet.g;
                if (!g || g.kind !== 'touch') return;
                const t = [...e.touches].find(x => x.identifier === g.id);
                if (t) move(t.clientX, t.clientY, e, true);
            }, { passive: false });
            const touchEnd = e => {
                const g = sheet.g;
                if (!g || g.kind !== 'touch') return;
                const t = [...e.changedTouches].find(x => x.identifier === g.id);
                if (t) end(t.clientY);
            };
            el.addEventListener('touchend', touchEnd);
            el.addEventListener('touchcancel', touchEnd);
        }
    }

    /* ============================================================
       Wiring: popups (display toggled by main.js) + windows (created by main.js)
       ============================================================ */
    ['settings-popup', 'updates-popup'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const sheet = new Sheet(el, 'popup');
        sheets.set(el, sheet);
        attach(sheet);
        new MutationObserver(() => {
            if (!isMobile()) return;
            const open = el.style.display === 'block';
            if (open && !surfaces.has(sheet)) sheet.present();   // runs before first paint
            else if (!open && surfaces.has(sheet)) sheet.drop();
        }).observe(el, { attributes: true, attributeFilter: ['style'] });
    });

    new MutationObserver(muts => {
        for (const m of muts) {
            m.addedNodes.forEach(n => {
                if (n.nodeType === 1 && n.classList.contains('window-container') && isMobile()) {
                    const sheet = new Sheet(n, 'window');
                    sheets.set(n, sheet);
                    attach(sheet);
                    sheet.present();
                }
            });
            m.removedNodes.forEach(n => {
                const s = sheets.get(n);
                if (s) s.drop();
            });
        }
    }).observe(document.body, { childList: true });

    // Close button: spring the sheet away first, then let main.js's handler finish the job
    document.addEventListener('click', e => {
        if (!isMobile()) return;
        const btn = e.target.closest && e.target.closest('.win-btn.close');
        if (!btn || btn.dataset.mDone) return;
        const sheet = sheets.get(btn.closest('.window-container'));
        if (!sheet) return;
        e.stopPropagation();
        e.preventDefault();
        sheet.dismiss(0);
    }, true);

    // main.js's mouse-based window drag/snap/maximize makes no sense on the phone layout
    document.addEventListener('mousedown', e => {
        if (isMobile() && e.target.closest && e.target.closest('.window-header')) e.stopPropagation();
    }, true);

    /* ============================================================
       Press feedback: acts on pointer-DOWN, springs back on release
       ============================================================ */
    const PRESSABLE = '.desktop-icon, .latest-btn, .settings-btn, .win-btn.close, .grid-item, .update-item, .pdf-save-btn';
    const pressSprings = new WeakMap();

    function pressSpring(el) {
        let p = pressSprings.get(el);
        if (!p) {
            p = new Spring(1, v => { el.style.scale = v.toFixed(4); }, 0.0005);
            pressSprings.set(el, p);
        }
        return p;
    }

    document.addEventListener('pointerdown', e => {
        if (!isMobile() || mqReduce.matches) return;
        const el = e.target.closest && e.target.closest(PRESSABLE);
        if (!el) return;
        const p = pressSpring(el);
        const depth = el.matches('.grid-item, .update-item') ? 0.97 : el.matches('.desktop-icon') ? 0.9 : 0.92;
        p.go(depth, SPRING.pressDown);
        const release = () => {
            document.removeEventListener('pointerup', release, true);
            document.removeEventListener('pointercancel', release, true);
            p.go(1, SPRING.pressUp);   // interruptible: starts from wherever the press spring is now
        };
        document.addEventListener('pointerup', release, true);
        document.addEventListener('pointercancel', release, true);
    }, true);

/* ---------- Greeting tooltip: no hover on touch, so tap toggles it ---------- */
    const greeting = document.querySelector('.greeting[data-tooltip]');
    if (greeting) {
        let tipTimer = 0;
        const hideTip = () => { clearTimeout(tipTimer); greeting.classList.remove('show-tip'); };
        greeting.addEventListener('click', (e) => {
            if (!isMobile()) return;
            e.stopPropagation();
            const on = greeting.classList.toggle('show-tip');
            clearTimeout(tipTimer);
            if (on) tipTimer = setTimeout(hideTip, 3000);
        });
        document.addEventListener('click', (e) => { if (!greeting.contains(e.target)) hideTip(); });
    }

    /* ---------- Leaving the phone breakpoint: undo every inline style we own ---------- */
    mqMobile.addEventListener('change', () => {
        if (isMobile()) return;
        surfaces.forEach(s => { s.sp.stop(); s.el.style.translate = ''; });
        surfaces.clear();
        scrim.style.opacity = '0';
        scrim.style.pointerEvents = 'none';
        if (content) content.style.scale = '';
        if (dock) dock.style.scale = '';
    });
})();
