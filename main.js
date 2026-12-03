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

function playSound(src) {
    const sound = new Audio(src);
    sound.volume = SOUND_VOLUME;
    sound.play();
}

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
        const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * (Math.PI * 2 / 3);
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

    playSound("assets/no.mp3");
    noClicks++;
    yes.style.scale = `${1 + noClicks * 0.15}`;
    if (noClicks >= MAX_NO_CLICKS) {
        no.style.pointerEvents = "none";
        no.style.opacity = "0";
        no.style.scale = "0.2";
        setTimeout(() => (no.style.display = "none"), 600);
        return;
    }
    no.style.scale = `${1 - noClicks * 0.15}`;
});
