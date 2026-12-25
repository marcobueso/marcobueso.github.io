// Ink made of text characters. No libraries: the fluid is simulated here and drawn as text.
(() => {
    const cv = document.getElementById('ink'), g = cv.getContext('2d');
    let CW = 8, CH = 13, LINES;                  // size of one character, in pixels
    const RAMP = ' .:-~=+*o%#@';                 // light to dark
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

    let W, H, C, R, u, v, d, u2, v2, d2, pr, dv, w, ax, ay, mask, seen, drops = [];
    let mode = 'hidden', color = '#fff', tick = 0, lastInput = -1e4, travelled = 0;
    const p = { x: 0, y: 0, on: false };

    function setup() {
        W = cv.clientWidth; H = cv.clientHeight;
        const phone = W < 600;
        const fine = phone && mode === 'hidden';     // small letters need small characters
        CW = fine ? 5 : phone ? 6 : 8; CH = fine ? 8 : phone ? 10 : 13;
        LINES = phone ? ['welcome', 'to the', 'play', 'ground'] : ['welcome', 'to the', 'playground'];   // what Hidden uncovers
        const s = Math.min(devicePixelRatio || 1, 2);
        cv.width = Math.round(W * s); cv.height = Math.round(H * s);
        g.setTransform(s, 0, 0, s, 0, 0);
        g.font = (fine ? 8 : phone ? 9.5 : 12) + 'px Consolas, Menlo, "DejaVu Sans Mono", monospace';
        g.textBaseline = 'top';
        C = Math.ceil(W / CW) + 1; R = Math.ceil(H / CH) + 1;
        const n = C * R, f = () => new Float32Array(n);
        [u, v, d, u2, v2, d2, pr, dv, w, ax, ay, seen] = Array.from({ length: 12 }, f);
        drops = []; p.on = false; travelled = 0;
        buildMask();
    }

    // The message, measured as how much of each character cell it covers
    function buildMask() {
        mask = new Float32Array(C * R);
        const k = 4, o = document.createElement('canvas'), q = o.getContext('2d', { willReadFrequently: true });
        o.width = C * k; o.height = R * k;
        q.scale(k / CW, k / CH);
        q.font = '700 100px Arial, sans-serif';
        q.letterSpacing = '4px';
        const widest = Math.max(...LINES.map(t => q.measureText(t).width));
        const size = Math.min(W * .86 / widest * 100, H * .72 / LINES.length);
        q.font = `700 ${size}px Arial, sans-serif`;
        q.letterSpacing = size * .04 + 'px';
        q.textAlign = 'center'; q.textBaseline = 'middle';
        LINES.forEach((t, i) => q.fillText(t, W / 2, H / 2 + (i - (LINES.length - 1) / 2) * size * 1.02));
        const a = q.getImageData(0, 0, o.width, o.height).data;
        for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++)
            mask[(y / k | 0) * C + (x / k | 0)] += a[(y * o.width + x) * 4 + 3] / 255 / k / k;
    }

    /* ---------- Fluid ---------- */
    function sample(f, x, y) {
        x = clamp(x, 0, C - 1.001); y = clamp(y, 0, R - 1.001);
        const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * C + i;
        return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + C] * (1 - a) + f[k + C + 1] * a) * b;
    }
    function fluid({ fade, drag, curl, rise, thin = 0 }) {
        for (let j = 1; j < R - 1; j++) for (let i = 1; i < C - 1; i++) {
            const k = j * C + i;
            w[k] = (v[k + 1] - v[k - 1]) / CW - (u[k + C] - u[k - C]) / CH;
        }
        for (let j = 2; j < R - 2; j++) for (let i = 2; i < C - 2; i++) {
            const k = j * C + i;
            const gx = Math.abs(w[k + 1]) - Math.abs(w[k - 1]), gy = (Math.abs(w[k + C]) - Math.abs(w[k - C])) * CW / CH;
            const m = Math.hypot(gx, gy) + 1e-5;
            u[k] += gy / m * w[k] * curl; v[k] -= gx / m * w[k] * curl + d[k] * rise;
        }
        // Keep the flow incompressible: this is what makes it fold and curl
        const A = 1 / CW / CW, B = 1 / CH / CH, D = 1 / (2 * A + 2 * B);
        for (let j = 1; j < R - 1; j++) for (let i = 1; i < C - 1; i++) {
            const k = j * C + i;
            dv[k] = (u[k + 1] - u[k - 1]) / 2 / CW + (v[k + C] - v[k - C]) / 2 / CH; pr[k] *= .8;
        }
        for (let n = 0; n < 14; n++) for (let j = 1; j < R - 1; j++) for (let i = 1; i < C - 1; i++) {
            const k = j * C + i;
            pr[k] = ((pr[k - 1] + pr[k + 1]) * A + (pr[k - C] + pr[k + C]) * B - dv[k]) * D;
        }
        for (let j = 1; j < R - 1; j++) for (let i = 1; i < C - 1; i++) {
            const k = j * C + i;
            u[k] -= (pr[k + 1] - pr[k - 1]) / 2 / CW; v[k] -= (pr[k + C] - pr[k - C]) / 2 / CH;
        }
        for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
            const k = j * C + i, x = i - u[k] / CW, y = j - v[k] / CH;
            u2[k] = sample(u, x, y) * drag; v2[k] = sample(v, x, y) * drag; d2[k] = Math.max(0, sample(d, x, y) * fade - thin);
        }
        [u, u2] = [u2, u]; [v, v2] = [v2, v]; [d, d2] = [d2, d];
    }
    function eachNear(x, y, r, fn) {
        for (let j = Math.max(0, Math.floor((y - r) / CH)); j <= Math.min(R - 1, (y + r) / CH); j++)
            for (let i = Math.max(0, Math.floor((x - r) / CW)); i <= Math.min(C - 1, (x + r) / CW); i++) {
                const X = (i + .5) * CW - x, Y = (j + .5) * CH - y, q = Math.hypot(X, Y);
                if (q < r) fn(j * C + i, X, Y, q);
            }
    }
    function pour(x, y, dx, dy, size, push, amount, most) {
        eachNear(x, y, size * 2.4, (k, X, Y, q) => {
            const f = Math.exp(-q * q / size / size);
            u[k] = clamp(u[k] + dx * f * push, -14, 14); v[k] = clamp(v[k] + dy * f * push, -14, 14);
            d[k] = Math.max(d[k], Math.min(most, d[k] + f * amount));
        });
    }
    function put(ch, i, j, a) { g.globalAlpha = a; g.fillText(ch, i * CW, j * CH); }
    function shade(k, i, j, q) {
        const n = clamp(Math.floor(q * RAMP.length), 0, RAMP.length - 1);
        if (n) put(RAMP[n], i, j, clamp(.4 + q * .8, 0, 1));
    }

    /* ---------- The pieces ----------
          To add one: give it ink (what the pointer does), step (what happens each
          frame) and cell (what to draw), then add its button in playground.html. */
    const modes = {
        smoke: {
            ink: (x, y, dx, dy) => pour(x, y, dx, dy, W < 600 ? 13 : 17, .5, .42, 1.25),
            step: () => fluid({ fade: .9955, drag: .9965, curl: 1.15, rise: .02, thin: .0011 }),
            cell: (k, i, j) => shade(k, i, j, d[k])
        },
        brush: {
            ink(x, y, dx, dy, speed) {
                const a = Math.atan2(dy, dx), wide = clamp(52 - speed * .5, 14, 52) * (W < 600 ? .55 : 1), dry = clamp((speed - 14) / 70, .06, .6);
                eachNear(x, y, wide, (k, X, Y, q) => {
                    const across = Y * Math.cos(a) - X * Math.sin(a);
                    if (hash(Math.round(across / 7) + 31) < dry) return;
                    d[k] = Math.max(d[k], 1.15 - .5 * (q / wide) ** 3);
                    ax[k] = Math.cos(2 * a); ay[k] = Math.sin(2 * a);
                });
            },
            step() { for (let k = 0; k < d.length; k++) if (d[k] > 0) d[k] = Math.max(0, d[k] - .0024 - .0016 * hash(k)); },
            cell(k, i, j) {
                const q = d[k]; if (q < .06) return;
                const n = (Math.round(Math.atan2(ay[k], ax[k]) / 2 / (Math.PI / 4)) + 4) % 4;
                put(q > .86 ? '#%@'[hash(k + 7) * 3 | 0] : q > .2 ? '-\\|/'[n] : '.', i, j, clamp(.3 + q * .8, 0, 1));
            }
        },
        drops: {
            ink(x, y, dx, dy) {
                travelled += Math.hypot(dx, dy);
                if (travelled > 135) { travelled = 0; drop(x + (Math.random() - .5) * 90, y + (Math.random() - .5) * 90, 30 + Math.random() ** 2 * 90); }
            },
            step() {
                d.fill(0);
                drops = drops.filter(o => ++o.age < 420).slice(-45);
                for (const o of drops) {
                    const grow = 1 - Math.exp(-o.age / 26), r = o.r * grow, fade = Math.pow(1 - o.age / 420, 1.1), s = o.seed;
                    eachNear(o.x, o.y, r * 1.28 + 4, (k, X, Y, q) => {
                        const a = Math.atan2(Y, X);
                        const edge = q / (r * (1 + .11 * Math.sin(3 * a + s) + .08 * Math.sin(5 * a + s * 2.3) + .05 * Math.sin(9 * a - s * 4)) + 3);
                        if (edge < 1) d[k] += fade * (.16 + .1 * hash(k) + .62 * Math.exp(-(((edge - .9) / .11) ** 2)) + .8 * (1 - grow));
                    });
                }
            },
            cell: (k, i, j) => shade(k, i, j, Math.min(1, d[k]))
        },
        hidden: {
            ink: (x, y, dx, dy) => pour(x, y, dx, dy, W < 600 ? 28 : 38, .34, .24, 1.1),
            step() {
                fluid({ fade: .991, drag: .994, curl: 1, rise: .006, thin: .0008 });
                // Letters the ink has touched stay readable for a while
                for (let k = 0; k < d.length; k++) if (mask[k] > .12) seen[k] = Math.max(seen[k] * .9985, Math.min(1, d[k] * 2.2));
            },
            cell(k, i, j) {
                const q = d[k], m = mask[k];
                if (m > .12) shade(k, i, j, seen[k] * (.35 + .65 * m));
                else if (q > .07) put(q > .5 ? ':' : '.', i, j, .25 + q * .3);
            }
        }
    };
    function drop(x, y, r) { drops.push({ x, y, r: W < 600 ? r * .65 : r, age: 0, seed: Math.random() * 6.28 }); }

    function move(x, y) {
        if (p.on) {
            const dx = x - p.x, dy = y - p.y, far = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(far / 7));
            if (far > .2) for (let s = 1; s <= n; s++)
                modes[mode].ink(p.x + dx * s / n, p.y + dy * s / n, mode === 'smoke' || mode === 'hidden' ? dx / Math.sqrt(n) : dx / n, mode === 'smoke' || mode === 'hidden' ? dy / Math.sqrt(n) : dy / n, far);
        }
        p.x = x; p.y = y; p.on = true;
    }

    // Left alone, an unseen hand keeps drawing
    function wander() {
        const a = tick * .019;
        move(W * (.5 + .36 * Math.sin(a) + .06 * Math.sin(a * 3.1)), H * (.54 + .27 * Math.sin(a * 1.63 + 1) + .05 * Math.cos(a * 4.3)));
    }

    let before = 0, owed = 0;
    function frame(now) {
        if (cv.clientWidth !== W || cv.clientHeight !== H) setup();
        owed = Math.min(owed + (now - before) / 16.67, 3); before = now;
        while (owed >= .98) {
            owed = Math.max(0, owed - 1); tick++;
            if (!still && now - lastInput > 2000) wander();
            modes[mode].step();
        }
        g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.fillStyle = color;
        const cell = modes[mode].cell;
        for (let j = 0, k = 0; j < R; j++) for (let i = 0; i < C; i++, k++) if (d[k] > .05 || seen[k] > .05) cell(k, i, j);
        requestAnimationFrame(frame);
    }

    function input(e) {
        if (performance.now() - lastInput > 2000) p.on = false;
        lastInput = performance.now(); move(e.clientX, e.clientY);
    }
    cv.addEventListener('pointermove', input);
    cv.addEventListener('pointerdown', e => {
        p.on = false; input(e);
        if (mode === 'drops') drop(e.clientX, e.clientY, 110);
        else if (mode === 'brush') modes.brush.ink(e.clientX, e.clientY, 1, 0, 0);
        else pour(e.clientX, e.clientY, 0, 0, 34, 0, .9, 1.1);
    });
    cv.addEventListener('pointerleave', () => { p.on = false; });

    /* ---------- Controls ---------- */
    const buttons = [...document.querySelectorAll('[data-piece]')];
    function choose(name) {
        mode = modes[name] ? name : 'hidden';
        buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.piece === mode));
        setup();
    }
    buttons.forEach(b => b.addEventListener('click', () => {
        history.replaceState(null, '', '#' + b.dataset.piece);   // so each piece has its own link
        choose(b.dataset.piece);
    }));
    addEventListener('hashchange', () => choose(location.hash.slice(1)));

    const paper = document.getElementById('paper');
    paper.addEventListener('click', () => {
        const white = document.documentElement.classList.toggle('white');
        color = white ? '#1c3fe0' : '#fff';
        paper.textContent = white ? 'Blue paper' : 'White paper';
    });

    choose(location.hash.slice(1));
    requestAnimationFrame(t => { before = t; frame(t); });
})();
