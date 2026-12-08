const audio = document.querySelector("#audio");
const visualizer = document.querySelector("#visualizer");
const fallbackVisualizer = document.querySelector("#fallback-visualizer");
const presetButton = document.querySelector("#preset-button");
const presetName = document.querySelector("#preset-name");
const loadPresetButton = document.querySelector("#load-preset-button");
const presetInput = document.querySelector("#preset-input");
let visualizerContext = null;
const display = document.querySelector(".display");
const fileInput = document.querySelector("#file-input");
const addFilesButton = document.querySelector("#add-files");
const clearLibraryButton = document.querySelector("#clear-library");
const searchInput = document.querySelector("#search-input");
const trackList = document.querySelector("#track-list");
const playlistElement = document.querySelector("#playlist");
const libraryCount = document.querySelector("#library-count");
const libraryDuration = document.querySelector("#library-duration");
const trackTitle = document.querySelector("#track-title");
const trackMeta = document.querySelector("#track-meta");
const trackKicker = document.querySelector("#track-kicker");
const timeReadout = document.querySelector("#time-readout");
const seek = document.querySelector("#seek");
const volume = document.querySelector("#volume");
const playButton = document.querySelector("#play-button");
const pauseButton = document.querySelector("#pause-button");
const stopButton = document.querySelector("#stop-button");
const previousButton = document.querySelector("#previous-button");
const nextButton = document.querySelector("#next-button");
const shuffleButton = document.querySelector("#shuffle-button");
const repeatButton = document.querySelector("#repeat-button");
const crossfadeButton = document.querySelector("#crossfade-button");

let library = [];
let playlist = [];
let currentIndex = -1;
let repeatEnabled = false;
let shuffleEnabled = false;
let crossfadeEnabled = false;
let audioContext = null;
let analyser = null;
let source = null;
let gainNode = null;
let animationFrame = 0;
let presetIndex = 0;
let projectmModule = null;
let projectmReady = false;
let projectmInitializing = false;
let fallbackContext = null;
let milkPresetIndex = 0;
let customVisualizationEnabled = false;
const classicBarHues = new Array(32).fill(0);
const visualizationPresets = [
    { name: "Fluid Field", label: "VIZ 01" },
    { name: "Solar Lattice", label: "VIZ 02" },
    { name: "Kaleido Bloom", label: "VIZ 03" },
    { name: "Psychedelic Storm", label: "VIZ 04" },
    { name: "Classic", label: "VIZ 05" }
];
const projectmPresets = [
    { name: "Aderrasi — Agitator", path: "./vendor/projectm/presets/Aderrasi - Agitator.milk" },
    { name: "Solar Halo", path: "./vendor/projectm/presets/Solar Halo.milk" },
    { name: "Kaleido Waves", path: "./vendor/projectm/presets/Kaleido Waves.milk" }
];

function cleanName(fileName) {
    return fileName
        .replace(/\.[^/.]+$/, "")
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function splitTrackName(name) {
    const parts = name.split(/\s+-\s+/, 2);
    if (parts.length === 2) {
        return { title: parts[1].trim(), artist: parts[0].trim() };
    }
    return { title: name, artist: "Local audio" };
}

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function setupAudioGraph() {
    if (audioContext) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    audioContext = new AudioContextClass();
    analyser = audioContext.createAnalyser();
    gainNode = audioContext.createGain();
    source = audioContext.createMediaElementSource(audio);
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(gainNode);
    gainNode.connect(analyser);
    analyser.connect(audioContext.destination);
    gainNode.gain.value = Number(volume.value);
}

function allocateProjectmString(module, text) {
    const bytes = new TextEncoder().encode(text);
    const pointer = module._malloc(bytes.length + 1);
    module.HEAPU8.set(bytes, pointer);
    module.HEAPU8[pointer + bytes.length] = 0;
    return pointer;
}

function setCustomVisualizationEnabled(enabled) {
    customVisualizationEnabled = enabled;
    display.classList.toggle("is-fallback", enabled);
    if (!enabled) return;

    visualizerContext = fallbackVisualizer.getContext("2d");
    const bounds = fallbackVisualizer.getBoundingClientRect();
    fallbackVisualizer.width = Math.max(1, Math.round(bounds.width));
    fallbackVisualizer.height = Math.max(1, Math.round(bounds.height));
    if (visualizerContext) {
        visualizerContext.clearRect(0, 0, fallbackVisualizer.width, fallbackVisualizer.height);
    }
}

async function initProjectM() {
    if (projectmReady || projectmInitializing) return;
    projectmInitializing = true;

    if (!window.KoelProjectM) {
        projectmInitializing = false;
        return;
    }

    try {
        projectmModule = await window.KoelProjectM({
            locateFile: (path) => `./vendor/projectm/${path}`
        });
        const width = Math.max(1, visualizer.clientWidth);
        const height = Math.max(1, visualizer.clientHeight);
        const canvasSelectorPointer = allocateProjectmString(projectmModule, "#visualizer");
        const status = projectmModule._koel_projectm_init(
            canvasSelectorPointer,
            width,
            height
        );
        projectmModule._free(canvasSelectorPointer);
        if (status !== 0) throw new Error(`projectM initialization failed (${status}).`);

        projectmReady = true;
        setCustomVisualizationEnabled(false);
        await loadProjectmPreset(projectmPresets[0]);
        presetName.textContent = projectmPresets[0].name;
        presetButton.querySelector("span:last-child").textContent = "MILK";
    } catch (error) {
        console.warn("projectM WASM unavailable; using the built-in visualizer.", error);
    } finally {
        projectmInitializing = false;
    }
}

async function loadProjectmPreset(preset) {
    if (!projectmReady || !projectmModule) return;
    try {
        const response = await fetch(preset.path);
        if (!response.ok) throw new Error(`Unable to load preset ${preset.name}.`);
        const presetText = await response.text();
        const presetPointer = allocateProjectmString(projectmModule, presetText);
        projectmModule._koel_projectm_load_preset(presetPointer);
        projectmModule._free(presetPointer);
        presetName.textContent = preset.name;
        presetButton.querySelector("span:last-child").textContent = "MILK";
    } catch (error) {
        console.warn(error);
    }
}

async function resumeAudioGraph() {
    setupAudioGraph();
    if (audioContext && audioContext.state === "suspended") {
        await audioContext.resume();
    }
    await initProjectM();
}

function addFiles(files) {
    const audioFiles = Array.from(files).filter((file) =>
        file.type.startsWith("audio/") ||
        /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name)
    );

    audioFiles.forEach((file) => {
        const parsed = splitTrackName(cleanName(file.name));
        const track = {
            id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
            file,
            url: URL.createObjectURL(file),
            title: parsed.title,
            artist: parsed.artist,
            duration: 0
        };
        library.push(track);
        playlist.push(track);

        const durationAudio = new Audio(track.url);
        durationAudio.preload = "metadata";
        durationAudio.addEventListener("loadedmetadata", () => {
            track.duration = Number.isFinite(durationAudio.duration) ? durationAudio.duration : 0;
            renderLibrary();
            renderPlaylist();
        });
    });

    renderLibrary();
    renderPlaylist();
    if (currentIndex === -1 && playlist.length) loadTrack(0, false);
}

