const main = document.querySelector(".main");
const flowers = document.querySelector(".flowers");
const caption = document.querySelector(".caption");
const question = document.querySelector(".question");
const message = document.querySelector(".message");
const timestamp = document.querySelector(".timestamp");
const decisionContainer = document.querySelector(".decision-container");
const no = document.getElementById("no");
const yes = document.getElementById("yes");
const edge = document.querySelector(".edge");
let questionInterval;

function fitMessage() {
    message.style.fontSize = "";
    let size = parseFloat(getComputedStyle(message).fontSize);
    while (size > 8 && message.scrollHeight - message.clientHeight > 2) {
        size -= 1;
        message.style.fontSize = `${size}px`;
    }
}

const fullMessage = message.textContent.replace(/\s+/g, " ").trim();
let typedChars = 0;

// Fit the full text first and pin the height so typing doesn't shift the layout.
function sizeMessage() {
    message.style.height = "";
    message.textContent = fullMessage;
    fitMessage();
    message.style.height = `${message.getBoundingClientRect().height}px`;
}

const HEART_CELL = 56;
const HEARTS_PER_TICK = 1;
const HEART_TICK_MS = 1500;

// Scatter hearts over a jittered grid so the whole screen fills, in random order.
function fillHearts() {
    const layer = document.createElement("div");
    layer.className = "hearts";
    main.prepend(layer);

    const cols = Math.ceil(window.innerWidth / HEART_CELL) + 1;
    const rows = Math.ceil(window.innerHeight / HEART_CELL) + 1;
    const spots = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) spots.push([c, r]);
    for (let i = spots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [spots[i], spots[j]] = [spots[j], spots[i]];
    }

    let next = 0;
    const timer = setInterval(() => {
        for (let k = 0; k < HEARTS_PER_TICK && next < spots.length; k++, next++) {
            const [c, r] = spots[next];
            const x = (c + 0.5 + (Math.random() - 0.5)) * HEART_CELL;
            const y = (r + 0.5 + (Math.random() - 0.5)) * HEART_CELL;

            const heart = document.createElement("img");
            heart.src = "assets/heart.gif";
            heart.alt = "";
            heart.style.width = `${HEART_CELL * (1.2 + Math.random() * 0.8)}px`;
            heart.style.left = `${(x / window.innerWidth) * 100}%`;
            heart.style.top = `${(y / window.innerHeight) * 100}%`;
            heart.style.rotate = `${(Math.random() - 0.5) * 40}deg`;
            layer.append(heart);
            heart.getBoundingClientRect();
            heart.style.opacity = "0.2";
        }
        if (next >= spots.length) clearInterval(timer);
    }, HEART_TICK_MS);
}

function fadeIn(el, display = "block") {
    el.style.display = display;
    // Force a layout so the opacity change animates instead of jumping.
    el.getBoundingClientRect();
    el.style.opacity = "1";
}

window.addEventListener("resize", () => {
    if (message.style.display !== "block") return;
    sizeMessage();
    message.textContent = fullMessage.slice(0, typedChars);
});

main.addEventListener(
    "click",
    () => {
        playSound("assets/click.mp3");
        const label = main.querySelector(".label");
        label.style.opacity = "0";

        setTimeout(() => label.remove(), 1000);

        setTimeout(() => {
            fadeIn(caption);
            fadeIn(flowers);
            flowers.play();
        }, 2000);
    },
    { once: true },
);

flowers.addEventListener("ended", () => {
    flowers.style.opacity = "0";
    caption.style.opacity = "0";

    setTimeout(() => {
        flowers.style.display = "none";
        caption.style.display = "none";

        const lines = ["will you be my girlfriend?", "can i be your boyfriend?"];
        let index = 0;
        question.textContent = lines[index];
        fadeIn(question);
        fadeIn(decisionContainer, "flex");

        questionInterval = setInterval(() => {
            index = (index + 1) % lines.length;
            question.textContent = lines[index];
        }, 1000);
    }, 2500);
});

const SOUND_VOLUME = 0.1;

function playSound(src, rate = 1) {
    const sound = new Audio(src);
    sound.volume = SOUND_VOLUME;
    // Let playbackRate shift pitch instead of time-stretching.
    sound.preservesPitch = false;
    sound.playbackRate = rate;
    sound.play();
}

