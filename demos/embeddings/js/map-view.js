/** A small 2D/3D scatter plot on a canvas: drag to turn (3D) or move (2D), zoom, hover, pick. */

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export class MapView {
    /** @param {{onPick: (index: number|null) => void, describe: (index: number) => string}} callbacks */
    constructor(canvas, tooltip, { onPick, describe }) {
        Object.assign(this, { canvas, tooltip, onPick, describe });
        this.context = canvas.getContext('2d');
        this.points = null;           // Float32Array, dims numbers per point
        this.dims = 3;
        this.colors = [];             // one color per point
        this.faded = null;            // Set of point indices drawn faintly
        this.stars = new Set();       // the visitor's own texts
        this.names = [];              // [{text, members}] written at the middle of each group
        this.selected = null;
        this.links = [];              // points joined to the selected one
        this.axes = false;
        this.spin = false;
        this.resetView();
        this.listen();
        new ResizeObserver(() => this.draw()).observe(canvas);
        let before = 0;
        const turn = (time) => {
            if (this.spin && this.dims === 3 && !this.hovering && !document.hidden) {
                this.yaw += Math.min(time - before, 50) * 0.00018;
                this.draw();
            }
            before = time;
            requestAnimationFrame(turn);
        };
        requestAnimationFrame(turn);
    }

    resetView() {
        this.yaw = 0.6; this.pitch = 0.35; this.zoom = 1; this.shift = [0, 0];
        this.draw();
    }

    zoomBy(factor) { this.zoom = Math.max(0.5, Math.min(12, this.zoom * factor)); this.draw(); }

    setLayout(points, dims) {
        const changed = dims !== this.dims;
        this.points = points;
        this.dims = dims;
        const n = points.length / dims;
        // Center on the mean. All points fit, unless a few stray so far that the rest would become tiny.
        const middle = [0, 0, 0];
        for (let i = 0; i < n; i++) for (let c = 0; c < dims; c++) middle[c] += points[i * dims + c] / n;
        const reach = Float64Array.from({ length: n }, (_, i) => {
            let sq = 0;
            for (let c = 0; c < dims; c++) sq += (points[i * dims + c] - middle[c]) ** 2;
            return Math.sqrt(sq);
        }).sort();
        this.middle = middle;
        this.reach = Math.min(reach[n - 1], 1.4 * reach[Math.floor((n - 1) * 0.99)]) || 1;
        if (changed) this.resetView(); else this.draw();
    }

    clear() {
        Object.assign(this, { points: null, screen: null, selected: null, links: [], faded: null, names: [], stars: new Set() });
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.showTip(null);
    }

    /** Screen position of every point: [x, y, depth], depth from -1 (far) to 1 (near). */
    project() {
        const { width, height } = this.canvas.getBoundingClientRect();
        const n = this.points.length / this.dims;
        const size = Math.min(width, height) * 0.46 * this.zoom / this.reach;
        const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
        this.place = (x, y, z) => {
            if (this.dims === 2) return [width / 2 + x * size + this.shift[0], height / 2 - y * size + this.shift[1], 0];
            const a = x * cy + z * sy, b = -x * sy + z * cy;
            const up = y * cp - b * sp, depth = y * sp + b * cp;
            const near = 1 / (1 - 0.22 * depth / this.reach);
            return [width / 2 + a * size * near + this.shift[0], height / 2 - up * size * near + this.shift[1], depth / this.reach];
        };
        this.screen = Array.from({ length: n }, (_, i) => this.place(
            this.points[i * this.dims] - this.middle[0],
            this.points[i * this.dims + 1] - this.middle[1],
            this.dims === 3 ? this.points[i * 3 + 2] - this.middle[2] : 0));
    }

    draw() {
        if (!this.points || this.pending) return;
        this.pending = true;
        requestAnimationFrame(() => { this.pending = false; if (this.points) this.paint(); });
    }

    paint() {
        const { canvas, context: g } = this;
        const { width, height } = canvas.getBoundingClientRect();
        if (!width) return;
        const ratio = window.devicePixelRatio || 1;
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
        }
        g.setTransform(ratio, 0, 0, ratio, 0, 0);
        g.clearRect(0, 0, width, height);
        this.project();
        const ink = css('--text-primary'), quiet = css('--text-muted'), ground = css('--bg-color');
        this.drawFrame(quiet);

        if (this.selected !== null && this.screen[this.selected]) {
            const [x, y] = this.screen[this.selected];
            g.strokeStyle = ink;
            g.lineWidth = 1.25;
            g.globalAlpha = 0.75;
            for (const other of this.links) {
                g.beginPath(); g.moveTo(x, y); g.lineTo(this.screen[other][0], this.screen[other][1]); g.stroke();
            }
            g.globalAlpha = 1;
        }

        const linked = new Set(this.links), n = this.screen.length;
        const radius = n > 1000 ? 3 : n > 200 ? 4.5 : 6.5;
        const order = this.screen.map((_, i) => i).sort((a, b) => this.screen[a][2] - this.screen[b][2]);
        for (const i of order) {
            const [x, y, depth] = this.screen[i], special = i === this.selected || linked.has(i);
            const faint = this.faded?.has(i) && !special;
            const r = radius * (1 + 0.3 * depth) * (special ? 1.4 : 1);
            g.globalAlpha = faint ? 0.12 : this.dims === 3 && !special ? 0.65 + 0.35 * Math.max(-1, Math.min(1, depth)) : 0.95;
            g.fillStyle = this.colors[i] || quiet;
            g.beginPath();
            if (this.stars.has(i)) star(g, x, y, Math.max(9, r * 2));
            else g.arc(x, y, Math.max(1, r), 0, 7);
            g.fill();
            if (special || this.stars.has(i)) {
                g.globalAlpha = 1;
                g.strokeStyle = ink;
                g.lineWidth = i === this.selected ? 2.5 : 1.25;
                g.stroke();
            }
        }
        g.globalAlpha = 1;
        this.drawNames(ink, ground);
    }

    /** A cube for depth, or labeled axes when the directions mean something (PCA). */
    drawFrame(quiet) {
        const { context: g, reach } = this;
        const line = (a, b) => {
            const p = this.place(...a), q = this.place(...b);
            g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
        };
        g.strokeStyle = quiet;
        g.fillStyle = quiet;
        g.lineWidth = 1;
        g.globalAlpha = 0.45;
        const r = reach * (this.dims === 3 ? 0.62 : 0.72);
        if (this.axes) {
            const directions = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].slice(0, this.dims);
            directions.forEach((v, i) => {
                line(v.map((u) => -u * r * 1.4), v.map((u) => u * r * 1.4));
                const [x, y] = this.place(...v.map((u) => u * r * (this.dims === 3 ? 1.5 : 1.42)));
                g.globalAlpha = 1;
                g.font = '12px sans-serif';
                g.textAlign = 'center';
                g.fillText(`PC ${i + 1}`, x, y + (i === 1 && this.dims === 2 ? -2 : 14));
                g.globalAlpha = 0.45;
            });
        } else if (this.dims === 3) {
            for (const a of [-r, r]) for (const b of [-r, r]) {
                line([a, b, -r], [a, b, r]); line([a, -r, b], [a, r, b]); line([-r, a, b], [r, a, b]);
            }
        }
        g.globalAlpha = 1;
    }

    /** Group names at the median position of their points, nudged apart when they collide. */
    drawNames(ink, ground) {
        const g = this.context, taken = [];
        const { width, height } = this.canvas.getBoundingClientRect();
        g.font = `600 ${width < 500 ? 11 : 13}px sans-serif`;
        g.textAlign = 'center';
        g.lineJoin = 'round';
        const write = (text, x, y) => {
            const half = g.measureText(text).width / 2;
            x = Math.max(half + 2, Math.min(width - half - 2, x));
            // Try the spot itself, then just below and above it; give up rather than drift away.
            const free = [0, 17, -17, 34, -34].find((dy) => !taken.some((t) => Math.abs(t.x - x) < t.half + half + 8 && Math.abs(t.y - y - dy) < 17));
            if (free === undefined) return;
            y += free;
            if (y < 12 || y > height - 4) return;
            taken.push({ x, y, half });
            g.strokeStyle = ground; g.lineWidth = 4; g.strokeText(text, x, y);
            g.fillStyle = ink; g.fillText(text, x, y);
        };
        for (const i of this.stars) {
            const text = this.describe(i);
            write(text.length > 28 ? `${text.slice(0, 27)}…` : text, this.screen[i][0], this.screen[i][1] - 14);
        }
        const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
        for (const { text, members } of this.names) {
            if (!members.length || (this.faded && members.every((i) => this.faded.has(i)))) continue;
            write(text, median(members.map((i) => this.screen[i][0])), median(members.map((i) => this.screen[i][1])));
        }
    }

    /** The point under (x, y) in canvas coordinates, or null. */
    pointAt(x, y, slack) {
        let best = null, bestScore = slack * slack;
        (this.screen || []).forEach(([px, py, depth], i) => {
            if (this.faded?.has(i)) return;
            const score = (px - x) ** 2 + (py - y) ** 2 - depth; // nearer the viewer wins a tie
            if (score < bestScore) { best = i; bestScore = score; }
        });
        return best;
    }

    showTip(index, x, y) {
        this.tooltip.hidden = index === null;
        this.canvas.style.cursor = index === null ? 'grab' : 'pointer';
        if (index === null) return;
        this.tooltip.textContent = this.describe(index);
        const { width } = this.canvas.getBoundingClientRect(), box = this.tooltip.getBoundingClientRect();
        this.tooltip.style.left = `${Math.max(4, Math.min(width - box.width - 4, x + 12))}px`;
        this.tooltip.style.top = `${y > box.height + 16 ? y - box.height - 10 : y + 18}px`;
    }

    move(dx, dy) {
        if (this.dims === 3) {
            this.yaw += dx * 0.008;
            this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dy * 0.008));
        } else this.shift = [this.shift[0] + dx, this.shift[1] + dy];
        this.draw();
    }

    listen() {
        const { canvas } = this;
        const at = (event) => { const box = canvas.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };
        let down = null, travelled = 0;
        canvas.addEventListener('pointerdown', (event) => {
            if (event.button > 0) return;
            down = at(event); travelled = 0;
            canvas.setPointerCapture(event.pointerId);
        });
        canvas.addEventListener('pointermove', (event) => {
            const [x, y] = at(event);
            this.hovering = event.pointerType === 'mouse';
            if (!down) { this.showTip(this.pointAt(x, y, 12), x, y); return; }
            travelled += Math.abs(x - down[0]) + Math.abs(y - down[1]);
            if (travelled > 4) { this.showTip(null); this.spin = false; this.onStopSpin?.(); this.move(x - down[0], y - down[1]); }
            down = [x, y];
        });
        canvas.addEventListener('pointerup', (event) => {
            if (down && travelled <= 4) this.onPick(this.pointAt(...at(event), event.pointerType === 'mouse' ? 12 : 24));
            down = null;
        });
        canvas.addEventListener('pointercancel', () => { down = null; });
        canvas.addEventListener('pointerleave', () => { this.hovering = false; if (!down) this.showTip(null); });
        canvas.addEventListener('wheel', (event) => {
            if (!event.ctrlKey && document.activeElement !== canvas) return; // plain scrolling keeps scrolling the page
            event.preventDefault();
            this.zoomBy(Math.exp(-event.deltaY * 0.002));
        }, { passive: false });
        canvas.addEventListener('keydown', (event) => {
            const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
            if (step) this.move(...step);
            else if (event.key === '+' || event.key === '=') this.zoomBy(1.25);
            else if (event.key === '-') this.zoomBy(0.8);
            else if (event.key === '0') this.resetView();
            else if (event.key === 'Escape') this.onPick(null);
            else return;
            if (step) { this.spin = false; this.onStopSpin?.(); }
            event.preventDefault();
        });
    }
}

function star(g, x, y, r) {
    for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5, size = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
    }
    g.closePath();
}