function renderLibrary() {
    const query = searchInput.value.trim().toLowerCase();
    const visible = library.filter((track) =>
        `${track.title} ${track.artist}`.toLowerCase().includes(query)
    );

    if (visible.length === 0) {
        trackList.innerHTML = `
            <div class="empty-library">
                <span class="empty-glyph" aria-hidden="true">♪</span>
                <strong>${library.length ? "No matching tracks" : "Your library is empty"}</strong>
                <p>${library.length ? "Try another search." : "Add audio files from your device to begin."}</p>
            </div>
        `;
    } else {
        trackList.innerHTML = visible.map((track) => {
            const index = library.indexOf(track);
            const active = track === playlist[currentIndex];
            return `
                <div class="track-row${active ? " is-active" : ""}" role="button" tabindex="0" data-track-id="${track.id}">
                    <span class="track-number">${String(index + 1).padStart(2, "0")}</span>
                    <span class="track-copy">
                        <strong>${escapeHtml(track.title)}</strong>
                        <span>${escapeHtml(track.artist)}</span>
                    </span>
                    <span class="track-duration">${formatTime(track.duration)}</span>
                </div>
            `;
        }).join("");
    }

    const totalDuration = library.reduce((total, track) => total + (track.duration || 0), 0);
    libraryCount.textContent = `${library.length} track${library.length === 1 ? "" : "s"}`;
    libraryDuration.textContent = formatTime(totalDuration);

    trackList.querySelectorAll(".track-row").forEach((row) => {
        const activate = () => {
            const track = library.find((item) => item.id === row.dataset.trackId);
            if (!track) return;
            const queueIndex = playlist.indexOf(track);
            if (queueIndex >= 0) loadTrack(queueIndex, true);
        };
        row.addEventListener("click", activate);
        row.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate();
            }
        });
    });
}

function renderPlaylist() {
    if (playlist.length === 0) {
        playlistElement.innerHTML = '<li class="empty-playlist">Queue is waiting</li>';
        return;
    }

    playlistElement.innerHTML = playlist.map((track, index) => `
        <li class="${index === currentIndex ? "is-active" : ""}" data-index="${index}">
            ${escapeHtml(track.title)} <span aria-hidden="true">—</span> ${escapeHtml(track.artist)}
        </li>
    `).join("");

    playlistElement.querySelectorAll("li[data-index]").forEach((row) => {
        row.addEventListener("click", () => {
            loadTrack(Number(row.dataset.index), true);
        });
    });
}

function escapeHtml(value) {
    const element = document.createElement("span");
    element.textContent = value;
    return element.innerHTML;
}

async function loadTrack(index, autoplay = true) {
    if (!playlist[index]) return;
    currentIndex = index;
    const track = playlist[index];

    if (audio.src !== track.url) {
        audio.src = track.url;
        audio.load();
    }
    trackTitle.textContent = track.title;
    trackMeta.textContent = `${track.artist} · ${formatTime(track.duration)}`;
    trackKicker.textContent = autoplay ? "NOW PLAYING" : "READY";
    seek.value = "0";
    timeReadout.textContent = "00:00";
    renderLibrary();
    renderPlaylist();

    if (autoplay) {
        await resumeAudioGraph();
        try {
            await audio.play();
            setPlaybackState(true);
        } catch (error) {
            setPlaybackState(false);
        }
    }
}

function setPlaybackState(isPlaying) {
    playButton.classList.toggle("is-active", isPlaying);
    pauseButton.classList.toggle("is-active", !isPlaying && !audio.paused);
    trackKicker.textContent = isPlaying ? "NOW PLAYING" : (audio.currentTime > 0 ? "PAUSED" : "READY");
}

async function playCurrent() {
    await resumeAudioGraph();
    if (currentIndex === -1 && playlist.length) {
        await loadTrack(0, true);
        return;
    }
    try {
        await audio.play();
        setPlaybackState(true);
    } catch (error) {
        setPlaybackState(false);
    }
}

function pauseCurrent() {
    audio.pause();
    setPlaybackState(false);
}

function stopCurrent() {
    audio.pause();
    audio.currentTime = 0;
    timeReadout.textContent = "00:00";
    seek.value = "0";
    setPlaybackState(false);
    trackKicker.textContent = "STOPPED";
}

function moveTrack(direction) {
    if (!playlist.length) return;
    if (shuffleEnabled) {
        let nextIndex = currentIndex;
        if (playlist.length > 1) {
            while (nextIndex === currentIndex) {
                nextIndex = Math.floor(Math.random() * playlist.length);
            }
        }
        loadTrack(nextIndex, true);
        return;
    }
    const nextIndex = (currentIndex + direction + playlist.length) % playlist.length;
    loadTrack(nextIndex, true);
}

function clearLibrary() {
    audio.pause();
    library.forEach((track) => URL.revokeObjectURL(track.url));
    library = [];
    playlist = [];
    currentIndex = -1;
    audio.removeAttribute("src");
    audio.load();
    trackTitle.textContent = "Load your first track";
    trackMeta.textContent = "No files in the library";
    trackKicker.textContent = "READY";
    timeReadout.textContent = "00:00";
    seek.value = "0";
    renderLibrary();
    renderPlaylist();
}

addFilesButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
    addFiles(fileInput.files);
    fileInput.value = "";
});
clearLibraryButton.addEventListener("click", clearLibrary);
searchInput.addEventListener("input", renderLibrary);
playButton.addEventListener("click", playCurrent);
pauseButton.addEventListener("click", pauseCurrent);
stopButton.addEventListener("click", stopCurrent);
previousButton.addEventListener("click", () => moveTrack(-1));
nextButton.addEventListener("click", () => moveTrack(1));