const ORBIT_RADIUS = 34;
const WORM_POINTS = 64;
const WORM_SPAN = 0.374;
const WORM_WIDTH = 3;
const HEART_LINE_WIDTH = WORM_WIDTH + 5;
const HEART_HOLD_MS = 2000;
const HEART_FADE_MS = 1000;
const HEART_DELAY_MS = 2000;
const HEART_MORPH_MS = 1500;

const cursorOrbit = document.createElement("canvas");
cursorOrbit.className = "cursor-orbit";
document.body.append(cursorOrbit);
const orbitCtx = cursorOrbit.getContext("2d");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

let pointerX = 0;
let pointerY = 0;
let orbitRunning = false;
let orbitHiddenAt = 0;
let orbitAlwaysOn = false;

const WHITE = [255, 255, 255];
const ORBIT_FLASH_MS = 450;
let orbitBaseColor = WHITE;
let orbitFlashColor = WHITE;
let orbitFlashAt = -Infinity;

// Reads a hex custom property like --light so the worm matches the CSS colors exactly.
function cssColorVar(el, name) {
    const match = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(el).getPropertyValue(name).trim());
    if (!match) return null;
    const n = parseInt(match[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function orbitColor(now) {
    const flash = 1 - (now - orbitFlashAt) / ORBIT_FLASH_MS;
    if (flash <= 0) return `rgb(${orbitBaseColor.join(" ")})`;
    const mixed = orbitBaseColor.map((base, i) => Math.round(base + (orbitFlashColor[i] - base) * flash));
    return `rgb(${mixed.join(" ")})`;
}

function flashOrbit() {
    const now = performance.now();
    // Cap at three flashes per second however fast "no" is clicked.
    if (now - orbitFlashAt < 334) return;
    orbitFlashColor = cssColorVar(no, "--light") ?? [184, 38, 30];
    orbitFlashAt = now;
}

let heartMorphAt = Infinity;
let heartStartS = null;

// Classic parametric heart, scaled to the orbit and centred on the cursor.
const HEART_SCALE = (ORBIT_RADIUS * 1.1) / 16;
const rawHeartY = s => -(13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s));
const HEART_CENTER_Y = (() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 360; i++) {
        const y = rawHeartY((i / 360) * Math.PI * 2);
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
    }
    return (lo + hi) / 2;
})();

function heartPoint(s) {
    return [16 * Math.sin(s) ** 3 * HEART_SCALE, (rawHeartY(s) - HEART_CENTER_Y) * HEART_SCALE];
}

// Start the heart outline where the worm's head is, so it unrolls from its current spot.
function nearestHeartS([hx, hy]) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < 720; i++) {
        const s = (i / 720) * Math.PI * 2;
        const [x, y] = heartPoint(s);
        const d = (x - hx) ** 2 + (y - hy) ** 2;
        if (d < bestDist) {
            bestDist = d;
            best = s;
        }
    }
    return best;
}

const easeInOutCubic = p => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
// Overshoots slightly past 1 before settling, for a little "swell" as the line thickens.
const easeOutBack = p => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2;

let orbitFadeMs = 300;
let heartFaded = false;

function sizeOrbitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    cursorOrbit.width = window.innerWidth * dpr;
    cursorOrbit.height = window.innerHeight * dpr;
    orbitCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeOrbitCanvas();
window.addEventListener("resize", sizeOrbitCanvas);