seek.addEventListener("input", () => {
    if (Number.isFinite(audio.duration)) {
        audio.currentTime = (Number(seek.value) / 100) * audio.duration;
    }
});

volume.addEventListener("input", () => {
    audio.volume = Number(volume.value);
    if (gainNode) gainNode.gain.value = Number(volume.value);
});

function changeVisualizationPreset() {
    if (projectmReady) {
        if (customVisualizationEnabled) {
            if (presetIndex < visualizationPresets.length - 1) {
                presetIndex += 1;
                presetName.textContent = visualizationPresets[presetIndex].name;
                presetButton.querySelector("span:last-child").textContent =
                    visualizationPresets[presetIndex].label;
                setCustomVisualizationEnabled(true);
                return;
            }
            setCustomVisualizationEnabled(false);
            milkPresetIndex = 0;
            loadProjectmPreset(projectmPresets[milkPresetIndex]);
            return;
        }
        if (milkPresetIndex < projectmPresets.length - 1) {
            milkPresetIndex += 1;
            loadProjectmPreset(projectmPresets[milkPresetIndex]);
            return;
        }
        presetIndex = 0;
        presetName.textContent = visualizationPresets[presetIndex].name;
        presetButton.querySelector("span:last-child").textContent =
            visualizationPresets[presetIndex].label;
        setCustomVisualizationEnabled(true);
        return;
    }
    presetIndex = (presetIndex + 1) % visualizationPresets.length;
    const preset = visualizationPresets[presetIndex];
    presetName.textContent = preset.name;
    presetButton.querySelector("span:last-child").textContent = preset.label;
    if (fallbackContext) {
        fallbackContext.fillStyle = "#05080c";
        fallbackContext.fillRect(0, 0, visualizer.width, visualizer.height);
    }
}

presetButton.addEventListener("click", changeVisualizationPreset);
visualizer.addEventListener("click", changeVisualizationPreset);

loadPresetButton.addEventListener("click", () => presetInput.click());
presetInput.addEventListener("change", async () => {
    const file = presetInput.files?.[0];
    if (!file) return;
    try {
        await initProjectM();
        if (!projectmReady) throw new Error("projectM WASM could not initialize.");
        const presetText = await file.text();
        const presetPointer = allocateProjectmString(projectmModule, presetText);
        projectmModule._koel_projectm_load_preset(presetPointer);
        projectmModule._free(presetPointer);
        setCustomVisualizationEnabled(false);
        presetName.textContent = file.name.replace(/\.(milk|milk2)$/i, "");
        presetButton.querySelector("span:last-child").textContent = "MILK";
    } catch (error) {
        console.error("Unable to load MilkDrop preset.", error);
    } finally {
        presetInput.value = "";
    }
});

shuffleButton.addEventListener("click", () => {
    shuffleEnabled = !shuffleEnabled;
    shuffleButton.setAttribute("aria-pressed", String(shuffleEnabled));
});

repeatButton.addEventListener("click", () => {
    repeatEnabled = !repeatEnabled;
    repeatButton.setAttribute("aria-pressed", String(repeatEnabled));
    repeatButton.querySelector("strong").textContent = repeatEnabled ? "ON" : "OFF";
});

crossfadeButton.addEventListener("click", () => {
    crossfadeEnabled = !crossfadeEnabled;
    crossfadeButton.setAttribute("aria-pressed", String(crossfadeEnabled));
    crossfadeButton.querySelector("strong").textContent = crossfadeEnabled ? "ON" : "OFF";
});

audio.addEventListener("loadedmetadata", () => {
    if (currentIndex >= 0) {
        playlist[currentIndex].duration = Number.isFinite(audio.duration) ? audio.duration : 0;
        trackMeta.textContent =
            `${playlist[currentIndex].artist} · ${formatTime(playlist[currentIndex].duration)}`;
        renderLibrary();
        renderPlaylist();
    }
});

audio.addEventListener("timeupdate", () => {
    if (!Number.isFinite(audio.duration)) return;
    seek.value = String((audio.currentTime / audio.duration) * 100);
    timeReadout.textContent = formatTime(audio.currentTime);

    if (crossfadeEnabled && audio.duration - audio.currentTime < 3 && !crossfadeButton.classList.contains("is-fading")) {
        crossfadeButton.classList.add("is-fading");
        window.setTimeout(() => crossfadeButton.classList.remove("is-fading"), 4000);
        if (gainNode) {
            gainNode.gain.cancelScheduledValues(audioContext.currentTime);
            gainNode.gain.setValueAtTime(gainNode.gain.value, audioContext.currentTime);
            gainNode.gain.linearRampToValueAtTime(0.1, audioContext.currentTime + 2.8);
        }
    }
});

audio.addEventListener("ended", () => {
    if (gainNode) gainNode.gain.value = Number(volume.value);
    if (repeatEnabled) {
        audio.currentTime = 0;
        audio.play();
    } else {
        moveTrack(1);
    }
});

function drawVisualizer() {
    animationFrame = window.requestAnimationFrame(drawVisualizer);
    const width = visualizer.clientWidth;
    const height = visualizer.clientHeight;
    if (!width || !height) return;

    if (visualizer.width !== width || visualizer.height !== height) {
        visualizer.width = width;
        visualizer.height = height;
    }

    if (projectmReady && projectmModule && !customVisualizationEnabled) {
        projectmModule._koel_projectm_resize(width, height);
        const sampleCount = analyser ? 512 : 256;
        const samples = new Float32Array(sampleCount);
        if (analyser) {
            const timeDomain = new Uint8Array(analyser.fftSize);
            analyser.getByteTimeDomainData(timeDomain);
            for (let index = 0; index < sampleCount; index += 1) {
                samples[index] = ((timeDomain[index % timeDomain.length] || 128) - 128) / 128;
            }
        } else {
            const now = performance.now() * 0.001;
            for (let index = 0; index < sampleCount; index += 1) {
                samples[index] = Math.sin(now + index * 0.09) * 0.08;
            }
        }
        const pointer = projectmModule._malloc(samples.byteLength);
        projectmModule.HEAPF32.set(samples, pointer / 4);
        projectmModule._koel_projectm_add_pcm(pointer, sampleCount);
        projectmModule._free(pointer);
        projectmModule._koel_projectm_render();
        return;
    }

    if (projectmInitializing) return;

    if (!visualizerContext) {
        visualizerContext = fallbackVisualizer.getContext("2d");
    }
    if (!visualizerContext) return;
    if (fallbackVisualizer.width !== width || fallbackVisualizer.height !== height) {
        fallbackVisualizer.width = width;
        fallbackVisualizer.height = height;
    }

    let values = new Uint8Array(analyser ? analyser.frequencyBinCount : 64);
    if (analyser) {
        analyser.getByteFrequencyData(values);
    }

    const average = (start, end) => {
        let total = 0;
        const from = Math.floor(start * values.length);
        const to = Math.max(from + 1, Math.floor(end * values.length));
        for (let index = from; index < to && index < values.length; index += 1) total += values[index];
        return total / Math.max(1, to - from) / 255;
    };
    const idle = !analyser || audio.paused;
    const bass = idle ? 0.12 + Math.sin(performance.now() * 0.0011) * 0.04 : average(0, 0.12);
    const mids = idle ? 0.09 : average(0.12, 0.42);
    const treble = idle ? 0.07 : average(0.42, 1);
    const now = performance.now() * 0.001;

    visualizerContext.save();
    visualizerContext.globalCompositeOperation = "source-over";
    visualizerContext.fillStyle = "rgba(5, 8, 12, 0.16)";
    visualizerContext.fillRect(0, 0, width, height);
    visualizerContext.globalCompositeOperation = "lighter";

    if (presetIndex === 0) drawFluidField(width, height, now, bass, mids, treble);
    if (presetIndex === 1) drawSolarLattice(width, height, now, bass, mids, treble);
    if (presetIndex === 2) drawKaleidoBloom(width, height, now, bass, mids, treble);
    if (presetIndex === 3) drawPsychedelicStorm(width, height, now, bass, mids, treble);
    if (presetIndex === 4) drawClassicEqualizer(width, height, values, idle);

    visualizerContext.restore();
}

function drawClassicEqualizer(width, height, values, idle) {
    const barCount = 32;
    const padding = Math.min(20, width * 0.05);
    const gap = Math.max(2, width * 0.006);
    const barWidth = (width - padding * 2 - gap * (barCount - 1)) / barCount;
    const baseline = height * 0.88;
    const maxBarHeight = height * 0.68;
    const nyquist = audioContext ? audioContext.sampleRate / 2 : 22050;
    const minBin = Math.max(1, Math.floor((40 / nyquist) * values.length));
    const maxBin = Math.min(values.length, Math.ceil((16000 / nyquist) * values.length));
    const binRange = maxBin / minBin;

    for (let bar = 0; bar < barCount; bar += 1) {
        const start = Math.floor(minBin * Math.pow(binRange, bar / barCount));
        const end = Math.max(
            start + 1,
            Math.floor(minBin * Math.pow(binRange, (bar + 1) / barCount))
        );
        let total = 0;
        let count = 0;

        for (let bin = start; bin < end && bin < values.length; bin += 1) {
            total += values[bin];
            count += 1;
        }

        const level = idle || !count ? 0 : total / count / 255;
        const barHeight = Math.max(2, Math.pow(level, 0.8) * maxBarHeight);
        const targetHue = (bar / barCount * 360 + level * 210) % 360;
        const hueDifference = (targetHue - classicBarHues[bar] + 540) % 360 - 180;
        const hue = (classicBarHues[bar] + hueDifference * 0.025 + 360) % 360;
        classicBarHues[bar] = hue;
        const saturation = 88 + level * 12;
        const topLightness = 58 + level * 22;
        const gradient = visualizerContext.createLinearGradient(
            0,
            baseline - barHeight,
            0,
            baseline
        );
        gradient.addColorStop(
            0,
            `hsl(${hue}, ${saturation}%, ${topLightness}%)`
        );
        gradient.addColorStop(
            1,
            `hsl(${(hue + 38) % 360}, ${saturation}%, ${Math.max(28, topLightness - 26)}%)`
        );
        visualizerContext.fillStyle = gradient;
        visualizerContext.fillRect(
            padding + bar * (barWidth + gap),
            baseline - barHeight,
            barWidth,
            barHeight
        );
    }

    visualizerContext.fillStyle = "rgba(241, 239, 229, 0.24)";
    visualizerContext.fillRect(padding, baseline, width - padding * 2, 1);
}

function drawFluidField(width, height, now, bass, mids, treble) {
    const centerX = width * (0.5 + Math.sin(now * 0.23) * 0.035);
    const centerY = height * (0.52 + Math.cos(now * 0.19) * 0.045);
    const scale = Math.min(width * 0.13, height * 0.21) * (1 + bass * 0.22);
    const rotation = now * 0.24;
    const rotatePlane = (point, first, second, angle) => {
        const cosine = Math.cos(angle);
        const sine = Math.sin(angle);
        const firstValue = point[first];
        const secondValue = point[second];
        point[first] = firstValue * cosine - secondValue * sine;
        point[second] = firstValue * sine + secondValue * cosine;
    };
    const vertices = [];

    for (let index = 0; index < 16; index += 1) {
        const point = [
            index & 1 ? 1 : -1,
            index & 2 ? 1 : -1,
            index & 4 ? 1 : -1,
            index & 8 ? 1 : -1
        ];
        rotatePlane(point, 0, 1, rotation * 0.82);
        rotatePlane(point, 0, 2, rotation * 0.63);
        rotatePlane(point, 1, 2, -rotation * 0.74);
        rotatePlane(point, 0, 3, rotation * 1.15 + bass * 0.16);
        rotatePlane(point, 1, 3, -rotation * 0.91 + mids * 0.12);
        rotatePlane(point, 2, 3, rotation * 0.68 + treble * 0.08);

        const perspectiveW = 2.6 / (3.8 - point[3]);
        const x = point[0] * perspectiveW;
        const y = point[1] * perspectiveW;
        const z = point[2] * perspectiveW;
        const perspectiveZ = 3 / (4 - z);
        vertices.push({
            x: centerX + x * perspectiveZ * scale * 1.25,
            y: centerY + y * perspectiveZ * scale * 0.9
        });
    }

    const edges = [];
    for (let from = 0; from < vertices.length; from += 1) {
        for (let axis = 0; axis < 4; axis += 1) {
            if (from & (1 << axis)) continue;
            const to = from | (1 << axis);
            const start = vertices[from];
            const end = vertices[to];
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const length = Math.max(1, Math.hypot(dx, dy));
            const bend = Math.sin(now * 0.7 + from * 0.45 + axis) * (2 + mids * 6);
            const controlX = (start.x + end.x) / 2 - (dy / length) * bend;
            const controlY = (start.y + end.y) / 2 + (dx / length) * bend;

            visualizerContext.beginPath();
            visualizerContext.moveTo(start.x, start.y);
            visualizerContext.quadraticCurveTo(controlX, controlY, end.x, end.y);
            visualizerContext.strokeStyle =
                `hsla(${190 + axis * 24 + treble * 48}, 82%, ${56 + bass * 18}%, ${0.3 + mids * 0.32})`;
            visualizerContext.lineWidth = 0.8 + bass * 1.4;
            visualizerContext.stroke();
            edges.push({ start, end, controlX, controlY, axis });
        }
    }

    for (let index = 0; index < 72; index += 1) {
        const edge = edges[index % edges.length];
        const progress = (now * (0.12 + (index % 5) * 0.012) + index * 0.173) % 1;
        const inverse = 1 - progress;
        const x =
            inverse * inverse * edge.start.x +
            2 * inverse * progress * edge.controlX +
            progress * progress * edge.end.x;
        const y =
            inverse * inverse * edge.start.y +
            2 * inverse * progress * edge.controlY +
            progress * progress * edge.end.y;
        visualizerContext.fillStyle = index % 4 === 0
            ? `rgba(255, 132, 92, ${0.22 + treble * 0.42})`
            : `rgba(155, 220, 225, ${0.18 + mids * 0.4})`;
        visualizerContext.beginPath();
        visualizerContext.arc(x, y, 0.7 + treble * 1.4, 0, Math.PI * 2);
        visualizerContext.fill();
    }
}