// Layered sines with unrelated frequencies make the path wander without visibly repeating.
// The angle's speed never drops below zero, so the worm always travels forward.
function orbitPoint(t) {
    const angle = t * 4.2 + 0.9 * Math.sin(t * 1.3) + 0.5 * Math.sin(t * 2.9 + 1.7);
    const radius = ORBIT_RADIUS * (1 + 0.22 * Math.sin(t * 1.7 + 0.4) + 0.12 * Math.sin(t * 3.7 + 2.1));
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

function drawOrbit(now) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    orbitCtx.clearRect(0, 0, w, h);

    const t = reduceMotion ? 0 : now / 1000;

    let morph = 0;
    let thicken = 0;
    if (now >= heartMorphAt) {
        if (heartStartS === null) heartStartS = nearestHeartS(orbitPoint(t));
        const progress = reduceMotion ? 1 : Math.min((now - heartMorphAt) / HEART_MORPH_MS, 1);
        morph = easeInOutCubic(progress);
        thicken = reduceMotion ? 1 : easeOutBack(progress);

        if (!heartFaded && now >= heartMorphAt + HEART_MORPH_MS + HEART_HOLD_MS) {
            heartFaded = true;
            orbitAlwaysOn = false;
            orbitFadeMs = HEART_FADE_MS;
            cursorOrbit.style.transition = `opacity ${HEART_FADE_MS}ms ease`;
            setOrbitVisible(false);
        }
    }

    // Each point blends from its place on the worm to its place on the heart outline.
    const points = [];
    for (let k = 0; k < WORM_POINTS; k++) {
        const u = k / (WORM_POINTS - 1);
        let [dx, dy] = orbitPoint(t - u * WORM_SPAN);
        if (morph > 0) {
            const [hx, hy] = heartPoint(heartStartS - u * Math.PI * 2);
            dx += (hx - dx) * morph;
            dy += (hy - dy) * morph;
        }
        points.push([pointerX + dx, pointerY + dy]);
    }

    const color = orbitColor(now);
    orbitCtx.strokeStyle = color;
    orbitCtx.lineCap = "round";
    orbitCtx.shadowColor = color;
    orbitCtx.shadowBlur = 8;
    for (let k = 0; k < WORM_POINTS - 1; k++) {
        // The worm is fat in the middle and tapers at both ends; the finished heart is an even line.
        const taper = WORM_WIDTH * Math.sin((Math.PI * (k + 0.5)) / (WORM_POINTS - 1));
        orbitCtx.lineWidth = Math.max(0, taper + (HEART_LINE_WIDTH - taper) * thicken);
        orbitCtx.beginPath();
        orbitCtx.moveTo(...points[k]);
        orbitCtx.lineTo(...points[k + 1]);
        orbitCtx.stroke();
    }

    // Keep drawing through the fade-out, then stop the loop.
    if (cursorOrbit.classList.contains("visible") || now - orbitHiddenAt < orbitFadeMs + 50) {
        requestAnimationFrame(drawOrbit);
    } else {
        orbitCtx.clearRect(0, 0, w, h);
        orbitRunning = false;
    }
}

function setOrbitVisible(on) {
    if (on === cursorOrbit.classList.contains("visible")) return;
    cursorOrbit.classList.toggle("visible", on);
    if (!on) orbitHiddenAt = performance.now();
    if (on && !orbitRunning) {
        orbitRunning = true;
        requestAnimationFrame(drawOrbit);
    }
}

// Checked on every move so the worm also hides when a button vanishes or stops taking pointer events.
document.addEventListener("pointermove", event => {
    pointerX = event.clientX;
    pointerY = event.clientY;
    setOrbitVisible(orbitAlwaysOn || !!event.target.closest?.(".decision"));
});

// Taps don't always send pointermove, so track the position on press as well.
document.addEventListener("pointerdown", event => {
    pointerX = event.clientX;
    pointerY = event.clientY;
});

const selectSound = new Audio("assets/select.mp3");
selectSound.volume = SOUND_VOLUME;

[yes, no].forEach(button => {
    button.addEventListener("mouseenter", () => {
        selectSound.currentTime = 0;
        selectSound.play();
    });
});

if (document.getElementById("yes")) {
    document.getElementById("yes").addEventListener("click", () => {
        playSound("assets/yes.mp3");
        orbitAlwaysOn = true;
        orbitBaseColor = cssColorVar(edge, "--light") ?? [255, 209, 224];
        heartMorphAt = performance.now() + HEART_DELAY_MS;
        setOrbitVisible(true);

        const saidYesAt = new Date().toLocaleString(undefined, {
            dateStyle: "long",
            timeStyle: "medium",
        });
        // Must run inside the click so the browser treats it as a user gesture.
        navigator.clipboard.writeText(saidYesAt).catch(err => console.warn("Clipboard copy failed:", err));
        clearInterval(questionInterval);
        edge.style.opacity = "1";
        decisionContainer.style.pointerEvents = "none";
        question.style.transition = "opacity 2.5s ease";
        decisionContainer.style.transition = "opacity 2.5s ease";
        question.style.opacity = "0";
        decisionContainer.style.opacity = "0";

        setTimeout(() => {
            question.style.display = "none";
            decisionContainer.style.display = "none";
            message.style.display = "block";
            timestamp.style.display = "block";
            sizeMessage();
            message.textContent = "";
        }, 2500);

        setTimeout(() => {
            message.style.opacity = "1";
            fillHearts();
            timestamp.style.opacity = "1";
            const totalChars = fullMessage.length + saidYesAt.length;
            const typingInterval = setInterval(() => {
                typedChars++;
                message.textContent = fullMessage.slice(0, typedChars);
                timestamp.textContent = saidYesAt.slice(0, Math.max(0, typedChars - fullMessage.length));
                if (typedChars >= totalChars) clearInterval(typingInterval);
            }, 40);
        }, 3500);
    });
}