function drawSolarLattice(width, height, now, bass, mids, treble) {
    const centerX = width * (0.5 + Math.sin(now * 0.17) * 0.018);
    const centerY = height * (0.5 + Math.cos(now * 0.21) * 0.035);
    const coreRadius = Math.min(width, height) * (0.105 + bass * 0.045);
    const loopCount = 18;

    for (let loop = 0; loop < loopCount; loop += 1) {
        const phase = loop / loopCount * Math.PI * 2 + now * (0.12 + loop * 0.003);
        const axisX = Math.cos(phase);
        const axisY = Math.sin(phase);
        const span = coreRadius * (1.35 + (loop % 7) * 0.18);
        const lift = coreRadius * (1.35 + (loop % 5) * 0.25) + mids * 14;
        const points = 52;

        visualizerContext.beginPath();
        for (let point = 0; point <= points; point += 1) {
            const progress = point / points;
            const across = (progress * 2 - 1) * span;
            const arch = Math.sin(progress * Math.PI) * lift;
            const ripple =
                Math.sin(progress * 10 + now * (1.2 + loop * 0.025) + loop) *
                (3 + treble * 10);
            const x =
                centerX + axisX * across - axisY * (arch + ripple) * 0.42;
            const y =
                centerY + axisY * across * 0.48 - axisX * (arch + ripple);
            if (point === 0) visualizerContext.moveTo(x, y);
            else visualizerContext.lineTo(x, y);
        }
        visualizerContext.strokeStyle =
            `hsla(${28 + (loop % 6) * 7 + treble * 14}, 100%, ${62 + treble * 12}%, ${0.42 + mids * 0.35})`;
        visualizerContext.lineWidth = 0.9 + treble * 1.6;
        visualizerContext.stroke();
    }

    const corona = visualizerContext.createRadialGradient(
        centerX,
        centerY,
        coreRadius * 0.18,
        centerX,
        centerY,
        coreRadius * 2.8
    );
    corona.addColorStop(0, "rgba(255, 250, 212, 0.48)");
    corona.addColorStop(0.35, `rgba(255, 168, 50, ${0.24 + bass * 0.16})`);
    corona.addColorStop(1, "rgba(255, 77, 12, 0)");
    visualizerContext.fillStyle = corona;
    visualizerContext.beginPath();
    visualizerContext.arc(centerX, centerY, coreRadius * 2.8, 0, Math.PI * 2);
    visualizerContext.fill();

    const core = visualizerContext.createRadialGradient(
        centerX - coreRadius * 0.24,
        centerY - coreRadius * 0.3,
        coreRadius * 0.04,
        centerX,
        centerY,
        coreRadius
    );
    core.addColorStop(0, "rgba(255, 255, 231, 0.96)");
    core.addColorStop(0.32, "rgba(255, 223, 112, 0.9)");
    core.addColorStop(0.72, "rgba(255, 128, 34, 0.88)");
    core.addColorStop(1, "rgba(220, 49, 12, 0.72)");
    visualizerContext.fillStyle = core;
    visualizerContext.beginPath();
    visualizerContext.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
    visualizerContext.fill();

    for (let flare = 0; flare < 22; flare += 1) {
        const angle = flare / 22 * Math.PI * 2 + now * (0.18 + treble * 0.08);
        const length = coreRadius * (2 + ((flare * 7) % 5) * 0.24 + bass * 0.5);
        const bend = Math.sin(now * 1.4 + flare * 2.1) * (5 + mids * 12);
        const startX = centerX + Math.cos(angle) * coreRadius * 0.78;
        const startY = centerY + Math.sin(angle) * coreRadius * 0.78;
        const endX = centerX + Math.cos(angle) * length;
        const endY = centerY + Math.sin(angle) * length * 0.82;

        visualizerContext.beginPath();
        visualizerContext.moveTo(startX, startY);
        visualizerContext.quadraticCurveTo(
            centerX + Math.cos(angle + 0.28) * length * 0.82 + bend,
            centerY + Math.sin(angle + 0.28) * length * 0.68,
            endX,
            endY
        );
        visualizerContext.strokeStyle =
            `rgba(255, ${150 + flare % 5 * 18}, 62, ${0.3 + treble * 0.35})`;
        visualizerContext.lineWidth = 0.8 + bass * 1.6;
        visualizerContext.stroke();
    }
}

function drawKaleidoBloom(width, height, now, bass, mids, treble) {
    const centerX = width * 0.5;
    const centerY = height * 0.5;
    const symmetry = 8;
    const ringCount = 14;
    const pointsPerRing = symmetry * 4;
    const travel = (now * (0.28 + bass * 0.14)) % 1;
    const rings = [];

    for (let ring = 0; ring < ringCount; ring += 1) {
        const depth = (ring / ringCount + travel) % 1;
        const scale = 0.018 + depth * depth * (1.08 + bass * 0.08);
        const rotation = now * 0.11 + depth * 0.82 + mids * 0.12;
        const radiusX = width * 0.52 * scale;
        const radiusY = height * 0.82 * scale;
        const points = [];

        visualizerContext.beginPath();
        for (let point = 0; point < pointsPerRing; point += 1) {
            const angle = point / pointsPerRing * Math.PI * 2 + rotation;
            const petals =
                1 + Math.cos(angle * symmetry + now * 0.42 + depth * 2.4) *
                    (0.16 + mids * 0.07) +
                Math.sin(angle * symmetry * 2 - now * 0.31) * treble * 0.035;
            const x = centerX + Math.cos(angle) * radiusX * petals;
            const y = centerY + Math.sin(angle) * radiusY * petals;
            points.push({ x, y });
            if (point === 0) visualizerContext.moveTo(x, y);
            else visualizerContext.lineTo(x, y);
        }
        visualizerContext.closePath();
        visualizerContext.strokeStyle =
            `hsla(${(168 + depth * 215 + treble * 48) % 360}, 94%, ${62 + bass * 12}%, ${0.18 + depth * 0.32 + mids * 0.12})`;
        visualizerContext.lineWidth = 0.7 + depth * 1.1 + treble * 0.5;
        visualizerContext.stroke();
        rings.push({ depth, points });
    }

    rings.sort((first, second) => first.depth - second.depth);
    for (let ring = 0; ring < rings.length - 1; ring += 1) {
        const near = rings[ring];
        const far = rings[ring + 1];
        for (let point = 0; point < pointsPerRing; point += 2) {
            const start = near.points[point];
            const end = far.points[(point + 1) % pointsPerRing];
            visualizerContext.beginPath();
            visualizerContext.moveTo(start.x, start.y);
            visualizerContext.lineTo(end.x, end.y);
            visualizerContext.strokeStyle =
                `hsla(${190 + point * 5 + treble * 40}, 100%, 70%, ${0.14 + (near.depth + far.depth) * 0.08 + mids * 0.12})`;
            visualizerContext.lineWidth = 0.65 + treble * 0.45;
            visualizerContext.stroke();
        }
    }

    visualizerContext.save();
    visualizerContext.setLineDash([8, 14]);
    visualizerContext.lineDashOffset = -now * 48;
    for (let spoke = 0; spoke < symmetry * 2; spoke += 1) {
        const baseAngle = spoke / (symmetry * 2) * Math.PI * 2;
        visualizerContext.beginPath();
        for (let step = 0; step <= 24; step += 1) {
            const depth = step / 24;
            const radius = Math.pow(depth, 1.28);
            const angle =
                baseAngle + now * 0.07 + depth * 0.72 +
                Math.sin(depth * 8 - now * 0.38 + spoke) * 0.045;
            const x = centerX + Math.cos(angle) * width * 0.72 * radius;
            const y = centerY + Math.sin(angle) * height * 0.88 * radius;
            if (step === 0) visualizerContext.moveTo(x, y);
            else visualizerContext.lineTo(x, y);
        }
        visualizerContext.strokeStyle =
            `hsla(${178 + spoke * 18 + treble * 40}, 100%, 72%, ${0.12 + mids * 0.12})`;
        visualizerContext.lineWidth = 0.6 + treble * 0.3;
        visualizerContext.stroke();
    }
    visualizerContext.restore();

    const coreGlow = visualizerContext.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        Math.min(width, height) * (0.12 + bass * 0.04)
    );
    coreGlow.addColorStop(0, `rgba(245, 255, 255, ${0.28 + treble * 0.2})`);
    coreGlow.addColorStop(1, "rgba(80, 190, 255, 0)");
    visualizerContext.fillStyle = coreGlow;
    visualizerContext.fillRect(0, 0, width, height);
}