const MAX_DODGES = 3;
const DODGE_RADIUS = 50;
const DODGE_DISTANCE = 160;
const MAX_NO_CLICKS = 5;

let firstNoClicked = false;
let dodges = 0;
let dodging = false;
let noOffset = { x: 0, y: 0 };
let noClicks = 0;

function noIsActive() {
    return decisionContainer.style.display === "flex" && decisionContainer.style.pointerEvents !== "none";
}

function dodgeFrom(px, py) {
    const rect = no.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = cx - px;
    let dy = cy - py;
    const len = Math.hypot(dx, dy);
    if (len < 1) {
        const angle = Math.random() * Math.PI * 2;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
    } else {
        // Head roughly away from the cursor, swung up to 60° either side.
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * ((Math.PI * 2) / 3);
        dx = Math.cos(angle);
        dy = Math.sin(angle);
    }
    const distance = DODGE_DISTANCE * (0.75 + Math.random() * 0.5);

    const margin = 20;
    const minX = margin + rect.width / 2;
    const maxX = window.innerWidth - margin - rect.width / 2;
    const minY = margin + rect.height / 2;
    const maxY = window.innerHeight - margin - rect.height / 2;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

    let targetX = clamp(cx + dx * distance, minX, maxX);
    let targetY = clamp(cy + dy * distance, minY, maxY);

    // Cornered against an edge: jump somewhere random but still away from the cursor.
    if (Math.hypot(targetX - px, targetY - py) < DODGE_RADIUS + rect.width / 2) {
        targetX = px < window.innerWidth / 2 ? maxX - Math.random() * 100 : minX + Math.random() * 100;
        targetY = minY + Math.random() * (maxY - minY);
    }

    noOffset = { x: noOffset.x + targetX - cx, y: noOffset.y + targetY - cy };
    no.style.translate = `${noOffset.x}px ${noOffset.y}px`;

    dodges++;
    dodging = true;
    setTimeout(() => (dodging = false), 400);
}

document.addEventListener("pointermove", event => {
    if (!firstNoClicked || dodges >= MAX_DODGES || dodging || !noIsActive()) return;
    const rect = no.getBoundingClientRect();
    const dx = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right);
    const dy = Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom);
    if (Math.hypot(dx, dy) <= DODGE_RADIUS) dodgeFrom(event.clientX, event.clientY);
});

no.addEventListener("click", event => {
    flashOrbit();
    if (!firstNoClicked) {
        firstNoClicked = true;
        playSound("assets/no.mp3");
        return;
    }

    // Touch and keyboard users never trigger pointermove dodges, so dodge on click instead.
    if (dodges < MAX_DODGES) {
        dodgeFrom(event.clientX, event.clientY);
        return;
    }

    noClicks++;
    // The final "no" plays 10% lower.
    playSound("assets/no.mp3", noClicks >= MAX_NO_CLICKS ? 0.9 : 1);
    yes.style.scale = `${1 + noClicks * 0.15}`;
    if (noClicks >= MAX_NO_CLICKS) {
        no.style.pointerEvents = "none";
        no.style.opacity = "0";
        no.style.scale = "0.2";
        setTimeout(() => {
            // Measure "yes" before and after "no" leaves the layout, then animate across the gap.
            const before = yes.getBoundingClientRect().left;
            no.style.display = "none";
            const after = yes.getBoundingClientRect().left;
            yes.animate([{ translate: `${before - after}px 0` }, { translate: "0 0" }], {
                duration: 900,
                easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
            });
        }, 600);
        return;
    }
    no.style.scale = `${1 - noClicks * 0.15}`;
});