function drawPsychedelicStorm(width, height, now, bass, mids, treble) {
    const centerX = width * 0.5;
    const centerY = height * 0.51;
    const pulse = 0.95 + bass * 0.5 + Math.sin(now * 1.7) * 0.08;
    const flashPhase = now % 4.8;
    const flash = flashPhase < 0.12 ? 1 : flashPhase < 0.2 ? 0.48 : 0;

    visualizerContext.save();
    visualizerContext.globalCompositeOperation = "source-over";
    visualizerContext.fillStyle = "#080713";
    visualizerContext.fillRect(0, 0, width, height);

    const nebula = visualizerContext.createRadialGradient(
        centerX, centerY, 2, centerX, centerY, width * 0.68
    );
    nebula.addColorStop(0, "rgba(48, 17, 82, 0.94)");
    nebula.addColorStop(0.42, "rgba(38, 12, 68, 0.84)");
    nebula.addColorStop(1, "rgba(7, 8, 25, 0.98)");
    visualizerContext.fillStyle = nebula;
    visualizerContext.fillRect(0, 0, width, height);
    visualizerContext.globalCompositeOperation = "lighter";
    drawZStormTunnel(width, height, now, bass, treble);

    const stormCenters = [
        [0.1, 0.22], [0.22, 0.73], [0.33, 0.18],
        [0.08, 0.82], [0.78, 0.2], [0.9, 0.72],
        [0.68, 0.82], [0.92, 0.28], [0.16, 0.48]
    ];
    const stormFlow = (now * (0.17 + bass * 0.2)) % 1;
    stormCenters.forEach(([xRatio, yRatio], cloud) => {
        const depth = (cloud / stormCenters.length + stormFlow) % 1;
        const cloudScale = 0.4 + depth * 1.12;
        const fade = Math.min(1, depth * 6, (1 - depth) * 5);
        const cloudX = centerX + (width * xRatio - centerX) * cloudScale;
        const cloudY = centerY + (height * yRatio - centerY) * cloudScale +
            Math.sin(now * 0.13 + cloud) * height * 0.018;
        for (let layer = 0; layer < 5; layer += 1) {
            visualizerContext.beginPath();
            for (let step = 0; step <= 84; step += 1) {
                const angle = step / 84 * Math.PI * 2;
                const turbulence =
                    Math.sin(angle * 3 + now * 0.38 + cloud) * 0.22 +
                    Math.sin(angle * 7 - now * 0.52 + layer) * 0.08 +
                    Math.cos(angle * 11 + cloud * 2) * 0.04;
                const radius = 0.55 + layer * 0.14 + turbulence + bass * 0.14;
                const x = cloudX + Math.cos(angle + now * 0.045) * width * 0.095 * radius * cloudScale;
                const y = cloudY + Math.sin(angle + now * 0.045) * height * 0.29 * radius * cloudScale;
                if (step === 0) visualizerContext.moveTo(x, y);
                else visualizerContext.lineTo(x, y);
            }
            const hue = (cloud % 2 ? 174 : 312) + layer * 27 + Math.sin(now * 0.2 + cloud) * 22;
            visualizerContext.strokeStyle =
                `hsla(${hue + depth * 78}, 100%, ${60 + layer % 2 * 12}%, ${(0.22 + mids * 0.22) * fade})`;
            visualizerContext.lineWidth = 0.8 + (layer % 3) * 0.35;
            visualizerContext.stroke();
        }
    });

    for (let side = -1; side <= 1; side += 2) {
        for (let cloud = 0; cloud < 5; cloud += 1) {
            const cloudX = width * (side < 0 ? 0.08 + cloud * 0.065 : 0.92 - cloud * 0.065);
            const cloudY = height * (0.2 + (cloud % 3) * 0.3 + Math.sin(now * 0.18 + cloud) * 0.025);
            const cloudRadius = width * (0.12 + (cloud % 2) * 0.035);
            const glow = visualizerContext.createRadialGradient(cloudX, cloudY, 1, cloudX, cloudY, cloudRadius);
            const hue = (side < 0 ? 330 : 178) + cloud * 37 + Math.sin(now * 0.15 + cloud) * 24;
            glow.addColorStop(0, `hsla(${hue}, 100%, 55%, 0.24)`);
            glow.addColorStop(0.38, `hsla(${hue + 36}, 100%, 50%, 0.12)`);
            glow.addColorStop(1, `hsla(${hue}, 100%, 50%, 0)`);
            visualizerContext.fillStyle = glow;
            visualizerContext.beginPath();
            visualizerContext.ellipse(cloudX, cloudY, cloudRadius, height * 0.22, 0, 0, Math.PI * 2);
            visualizerContext.fill();
        }

        for (let strand = 0; strand < 8; strand += 1) {
            visualizerContext.beginPath();
            for (let step = 0; step <= 72; step += 1) {
                const t = step / 72;
                const x = centerX + side * (4 + t * width * 0.72);
                const wave = Math.sin(t * 15 + now * 0.34 + strand * 0.52) * height * (0.12 + t * 0.08);
                const ripple = Math.sin(t * 39 - now * 0.7 + strand) * height * 0.018;
                const y = centerY + wave + ripple + (strand - 3.5) * height * 0.018;
                if (step === 0) visualizerContext.moveTo(x, y);
                else visualizerContext.lineTo(x, y);
            }
            visualizerContext.strokeStyle =
                `hsla(${278 + strand * 17 + side * 8}, 100%, ${60 + strand % 3 * 8}%, ${0.25 + mids * 0.3})`;
            visualizerContext.lineWidth = 1 + (7 - strand) * 0.38 + treble;
            visualizerContext.stroke();
        }

        const swirlX = width * (side < 0 ? 0.17 : 0.83);
        const swirlY = height * (0.5 + side * 0.05);
        for (let layer = 0; layer < 4; layer += 1) {
            visualizerContext.beginPath();
            for (let step = 0; step <= 100; step += 1) {
                const t = step / 100;
                const angle = t * Math.PI * 5 + now * (side * 0.16 + 0.12) + layer;
                const radius = 3 + t * (height * (0.1 + layer * 0.05));
                const x = swirlX + Math.cos(angle) * radius * 1.7;
                const y = swirlY + Math.sin(angle) * radius * 0.72;
                if (step === 0) visualizerContext.moveTo(x, y);
                else visualizerContext.lineTo(x, y);
            }
            visualizerContext.strokeStyle =
                `hsla(${(side < 0 ? 18 : 184) + layer * 28 + treble * 25}, 100%, 65%, ${0.3 + mids * 0.25})`;
            visualizerContext.lineWidth = 1 + layer * 0.25;
            visualizerContext.stroke();
        }
    }

    const drawLightning = (side, seed, alpha) => {
        const startX = side < 0 ? width * 0.04 : width * 0.96;
        const startY = height * (0.08 + seed * 0.16);
        const endX = centerX + side * width * (0.2 + seed * 0.08);
        const endY = height * (0.82 - seed * 0.14);
        const segments = 14;
        const points = [];
        for (let step = 0; step <= segments; step += 1) {
            const t = step / segments;
            const jitter = step === 0 || step === segments
                ? 0
                : Math.sin(step * 91.7 + seed * 42.3) * width * 0.035;
            points.push({
                x: startX + (endX - startX) * t + jitter,
                y: startY + (endY - startY) * t
            });
        }
        visualizerContext.beginPath();
        points.forEach((point, index) => {
            if (index === 0) visualizerContext.moveTo(point.x, point.y);
            else visualizerContext.lineTo(point.x, point.y);
        });
        visualizerContext.strokeStyle = `rgba(78, 232, 255, ${alpha * 0.35})`;
        visualizerContext.lineWidth = 4;
        visualizerContext.shadowBlur = 12 + flash * 12;
        visualizerContext.shadowColor = "#62eaff";
        visualizerContext.stroke();
        visualizerContext.strokeStyle = `rgba(225, 246, 255, ${alpha})`;
        visualizerContext.lineWidth = 1 + flash * 0.8;
        visualizerContext.stroke();
        visualizerContext.shadowBlur = 0;

        const branch = points[7];
        visualizerContext.beginPath();
        visualizerContext.moveTo(branch.x, branch.y);
        visualizerContext.lineTo(branch.x + side * width * 0.07, branch.y - height * 0.12);
        visualizerContext.lineTo(branch.x + side * width * 0.1, branch.y - height * 0.1);
        visualizerContext.strokeStyle = `rgba(191, 113, 255, ${alpha * 0.8})`;
        visualizerContext.lineWidth = 0.8;
        visualizerContext.stroke();
    };

    drawLightning(-1, 0.28, 0.48 + flash * 0.52);
    drawLightning(1, 0.62, 0.44 + flash * 0.56);

    const rotateProject = (x, y, z, angle) => {
        const cosZ = Math.cos(angle);
        const sinZ = Math.sin(angle);
        const rotatedX = x * cosZ - y * sinZ;
        const rotatedY = x * sinZ + y * cosZ;
        const tilt = 0.48 + Math.sin(now * 0.22) * 0.08;
        const projectedY = rotatedY * Math.cos(tilt) - z * Math.sin(tilt);
        const depth = 3.8 + rotatedY * Math.sin(tilt) + z * Math.cos(tilt);
        const scale = Math.min(height * 0.48, width * 0.2) * pulse / depth;
        return { x: centerX + rotatedX * scale, y: centerY + projectedY * scale };
    };
    const cubeVertices = [];
    for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
            for (const z of [-1, 1]) cubeVertices.push({ x, y, z });
        }
    }

    for (let shell = 0; shell < 3; shell += 1) {
        const angle = now * (0.12 + shell * 0.035) * (shell % 2 ? -1 : 1);
        const scale = 1 + shell * 0.34;
        const points = cubeVertices.map(({ x, y, z }) =>
            rotateProject(x * scale, y * scale, z * scale, angle)
        );
        for (let first = 0; first < cubeVertices.length; first += 1) {
            for (let second = first + 1; second < cubeVertices.length; second += 1) {
                const a = cubeVertices[first];
                const b = cubeVertices[second];
                if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) !== 2) continue;
                visualizerContext.beginPath();
                visualizerContext.moveTo(points[first].x, points[first].y);
                visualizerContext.lineTo(points[second].x, points[second].y);
                visualizerContext.strokeStyle =
                    `hsla(${178 + shell * 42 + (first + second) * 5}, 100%, 72%, ${0.48 - shell * 0.1})`;
                visualizerContext.lineWidth = shell === 0 ? 1.5 : 0.9;
                visualizerContext.stroke();
            }
        }
    }

    const radius = Math.min(height * 0.33, width * 0.13) * pulse;
    for (let ring = 0; ring < 3; ring += 1) {
        visualizerContext.beginPath();
        for (let point = 0; point <= 6; point += 1) {
            const angle = point / 6 * Math.PI * 2 + now * (ring % 2 ? -0.12 : 0.12);
            const x = centerX + Math.cos(angle) * radius * (1 + ring * 0.18);
            const y = centerY + Math.sin(angle) * radius * (0.62 + ring * 0.12);
            if (point === 0) visualizerContext.moveTo(x, y);
            else visualizerContext.lineTo(x, y);
        }
        visualizerContext.strokeStyle = `hsla(${42 + ring * 112}, 100%, 78%, ${0.38 - ring * 0.07})`;
        visualizerContext.lineWidth = 0.7;
        visualizerContext.stroke();
    }

    visualizerContext.beginPath();
    visualizerContext.arc(centerX, centerY, 2 + treble * 2 + flash * 2, 0, Math.PI * 2);
    visualizerContext.fillStyle = `rgba(255, 255, 225, ${0.7 + flash * 0.3})`;
    visualizerContext.fill();
    visualizerContext.restore();
}

function drawZStormTunnel(width, height, now, bass, treble) {
    const centerX = width * 0.5;
    const centerY = height * 0.51;
    const travel = (now * (0.22 + bass * 0.24)) % 1;
    const spokes = 16;

    visualizerContext.save();
    visualizerContext.globalCompositeOperation = "lighter";
    visualizerContext.setLineDash([7, 13]);
    visualizerContext.lineDashOffset = -now * 32;
    for (let spoke = 0; spoke < spokes; spoke += 1) {
        const angle = spoke / spokes * Math.PI * 2 + now * 0.035;
        visualizerContext.beginPath();
        visualizerContext.moveTo(centerX, centerY);
        visualizerContext.lineTo(
            centerX + Math.cos(angle) * width * 0.78,
            centerY + Math.sin(angle) * height * 0.82
        );
        visualizerContext.strokeStyle = `hsla(${184 + spoke * 17}, 100%, 70%, 0.32)`;
        visualizerContext.lineWidth = 0.7 + treble * 0.5;
        visualizerContext.stroke();
    }
    visualizerContext.setLineDash([]);

    const ringCount = 12;
    for (let ring = 0; ring < ringCount; ring += 1) {
        const depth = (ring / ringCount + travel) % 1;
        const depthSquared = depth * depth;
        const radiusX = width * (0.018 + depthSquared * 0.57);
        const radiusY = height * (0.025 + depthSquared * 0.72);
        const rotation = now * 0.07 + depth * 0.9;
        const vertices = [];

        visualizerContext.beginPath();
        for (let vertex = 0; vertex <= 8; vertex += 1) {
            const angle = vertex / 8 * Math.PI * 2 + rotation;
            const radius = vertex % 2 === 0 ? 1 : 0.9;
            const point = {
                x: centerX + Math.cos(angle) * radiusX * radius,
                y: centerY + Math.sin(angle) * radiusY * radius
            };
            if (vertex < 8) vertices.push(point);
            if (vertex === 0) visualizerContext.moveTo(point.x, point.y);
            else visualizerContext.lineTo(point.x, point.y);
        }
        visualizerContext.closePath();
        visualizerContext.strokeStyle =
            `hsla(${182 + depth * 145 + Math.sin(now + ring) * 18}, 100%, 72%, ${0.22 + depth * 0.36})`;
        visualizerContext.lineWidth = 0.65 + depth * 1.05 + treble * 0.4;
        visualizerContext.stroke();

        visualizerContext.beginPath();
        for (let vertex = 0; vertex < vertices.length; vertex += 1) {
            const opposite = (vertex + 4) % vertices.length;
            visualizerContext.moveTo(vertices[vertex].x, vertices[vertex].y);
            visualizerContext.lineTo(vertices[opposite].x, vertices[opposite].y);
        }
        visualizerContext.strokeStyle = `rgba(218, 112, 255, ${0.08 + depth * 0.19})`;
        visualizerContext.lineWidth = 0.55;
        visualizerContext.stroke();
    }
    visualizerContext.restore();
}

["dragenter", "dragover"].forEach((eventName) => {
    document.body.addEventListener(eventName, (event) => {
        event.preventDefault();
        document.body.classList.add("is-dragging");
    });
});

["dragleave", "drop"].forEach((eventName) => {
    document.body.addEventListener(eventName, (event) => {
        event.preventDefault();
        document.body.classList.remove("is-dragging");
    });
});

document.body.addEventListener("drop", (event) => {
    if (event.dataTransfer?.files) addFiles(event.dataTransfer.files);
});

audio.volume = Number(volume.value);
initProjectM();
drawVisualizer();

window.addEventListener("beforeunload", () => {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    library.forEach((track) => URL.revokeObjectURL(track.url));
});