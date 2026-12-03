/**
 * Typing Indicator+- for SillyTavern
 * 
 * An enhanced typing indicator extension with multiple visual styles,
 * sound effects, and customization options.
 * 
 * @license AGPL-3.0
 * @copyright Original work Copyright (C) Cohee1207
 * @copyright Modified work Copyright (C) Loggo
 * @copyright Modified work Copyright (C) 2026 CH
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 * 
 * CREDITS:
 * - Original extension created by Cohee1207
 *   GitHub: https://github.com/Cohee1207
 *   Original repo: https://github.com/SillyTavern/Extension-TypingIndicator
 * 
 * - Enhanced version (Typing Indicator+) by Loggo
 *   Modifications: Added 7 visual styles, 4 animation themes, avatar support,
 *                  sound effects, mobile optimization, user typing indicator, etc.
 *
 * - Typing Indicator+- by CH (forked from Typing Indicator+ v4.0.0 on 2026-12-03)
 *   Repo: https://github.com/st-chd/TypingIndicatorPlusMinus
 *   Modifications: see README.md (Changelog)
 *
 * This is a fork of the original extension with additional features.
 * All credit for the original concept and base implementation goes to Cohee1207.
 */

import {
    name1,
    name2,
    user_avatar,
    chat,
    eventSource,
    event_types,
    saveSettingsDebounced,
    characters,
    this_chid,
    getRequestHeaders,
} from '../../../../script.js';
import { selected_group } from '../../../group-chats.js';
import { extension_settings } from '../../../extensions.js';
import { callGenericPopup, POPUP_TYPE, POPUP_RESULT } from '../../../popup.js';

const MODULE = 'typing_indicator_plus_minus';
const OLD_MODULE = 'typing_indicator_plus'; // key used before the rename

/**
 * @typedef {Object} TypingIndicatorSettings
 * @property {boolean} enabled
 * @property {string} style
 * @property {string} customText
 * @property {boolean} showAvatar
 * @property {string} position
 * @property {string} animationTheme
 * @property {boolean} soundEnabled
 * @property {number} soundVolume
 * @property {boolean} simulatePauses
 * @property {number} pauseChance
 */

const defaultSettings = {
    // General
    enabled: true,
    showPreview: true,
    style: 'discord',
    bubbleBare: true,
    position: 'inline',
    animationTheme: 'smooth',
    mobileMode: true,

    // Character Indicator
    customText: '{{char}} 입력 중...',
    customThinkingText: '{{char}} 생각 중...',
    thinkingIcon: '🧠',
    showAvatar: true,

    // User Indicator  
    userTypingEnabled: false,
    userCustomText: '{{user}} 입력 중...',
    showUserAvatar: true,
    userSoundEnabled: false,
    userSoundTheme: 'ios',

    // Sound
    soundEnabled: false,
    soundVolume: 0.3,
    customSoundFile: null,      // Old: base64 data URL (moved to user/files on load)
    customSoundPath: null,      // e.g. /user/files/typing-indicator-sound-123.mp3
    userCustomSoundFile: null,  // Base64 data URL for user typing custom sound
    userDeleteSoundEnabled: true,  // Play different sound on backspace
    customDeleteSoundFile: null,   // Custom deletion sound upload

    // Animation
    simulatePauses: false,
    pauseChance: 0.5,

    // Timeouts
    userTypingTimeoutMs: 600,

    // v3.0.0 Features
    soundTheme: 'ios',
    showThinking: true,  // Experimental thinking detection
    groupChatSupport: false,
    dynamicRhythm: false,      // More varied sound timing
    soundOnStreamStart: false, // Wait for streaming to start before playing sounds
    fallbackToSynthesized: true,  // Fall back to synthesized sounds if no audio files

    // Glow settings
    glowEnabled: true,
    shadowEnabled: true,
    borderEnabled: false,
    borderWidth: 1,
    borderStyle: 'solid',
    charBorderColor: '#b1bdc4',
    userBorderColor: '#b1bdc4',
    bgEnabled: false,
    charBgColor: '#ffffff',
    userBgColor: '#ffffff',
    textColorEnabled: false,
    charTextColor: '#384650',
    userTextColor: '#384650',
    glowGradient: false,
    glowColor: '#738adb',
    glowColor2: '#a855f7',
    userGlowColor: '#5cb85c',
    userGlowColor2: '#22c55e',
    userRightAlign: false, // New feature: align user indicator to right

    // Name color settings
    nameGradient: false,
    charNameColor: '#738adb',
    charNameColor2: '#a855f7',
    userNameColor: '#5cb85c',
    userNameColor2: '#22c55e',
};

// Audio context for generating click sounds
let audioCtx = null;

/**
 * Initialize audio context (must be called after user interaction)
 */
function initAudioContext() {
    if (!audioCtx) {
        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.warn('Web Audio API not supported');
        }
    }
    return audioCtx;
}

let pauseTimeout = null;
let soundInterval = null;
let isIndicatorVisible = false;
let isCharThinking = false;
let typingCharacters = new Set(); // For Group Chat support
let thinkingObserver = null;      // MutationObserver for thinking icon
let soundsPendingStream = false;  // Flag for streaming-aware sounds

// Audio file caching
let audioCache = {
    osu: [],    // Array of Audio objects for random variation
    ios: [],    // Array of Audio objects for random variation
    // Key-specific sounds (Osu theme)
    osuDelete: null,  // Backspace/Delete key
    osuEnter: null,   // Enter key
    // Key-specific sounds (iOS theme)
    iosDelete: null,  // Backspace/Delete key
    // Legacy/custom
    delete: [],        // Fallback deletion sounds
    custom: null,      // Custom uploaded sound
    userCustom: null,  // User typing custom sound
    deleteCustom: null // Custom deletion sound
};

/**
 * Load bundled sound file
 * @param {string} filename Sound file name (e.g., 'osu-1.mp3')
 * @returns {Promise<Audio>} Audio element
 */
async function loadBundledSound(filename) {
    return new Promise((resolve, reject) => {
        // Create URL relative to this script's location
        const soundUrl = new URL(`./sounds/${filename}`, import.meta.url).href;
        const audio = new Audio(soundUrl);
        audio.addEventListener('canplaythrough', () => resolve(audio), { once: true });
        audio.addEventListener('error', (e) => {
            console.warn(`[TIP+-] Failed to load bundled sound: ${soundUrl}`, e);
            reject(e);
        }, { once: true });
        audio.load();
    });
}

/**
 * Load custom sound from base64 data URL
 * @param {string} dataUrl Base64 data URL
 * @returns {Audio} Audio element
 */
/**
 * Writes a sound (data URL) to user/files and returns its served path.
 * @param {string} dataUrl
 * @param {string} [fileName] original file name, for the extension
 * @returns {Promise<string>}
 */
async function saveCustomSoundFile(dataUrl, fileName = '') {
    const fromName = /\.([a-z0-9]{2,4})$/i.exec(fileName)?.[1];
    const mime = /^data:audio\/([a-z0-9.+-]+)/i.exec(dataUrl)?.[1] || 'mpeg';
    const fromMime = ({ mpeg: 'mp3', 'x-wav': 'wav', wave: 'wav', 'x-m4a': 'm4a', mp4: 'm4a' })[mime] || mime.replace(/[^a-z0-9]/gi, '');
    const ext = (fromName || fromMime || 'mp3').toLowerCase();

    const response = await fetch('/api/files/upload', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({
            name: `typing-indicator-sound-${Date.now()}.${ext}`,
            data: dataUrl.slice(dataUrl.indexOf(',') + 1),
        }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { path } = await response.json();
    return path;
}

/**
 * @param {string|null} path served path in user/files, e.g. from saveCustomSoundFile
 */
async function deleteUserFile(path) {
    if (!path) return;
    try {
        await fetch('/api/files/delete', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ path }),
        });
    } catch (error) {
        console.warn('[TIP+-] Could not delete a file in user/files', error);
    }
}

function loadCustomSound(dataUrl) {
    if (!dataUrl) return null;
    try {
        const audio = new Audio(dataUrl);
        audio.load();
        return audio;
    } catch (e) {
        console.warn('[TIP+-] Failed to load custom sound', e);
        return null;
    }
}

/**
 * Initialize audio files (bundled sounds)
 */
async function initAudioFiles() {
    const settings = getSettings();

    // Try loading bundled Osu sounds (1-4.mp3)
    for (let i = 1; i <= 4; i++) {
        try {
            const audio = await loadBundledSound(`osu-${i}.mp3`);
            audioCache.osu.push(audio);
        } catch (e) {
            // Silently fail - will use synthesized sounds as fallback
        }
    }

    // Try loading bundled iOS sounds (1-2.mp3)
    for (let i = 1; i <= 2; i++) {
        try {
            const audio = await loadBundledSound(`ios-${i}.mp3`);
            audioCache.ios.push(audio);
        } catch (e) {
            // Silently fail - will use synthesized sounds as fallback
        }
    }

    // Load Osu key-specific sounds
    try { audioCache.osuDelete = await loadBundledSound('osu-delete.mp3'); } catch (e) { }
    try { audioCache.osuEnter = await loadBundledSound('osu-enter.mp3'); } catch (e) { }

    // Load iOS key-specific sounds
    try { audioCache.iosDelete = await loadBundledSound('ios-delete-1.mp3'); } catch (e) { }

    // Load custom sounds if set (an old data URL is moved to user/files first)
    if (settings.customSoundFile && !settings.customSoundPath) {
        try {
            settings.customSoundPath = await saveCustomSoundFile(settings.customSoundFile);
            settings.customSoundFile = null;
            saveSettingsDebounced();
        } catch (error) {
            console.warn('[TIP+-] Could not move the custom sound to user/files', error);
        }
    }
    if (settings.customSoundPath) {
        audioCache.custom = loadCustomSound(settings.customSoundPath);
    } else if (settings.customSoundFile) {
        audioCache.custom = loadCustomSound(settings.customSoundFile);
    }
    if (settings.userCustomSoundFile) {
        audioCache.userCustom = loadCustomSound(settings.userCustomSoundFile);
    }
    if (settings.customDeleteSoundFile) {
        audioCache.deleteCustom = loadCustomSound(settings.customDeleteSoundFile);
    }

    console.log(`[TIP+-] Audio initialized: ${audioCache.osu.length} Osu, ${audioCache.ios.length} iOS, Osu-specific: ${audioCache.osuDelete ? 'del' : '-'}/${audioCache.osuEnter ? 'enter' : '-'}`);
}

/**
 * Play audio file with volume control
 * @param {Audio} audio Audio element to play
 * @param {number} volume Volume level (0-1)
 */
function playAudioFile(audio, volume) {
    if (!audio) return false;

    try {
        // Clone audio for concurrent playback support
        const clone = audio.cloneNode();
        clone.volume = Math.min(1, Math.max(0, volume));
        // Silently catch autoplay policy errors - browser may block until user interaction
        clone.play().catch(() => { });
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * Get random element from array
 */
function getRandomElement(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Get the settings for this extension.
 * @returns {TypingIndicatorSettings} Settings object
 */
function getSettings() {
    // After onClean: hand out defaults without writing the key back
    if (isCleaning) {
        return structuredClone(defaultSettings);
    }

    // Settings used to live under the original extension's key: move them once
    if (extension_settings[MODULE] === undefined && extension_settings[OLD_MODULE] !== undefined) {
        extension_settings[MODULE] = extension_settings[OLD_MODULE];
        delete extension_settings[OLD_MODULE];
        saveSettingsDebounced();
    }

    if (extension_settings[MODULE] === undefined) {
        extension_settings[MODULE] = structuredClone(defaultSettings);
    }

    for (const key in defaultSettings) {
        if (extension_settings[MODULE][key] === undefined) {
            extension_settings[MODULE][key] = defaultSettings[key];
        }
    }

    return extension_settings[MODULE];
}

let isCleaning = false;

/**
 * Manifest 'clean' hook (Extensions → Clean extension data, or Delete with cleanup).
 * Removes only this extension's data: its settings key and its files in user/files.
 * ST saves settings and reloads the page afterwards.
 */
export async function onClean() {
    isCleaning = true;
    clearTimeout(customTextsSaveTimer); // a pending save would bring the texts file back

    const soundPath = extension_settings[MODULE]?.customSoundPath;
    await Promise.all([
        deleteUserFile(`/user/files/${TEXTS_FILE}`),
        deleteUserFile(soundPath),
    ]);

    delete extension_settings[MODULE];
}

/**
 * Check if an avatar URL is SillyTavern's default bot avatar (should be excluded)
 * @param {string} src Avatar source URL
 * @returns {boolean} True if it's a valid character avatar
 */
function isValidCharacterAvatar(src) {
    if (!src) return false;

    // Exclude user avatars
    if (src.includes('User Avatars') || src.includes('user_avatar')) return false;

    // Exclude SillyTavern's default bot avatars
    // Common default avatar patterns in SillyTavern
    if (src.includes('/img/ai4.png') ||
        src.includes('default_bot.png') ||
        src.includes('bot_avatar.png') ||
        src.includes('default-user.png') ||
        src.includes('img/ai') ||  // Default AI avatars
        src.endsWith('ai4.png') ||
        src.endsWith('ai1.png') ||
        src.endsWith('ai2.png') ||
        src.endsWith('ai3.png')) {
        return false;
    }

    return true;
}

/**
 * Get the character avatar URL - comprehensive selector approach
 * @returns {string} Avatar URL or empty string
 */
function getCharacterAvatar() {
    // Method 1: Character avatar preview (MOST RELIABLE - always reflects current character)
    const avatarPreview = document.querySelector('#avatar_load_preview');
    if (avatarPreview && avatarPreview.src && isValidCharacterAvatar(avatarPreview.src)) {
        console.log('[TIP+-] Avatar found from avatar_load_preview:', avatarPreview.src);
        return avatarPreview.src;
    }

    // Method 2: Get from the most recent CHARACTER message (not user)
    // SillyTavern marks character messages with is_user="false"
    const charMsgs = document.querySelectorAll('#chat .mes[is_user="false"] .avatar img');
    if (charMsgs.length > 0) {
        const lastCharAvatar = charMsgs[charMsgs.length - 1];
        if (lastCharAvatar && isValidCharacterAvatar(lastCharAvatar.src)) {
            console.log('[TIP+-] Avatar found from last character message:', lastCharAvatar.src);
            return lastCharAvatar.src;
        }
    }

    // Method 3: Get avatar from last message block (more generic)
    const lastMesBlock = document.querySelector('#chat .mes:last-child[is_user="false"]');
    if (lastMesBlock) {
        const avatarImg = lastMesBlock.querySelector('.avatar img, img.avatar');
        if (avatarImg && isValidCharacterAvatar(avatarImg.src)) {
            console.log('[TIP+-] Avatar found from last message block:', avatarImg.src);
            return avatarImg.src;
        }
    }

    // Method 4: Try getting from character info panel on the right
    const rightPanelAvatar = document.querySelector('#rm_print_characters_block .avatar img');
    if (rightPanelAvatar && isValidCharacterAvatar(rightPanelAvatar.src)) {
        console.log('[TIP+-] Avatar found from right panel:', rightPanelAvatar.src);
        return rightPanelAvatar.src;
    }

    // Method 5: Selected character in character list
    const selectedChar = document.querySelector('.character_select.selected .avatar img');
    if (selectedChar && isValidCharacterAvatar(selectedChar.src)) {
        console.log('[TIP+-] Avatar found from selected character:', selectedChar.src);
        return selectedChar.src;
    }

    // Method 6: Character popup header
    const characterPopup = document.querySelector('#character_popup .avatar img');
    if (characterPopup && isValidCharacterAvatar(characterPopup.src)) {
        console.log('[TIP+-] Avatar found from character popup:', characterPopup.src);
        return characterPopup.src;
    }

    // Method 7: Expression/sprite image as last resort
    const expression = document.querySelector('#expression-image');
    if (expression && expression.src && expression.style.display !== 'none' && isValidCharacterAvatar(expression.src)) {
        console.log('[TIP+-] Avatar found from expression image:', expression.src);
        return expression.src;
    }

    console.warn('[TIP+-] No valid character avatar found - will use fallback placeholder');
    return '';
}

/**
 * Play typing sound effect - prefers audio files over synthesized sounds
 * @param {number} volume Volume level (0-1)
 * @param {string} theme Sound theme
 * @param {boolean} isUser Whether this is for user typing (uses different custom sound)
 * @param {string|null} key The key that was pressed (for key-specific sounds)
 */
function playTypingSound(volume, theme = 'ios', isUser = false, key = null) {
    const settings = getSettings();

    // Detect special keys
    const isDelete = key === 'Backspace' || key === 'Delete';
    const isEnter = key === 'Enter';

    // Priority 1: Custom deletion sound (if deleting)
    if (isDelete && audioCache.deleteCustom) {
        if (playAudioFile(audioCache.deleteCustom, volume)) {
            return;
        }
    }

    // Priority 2: Theme-specific key sounds
    if (theme === 'osu') {
        if (isDelete && audioCache.osuDelete && playAudioFile(audioCache.osuDelete, volume)) return;
        if (isEnter && audioCache.osuEnter && playAudioFile(audioCache.osuEnter, volume)) return;
    } else if (theme === 'ios') {
        if (isDelete && audioCache.iosDelete && playAudioFile(audioCache.iosDelete, volume)) return;
    }

    // Priority 3: Custom uploaded sound
    const customSound = isUser ? audioCache.userCustom : audioCache.custom;
    if (customSound) {
        if (playAudioFile(customSound, volume)) {
            return; // Successfully played custom sound
        }
    }

    // Priority 4: Bundled audio files (with random variation for osu/ios)
    if (theme === 'osu' && audioCache.osu.length > 0) {
        const sound = getRandomElement(audioCache.osu);
        if (playAudioFile(sound, volume)) {
            return; // Successfully played bundled Osu sound
        }
    } else if (theme === 'ios' && audioCache.ios.length > 0) {
        const sound = getRandomElement(audioCache.ios);
        if (playAudioFile(sound, volume)) {
            return; // Successfully played bundled iOS sound
        }
    }

    // Priority 5: Fall back to synthesized sounds (Web Audio API) - if enabled
    if (settings.fallbackToSynthesized !== false) {
        playSynthesizedSound(volume, theme);
    }
}

/**
 * Play synthesized sound using Web Audio API (fallback)
 * @param {number} volume Volume level (0-1)
 * @param {string} theme Sound theme
 */
function playSynthesizedSound(volume, theme) {
    try {
        const ctx = initAudioContext();
        if (!ctx) return;

        if (ctx.state === 'suspended') {
            ctx.resume();
        }

        const now = ctx.currentTime;
        const vol = Math.min(1, Math.max(0, volume)) * 0.25;

        switch (theme) {
            case 'mechanical': {
                // Low thud
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.type = 'triangle';
                osc1.frequency.setValueAtTime(100 + Math.random() * 20, now);
                osc1.frequency.exponentialRampToValueAtTime(40, now + 0.08);
                gain1.gain.setValueAtTime(vol * 0.8, now);
                gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.start(now);
                osc1.stop(now + 0.1);

                // Metallic click
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.type = 'square';
                osc2.frequency.setValueAtTime(2500 + Math.random() * 500, now);
                gain2.gain.setValueAtTime(vol * 0.15, now);
                gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
                osc2.connect(gain2);
                gain2.connect(ctx.destination);
                osc2.start(now);
                osc2.stop(now + 0.02);
                break;
            }
            case 'retro': {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'square';
                osc.frequency.setValueAtTime(800 + Math.random() * 100, now);
                osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);
                gain.gain.setValueAtTime(vol * 0.4, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 0.06);
                break;
            }
            case 'soft': {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(400 + Math.random() * 50, now);
                gain.gain.setValueAtTime(vol * 0.5, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 0.04);
                break;
            }
            case 'osu': {
                // Osu! hit circle style - punchy, crisp click
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(1000 + Math.random() * 50, now);
                osc1.frequency.exponentialRampToValueAtTime(600, now + 0.02);
                gain1.gain.setValueAtTime(vol * 1.2, now);
                gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.start(now);
                osc1.stop(now + 0.035);

                // Higher frequency overlay for crisp "click"
                const osc2 = ctx.createOscillator();
                const gain2 = ctx.createGain();
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(2200 + Math.random() * 100, now);
                gain2.gain.setValueAtTime(vol * 0.4, now);
                gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
                osc2.connect(gain2);
                gain2.connect(ctx.destination);
                osc2.start(now);
                osc2.stop(now + 0.02);
                break;
            }
            case 'ios':
            default: {
                // Original iOS style tick
                const osc1 = ctx.createOscillator();
                const gain1 = ctx.createGain();
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(1300 + Math.random() * 100, now);
                osc1.frequency.exponentialRampToValueAtTime(400, now + 0.025);
                gain1.gain.setValueAtTime(vol, now);
                gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
                osc1.connect(gain1);
                gain1.connect(ctx.destination);
                osc1.start(now);
                osc1.stop(now + 0.04);

                const bufferSize = ctx.sampleRate * 0.01;
                const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
                const noiseData = noiseBuffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) {
                    noiseData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.2));
                }
                const noiseSource = ctx.createBufferSource();
                const noiseGain = ctx.createGain();
                noiseSource.buffer = noiseBuffer;
                noiseGain.gain.setValueAtTime(vol * 0.1, now);
                noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.01);
                noiseSource.connect(noiseGain);
                noiseGain.connect(ctx.destination);
                noiseSource.start(now);
                break;
            }
        }
    } catch (e) {
        console.warn('Sound playback failed', e);
    }
}

/**
 * Generate the dots animation SVG based on theme
 * @param {string} theme Animation theme
 * @param {string} style Visual style
 * @returns {string} SVG HTML
 */
function generateDotsAnimation(theme, style) {
    const animations = {
        smooth: {
            keyframes: `
                @keyframes smoothFade {
                    0%, 100% { opacity: 0.2; transform: scale(1); }
                    50% { opacity: 1; transform: scale(1.1); }
                }
            `,
            timing: 'cubic-bezier(0.4, 0, 0.6, 1)',
            duration: '1.4s',
        },
        playful: {
            keyframes: `
                @keyframes playfulBounce {
                    0%, 100% { transform: translateY(0) scale(1); }
                    50% { transform: translateY(-6px) scale(1.15); }
                }
            `,
            timing: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
            duration: '0.7s',
        },
        minimal: {
            keyframes: `
                @keyframes minimalFade {
                    0%, 100% { opacity: 0.3; }
                    50% { opacity: 0.9; }
                }
            `,
            timing: 'ease-in-out',
            duration: '1.8s',
        },
        wave: {
            keyframes: `
                @keyframes waveDot {
                    0%, 100% { transform: translateY(0); }
                    25% { transform: translateY(-5px); }
                    75% { transform: translateY(2px); }
                }
            `,
            timing: 'ease-in-out',
            duration: '1s',
        },
    };

    const anim = animations[theme] || animations.smooth;
    const animName = theme === 'playful' ? 'playfulBounce' :
        theme === 'minimal' ? 'minimalFade' :
            theme === 'wave' ? 'waveDot' : 'smoothFade';

    // SVG dots for most styles
    return `
        <span class="typing-dots-container">
            <svg xmlns="http://www.w3.org/2000/svg" width="32" height="16" viewBox="0 0 32 16" style="overflow:visible;">
                <style>
                    ${anim.keyframes}
                    .typing-dot-1 { animation: ${animName} ${anim.duration} ${anim.timing} 0s infinite; }
                    .typing-dot-2 { animation: ${animName} ${anim.duration} ${anim.timing} 0.15s infinite; }
                    .typing-dot-3 { animation: ${animName} ${anim.duration} ${anim.timing} 0.3s infinite; }
                </style>
                <circle class="typing-dot-1" cx="6" cy="8" r="3" fill="currentColor"/>
                <circle class="typing-dot-2" cx="16" cy="8" r="3" fill="currentColor"/>
                <circle class="typing-dot-3" cx="26" cy="8" r="3" fill="currentColor"/>
            </svg>
        </span>
    `;
}

/**
 * Classes for options that change the indicator box itself.
 * @param {TypingIndicatorSettings} settings
 * @returns {string}
 */
function getOptionClasses(settings) {
    const list = [];
    if (settings.shadowEnabled === false) list.push('tip-no-shadow');
    if (settings.bubbleBare) list.push('tip-bubble-bare');
    if (settings.borderEnabled) list.push('tip-custom-border');
    if (settings.bgEnabled) list.push('tip-custom-bg');
    if (settings.textColorEnabled) list.push('tip-custom-text');
    return list.join(' ');
}

/**
 * Border and background values for one indicator.
 * @param {HTMLElement} el
 * @param {TypingIndicatorSettings} settings
 * @param {boolean} isUser
 */
function applyOptionVars(el, settings, isUser) {
    el.style.setProperty('--tip-border-width', `${Number(settings.borderWidth) || 0}px`);
    el.style.setProperty('--tip-border-style', settings.borderStyle || 'solid');
    el.style.setProperty('--tip-border-color', (isUser ? settings.userBorderColor : settings.charBorderColor) || '#b1bdc4');
    el.style.setProperty('--tip-bg', (isUser ? settings.userBgColor : settings.charBgColor) || '#ffffff');
    el.style.setProperty('--tip-text', (isUser ? settings.userTextColor : settings.charTextColor) || '#384650');
}

/**
 * ST leaves an inline height on a drawer when its slide animation is cut short,
 * which makes our sections spill over the next extension.
 * @param {HTMLElement|null} content
 */
function clearStuckDrawerHeight(content) {
    if (!content || jQuery(content).is(':animated')) return;
    content.style.height = '';
}

/**
 * Generate indicator HTML based on style
 * @param {TypingIndicatorSettings} settings
 * @returns {string} HTML content
 */
function generateIndicatorHTML(settings, isUser = false, isThinking = false, previewChar = null) {
    let name = isUser ? (name1 || '사용자') : (previewChar?.name || name2 || '캐릭터');

    // Group Chat support: If multiple characters are typing, update name
    if (!isUser && settings.groupChatSupport && typingCharacters.size > 1) {
        const names = Array.from(typingCharacters);
        if (names.length === 2) {
            name = `${names[0]}, ${names[1]}`;
        } else {
            name = `${names[0]} 외 ${names.length - 1}명`;
        }
    }

    // Own texts for this character / persona win over the shared ones
    const charKey = previewChar ? previewChar.key : getCurrentCharKey();
    const charOwn = charKey ? customTexts.characters[charKey] : null;
    const personaKey = getCurrentPersonaKey();
    const personaOwn = personaKey ? customTexts.personas[personaKey] : null;

    const template = isUser
        ? (personaOwn?.typing || settings.userCustomText || '{{user}} 입력 중...')
        : (isThinking && settings.showThinking
            ? (charOwn?.thinking || settings.customThinkingText || '{{char}} 생각 중...')
            : (charOwn?.typing || settings.customText || '{{char}} 입력 중...'));
    const placeholder = isUser ? /\{\{user\}\}/gi : /\{\{char\}\}/gi;

    const text = template.replace(placeholder, name);

    // For Discord style, we need common text without the name
    const textSuffix = template.replace(placeholder, '').trim();

    // Generate name color styling
    const nameColor1 = isUser ? (settings.userNameColor || '#5cb85c') : (settings.charNameColor || '#738adb');
    const nameColor2 = isUser ? (settings.userNameColor2 || '#22c55e') : (settings.charNameColor2 || '#a855f7');
    const nameStyle = settings.nameGradient
        ? `background:linear-gradient(90deg,${nameColor1},${nameColor2});-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;`
        : `color:${nameColor1};`;
    const styledName = `<span style="${nameStyle}font-weight:bold;">${name}</span>`;

    const avatarUrl = isUser
        ? (settings.showUserAvatar ? getUserAvatar() : '')
        : (settings.showAvatar ? (previewChar ? previewChar.avatar : getCharacterAvatar()) : '');

    // Use different dots/icon for thinking
    const thinkingIconEmoji = settings.thinkingIcon || '🧠';
    const dots = isThinking && settings.showThinking
        ? `<div class="typing-thinking-icon">${thinkingIconEmoji}</div>`
        : generateDotsAnimation(settings.animationTheme, settings.style);

    const avatarHTML = avatarUrl ? `
        <div class="typing-avatar ${settings.style === 'pulsing_avatar' ? 'pulsing' : ''}">
            <img src="${avatarUrl}" alt="${name}" onerror="this.style.display='none'" />
        </div>
    ` : '';

    // Fallback avatar with initial
    const fallbackAvatar = `
        <div class="typing-avatar pulsing placeholder">
            <span>${name.charAt(0).toUpperCase()}</span>
        </div>
    `;

    switch (settings.style) {
        case 'speech_bubble':
            return `
                <div class="typing-content-wrapper typing-bubble-wrapper">
                    ${avatarHTML || (settings.showAvatar || settings.showUserAvatar ? fallbackAvatar : '')}
                    <div class="typing-bubble">
                        <span class="typing-text">${text}</span>
                        ${dots}
                    </div>
                </div>
            `;

        case 'bouncing_dots':
            return `
                <div class="typing-content-wrapper typing-bouncing-wrapper">
                    ${avatarHTML || (settings.showAvatar || settings.showUserAvatar ? fallbackAvatar : '')}
                    <div class="typing-bouncing-content">
                        <span class="typing-text-small">${styledName}</span>
                        ${dots}
                    </div>
                </div>
            `;

        case 'pulsing_avatar':
            return `
                <div class="typing-content-wrapper typing-pulsing-wrapper">
                    ${avatarHTML || fallbackAvatar}
                    <span class="typing-text">${text}</span>
                </div>
            `;

        case 'wave_dots':
            return `
                <div class="typing-content-wrapper typing-wave-wrapper">
                    ${avatarHTML || (settings.showAvatar || settings.showUserAvatar ? fallbackAvatar : '')}
                    <span class="typing-text-fade">${text}</span>
                    ${dots}
                </div>
            `;

        case 'minimal':
            return `
                <div class="typing-content-wrapper typing-minimal-wrapper">
                    <span class="typing-text-minimal">${text}</span>
                    ${dots}
                </div>
            `;

        case 'discord':
            return `
                <div class="typing-content-wrapper typing-discord-wrapper">
                    ${avatarHTML || (settings.showAvatar || settings.showUserAvatar ? fallbackAvatar : '')}
                    <div class="typing-discord-content">
                        <span class="typing-text-discord">${styledName} ${textSuffix}</span>
                        ${dots}
                    </div>
                </div>
            `;

        case 'classic':
        default:
            return `
                <div class="typing-content-wrapper typing-classic-wrapper">
                    ${avatarHTML || (settings.showAvatar || settings.showUserAvatar ? fallbackAvatar : '')}
                    <span class="typing-text">${text}</span>
                    ${dots}
                </div>
            `;
    }
}

/**
 * Shows a typing indicator in the chat.
 * @param {string} type Generation type
 * @param {any} _args Generation arguments
 * @param {boolean} dryRun Is this a dry run?
 */
function showTypingIndicator(type, _args, dryRun) {
    const settings = getSettings();
    const noIndicatorTypes = ['quiet', 'impersonate'];

    if (noIndicatorTypes.includes(type) || dryRun) {
        return;
    }

    if (!settings.enabled || !name2) {
        return;
    }

    // Clear any existing timers
    clearTimers();

    // Rejoice Flow: Start as "Typing" until thinking is specifically detected
    isCharThinking = false;

    // Track character for group chat
    if (settings.groupChatSupport && _args && _args.character_name) {
        typingCharacters.add(_args.character_name);
    }

    const htmlContent = generateIndicatorHTML(settings, false, isCharThinking);
    const positionClass = `typing-position-${settings.position}`;
    const styleClass = `typing-style-${settings.style}`;
    const themeClass = `typing-theme-${settings.animationTheme}`;

    // Check if indicator already exists
    let typingIndicator = document.getElementById('typing_indicator_plus_minus');

    if (typingIndicator) {
        // Update existing
        typingIndicator.innerHTML = htmlContent;
        typingIndicator.className = `typing_indicator_plus_minus ${positionClass} ${styleClass} ${themeClass} ${getOptionClasses(settings)} visible`;
        applyOptionVars(typingIndicator, settings, false);
        return;
    }

    // Create new indicator
    typingIndicator = document.createElement('div');
    typingIndicator.id = 'typing_indicator_plus_minus';
    typingIndicator.className = `typing_indicator_plus_minus ${positionClass} ${styleClass} ${themeClass} ${getOptionClasses(settings)} `;
    applyOptionVars(typingIndicator, settings, false);
    typingIndicator.innerHTML = htmlContent;

    const chat = document.getElementById('chat');
    if (!chat) return;

    // Check scroll position BEFORE adding
    const scrollThreshold = 100;
    const wasAtBottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < scrollThreshold;

    // Add to chat
    chat.appendChild(typingIndicator);
    isIndicatorVisible = true;

    // Apply character glow color (or disable glow)
    if (settings.glowEnabled !== false) {
        typingIndicator.style.setProperty('--indicator-glow', settings.glowColor);
    } else {
        typingIndicator.style.setProperty('--indicator-glow', 'transparent');
    }

    // Force reflow then add visible class for animation
    typingIndicator.offsetHeight;
    typingIndicator.classList.add('visible');

    // Scroll to bottom if was at bottom
    if (wasAtBottom) {
        requestAnimationFrame(() => {
            chat.scrollTop = chat.scrollHeight;
        });
    }

    // Play sound if enabled
    if (settings.soundEnabled) {
        if (settings.soundOnStreamStart) {
            // Defer sound until streaming starts
            soundsPendingStream = true;
        } else {
            // Play immediately
            startTypingSounds(settings);
        }
    }

    // Start thinking detection observer (only reacts to NEW elements)
    initThinkingObserver();

    // Simulate pauses
    if (settings.simulatePauses && !isCharThinking) {
        schedulePause(settings);
    }
}

/**
 * Handle message chunk events
 */
function handleMessageChunk() {
    // No longer needed for watchdog, but keeping for potential future use
}

/**
 * Start typing sounds (called immediately or on stream start)
 */
function startTypingSounds(settings) {
    if (soundInterval) return; // Already playing

    playTypingSound(settings.soundVolume, settings.soundTheme);

    // Schedule repeating sounds with optional dynamic rhythm
    const scheduleNextSound = () => {
        if (!isIndicatorVisible || !settings.soundEnabled) return;

        const interval = settings.dynamicRhythm
            ? 150 + Math.random() * 450  // 150-600ms varied
            : 300 + Math.random() * 200; // 300-500ms standard

        soundInterval = setTimeout(() => {
            if (isIndicatorVisible && settings.soundEnabled) {
                playTypingSound(settings.soundVolume * (0.6 + Math.random() * 0.4), settings.soundTheme);
                scheduleNextSound();
            }
        }, interval);
    };

    scheduleNextSound();
}

/**
 * Handle streaming token received - trigger sounds if pending
 */
function handleStreamToken() {
    const settings = getSettings();
    if (soundsPendingStream && isIndicatorVisible && settings.soundEnabled) {
        soundsPendingStream = false;
        startTypingSounds(settings);
    }
}

function clearTimers() {
    if (pauseTimeout) {
        clearTimeout(pauseTimeout);
        pauseTimeout = null;
    }
    if (soundInterval) {
        clearTimeout(soundInterval); // Changed to clearTimeout for dynamic scheduling
        soundInterval = null;
    }
    if (thinkingObserver) {
        thinkingObserver.disconnect();
        thinkingObserver = null;
    }
    // Always reset flags when clearing
    isCharThinking = false;
    soundsPendingStream = false;
}

/**
 * Initialize MutationObserver for thinking icon detection
 */
function initThinkingObserver() {
    const settings = getSettings();
    if (!settings.showThinking) {
        console.log('[TIP+-] showThinking is disabled, skipping observer');
        return;
    }
    if (thinkingObserver) {
        console.log('[TIP+-] Observer already running');
        return;
    }

    const chatContainer = document.getElementById('chat');
    if (!chatContainer) {
        console.log('[TIP+-] #chat not found!');
        return;
    }

    thinkingObserver = new MutationObserver((mutations) => {
        if (!isIndicatorVisible) return;

        // Dynamic check: Find the current last message
        const allMessages = chatContainer.querySelectorAll('.mes');
        const currentLastMessage = allMessages.length > 0 ? allMessages[allMessages.length - 1] : null;

        if (!currentLastMessage) return;

        for (const mutation of mutations) {
            // Check for NEW reasoning details being added (thinking started)
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;

                    // Check if this node is or contains a reasoning details element
                    const isReasoningNode = node.classList?.contains('mes_reasoning_details');
                    const containsReasoning = node.querySelector?.('.mes_reasoning_details');
                    const reasoningDetails = isReasoningNode ? node : containsReasoning;

                    if (reasoningDetails) {
                        // Verify this belongs to the CURRENT last message
                        if (!currentLastMessage.contains(reasoningDetails) && reasoningDetails !== currentLastMessage) {
                            continue;
                        }

                        // Verify it's not already done (e.g. re-rendering old message)
                        // STRICT CHECK: Only activate if state is explicitly "thinking"
                        if (reasoningDetails.getAttribute('data-state') === 'thinking') {
                            isCharThinking = true;
                            updateThinkingUI();
                        }
                    }
                }
            }

            // Check for data-state attribute changes
            if (mutation.type === 'attributes' && mutation.attributeName === 'data-state') {
                const target = mutation.target;
                const dataState = target.getAttribute('data-state');

                if (target.classList?.contains('mes_reasoning_details')) {
                    // Verify this belongs to the CURRENT last message
                    if (!currentLastMessage.contains(target)) {
                        continue;
                    }

                    // data-state="thinking" -> Switch to Thinking
                    if (dataState === 'thinking' && !isCharThinking) {
                        isCharThinking = true;
                        updateThinkingUI();
                    }
                    // data-state="done" -> Switch to Typing
                    else if (dataState === 'done' && isCharThinking) {
                        isCharThinking = false;
                        updateThinkingUI();
                    }
                }
            }
        }
    });

    // Helper to update indicator UI
    function updateThinkingUI() {
        const indicator = document.getElementById('typing_indicator_plus_minus');
        if (indicator) {
            const htmlContent = generateIndicatorHTML(settings, false, isCharThinking);
            indicator.innerHTML = htmlContent;
            console.log('[TIP+-] Indicator UI updated');
        }
    }

    thinkingObserver.observe(chatContainer, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-state']
    });

    console.log('[TIP+-] MutationObserver started successfully');
}

/**
 * Update active indicators with new glow color
 * @param {string} color Hex color
 */
function updateActiveGlowColors(color) {
    const indicators = document.querySelectorAll('.typing_indicator_plus_minus');
    indicators.forEach(ind => {
        ind.style.setProperty('--indicator-glow', color);
    });
}

/**
 * Schedule intermittent pauses in typing animation
 * @param {TypingIndicatorSettings} settings
 */
function schedulePause(settings) {
    const indicator = document.getElementById('typing_indicator_plus_minus');
    if (!indicator || !isIndicatorVisible) return;

    const shouldPause = Math.random() < settings.pauseChance;
    const pauseDuration = 300 + Math.random() * 600;
    const nextCheck = 800 + Math.random() * 1500;

    if (shouldPause) {
        indicator.classList.add('paused');
        setTimeout(() => {
            const el = document.getElementById('typing_indicator_plus_minus');
            if (el) el.classList.remove('paused');
        }, pauseDuration);
    }

    pauseTimeout = setTimeout(() => schedulePause(settings), nextCheck);
}

/**
 * Hides the typing indicator.
 */
function hideTypingIndicator() {
    isIndicatorVisible = false;
    clearTimers();

    const typingIndicator = document.getElementById('typing_indicator_plus_minus');
    if (typingIndicator) {
        typingIndicator.classList.remove('visible');
        typingIndicator.classList.add('hiding');

        setTimeout(() => {
            const el = document.getElementById('typing_indicator_plus_minus');
            if (el) el.remove();
        }, 250);
    }
}

let previewBox = null;

// ===== Per-character / per-persona texts (user/files, not settings.json) =====
const TEXTS_FILE = 'typing-indicator-texts.json';
let customTexts = { version: 1, characters: {}, personas: {} };
let customTextsSaveTimer = null;
let draftedCharAvatar = null; // group chat: the member about to speak
let syncCustomTextUI = () => { };

async function loadCustomTexts() {
    try {
        const response = await fetch(`/user/files/${TEXTS_FILE}`, { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        customTexts = { version: 1, characters: data.characters || {}, personas: data.personas || {} };
    } catch (error) {
        console.warn('[TIP+-] Could not read per-character texts', error);
    }
}

function saveCustomTexts() {
    clearTimeout(customTextsSaveTimer);
    customTextsSaveTimer = setTimeout(async () => {
        const bytes = new TextEncoder().encode(JSON.stringify(customTexts, null, 2));
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        try {
            const response = await fetch('/api/files/upload', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify({ name: TEXTS_FILE, data: btoa(binary) }),
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
        } catch (error) {
            console.error('[TIP+-] Could not save per-character texts', error);
            toastr.error('전용 문구를 저장하지 못했어요');
        }
    }, 500);
}

/** @returns {string|null} avatar file of the character whose texts apply now */
function getCurrentCharKey() {
    if (selected_group) return draftedCharAvatar;
    return this_chid !== undefined ? (characters[this_chid]?.avatar ?? null) : null;
}

/** @returns {string|null} avatar file of the current persona */
function getCurrentPersonaKey() {
    return user_avatar || null;
}

/**
 * Character shown in the preview when no chat is open:
 * Seraphina if installed, otherwise the system name with an initial avatar.
 * @returns {{name: string, avatar: string}|null} null when a chat is open
 */
function getPreviewCharacter() {
    if (this_chid !== undefined || selected_group) return null;
    const sera = characters.find(c => c.avatar === 'default_Seraphina.png')
        ?? characters.find(c => c.name === 'Seraphina');
    return sera
        ? { name: sera.name, avatar: `/thumbnail?type=avatar&file=${encodeURIComponent(sera.avatar)}`, key: sera.avatar }
        : { name: name2, avatar: '', key: null };
}

/**
 * Redraws the settings preview with the current settings.
 */
function refreshPreview() {
    if (!previewBox) return;
    const settings = getSettings();
    clearStuckDrawerHeight(previewBox.parentElement);

    previewBox.style.display = settings.showPreview === false ? 'none' : '';
    if (settings.showPreview === false) {
        previewBox.replaceChildren();
        return;
    }

    const items = [{ isUser: false, isThinking: false }];
    if (settings.showThinking) items.push({ isUser: false, isThinking: true });
    if (settings.userTypingEnabled) items.push({ isUser: true, isThinking: false });
    const previewChar = getPreviewCharacter();

    previewBox.replaceChildren(...items.map(({ isUser, isThinking }) => {
        const el = document.createElement('div');
        el.className = `typing_indicator_plus_minus typing-style-${settings.style} typing-theme-${settings.animationTheme} ${getOptionClasses(settings)} visible`;
        if (isUser) {
            el.classList.add('typing-user-indicator');
            if (settings.userRightAlign) el.classList.add('right-aligned');
        }

        const glow = isUser ? (settings.userGlowColor || '#5cb85c') : settings.glowColor;
        el.style.setProperty('--indicator-glow', settings.glowEnabled !== false ? glow : 'transparent');
        applyOptionVars(el, settings, isUser);
        el.innerHTML = generateIndicatorHTML(settings, isUser, isThinking, isUser ? null : previewChar);
        return el;
    }));
}

/**
 * Draws the settings for this extension.
 * @param {TypingIndicatorSettings} settings Settings object
 */
function addExtensionSettings(settings) {
    const settingsContainer = document.getElementById('typing_indicator_container') ?? document.getElementById('extensions_settings');
    if (!settingsContainer) return;

    const inlineDrawer = document.createElement('div');
    inlineDrawer.classList.add('inline-drawer');
    settingsContainer.append(inlineDrawer);

    const inlineDrawerToggle = document.createElement('div');
    inlineDrawerToggle.classList.add('inline-drawer-toggle', 'inline-drawer-header');

    const extensionName = document.createElement('b');
    extensionName.textContent = 'Typing Indicator+-';

    const inlineDrawerIcon = document.createElement('div');
    inlineDrawerIcon.classList.add('inline-drawer-icon', 'fa-solid', 'fa-circle-chevron-down', 'down');

    inlineDrawerToggle.append(extensionName, inlineDrawerIcon);
    inlineDrawerToggle.addEventListener('click', () => {
        refreshPreview();
        setTimeout(() => clearStuckDrawerHeight(inlineDrawerContent), 600);
    });

    const inlineDrawerContent = document.createElement('div');
    inlineDrawerContent.classList.add('inline-drawer-content');
    inlineDrawerContent.classList.add('tip-settings');

    inlineDrawer.append(inlineDrawerToggle, inlineDrawerContent);

    previewBox = document.createElement('div');
    previewBox.classList.add('tip-preview');
    inlineDrawerContent.append(previewBox);

    // Helper to create settings
    const createCheckbox = (label, checked, onChange) => {
        const wrapper = document.createElement('label');
        wrapper.classList.add('checkbox_label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        input.addEventListener('change', () => { onChange(input.checked); saveSettingsDebounced(); refreshPreview(); });
        const span = document.createElement('span');
        span.textContent = label;
        wrapper.append(input, span);
        return wrapper;
    };

    const createSelect = (label, options, value, onChange) => {
        const wrapper = document.createElement('div');
        wrapper.classList.add('typing-setting-row');
        const lbl = document.createElement('label');
        lbl.textContent = label;
        const select = document.createElement('select');
        select.classList.add('text_pole');
        options.forEach(opt => {
            const o = document.createElement('option');
            o.value = opt.value;
            o.textContent = opt.label;
            o.selected = value === opt.value;
            select.appendChild(o);
        });
        select.addEventListener('change', () => { onChange(select.value); saveSettingsDebounced(); refreshPreview(); });
        wrapper.append(lbl, select);
        return wrapper;
    };

    const createNumberInput = (label, value, placeholder, onChange, step = '1') => {
        const row = document.createElement('div');
        row.classList.add('typing-setting-row');
        const lbl = document.createElement('label');
        lbl.textContent = label;
        const input = document.createElement('input');
        input.type = 'number';
        input.classList.add('text_pole');
        input.value = value;
        input.min = '0';
        input.step = step;
        input.placeholder = placeholder;
        input.addEventListener('input', () => { onChange(Number(input.value)); saveSettingsDebounced(); refreshPreview(); });
        row.append(lbl, input);
        return row;
    };

    const createColorPicker = (label, value, onChange) => {
        const row = document.createElement('div');
        row.classList.add('typing-setting-row');
        const lbl = document.createElement('label');
        lbl.textContent = label;
        const input = document.createElement('input');
        input.type = 'color';
        input.classList.add('text_pole');
        input.value = value;
        input.style.height = '30px';
        input.style.cursor = 'pointer';
        input.addEventListener('input', () => { onChange(input.value); saveSettingsDebounced(); refreshPreview(); });
        row.append(lbl, input);
        return row;
    };

    // Helper to create category header
    const createHeader = (text) => {
        const header = document.createElement('div');
        header.style.cssText = 'font-weight:bold;margin-top:12px;margin-bottom:4px;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.1);font-size:13px;';
        header.textContent = text;
        return header;
    };

    // Helper to create collapsible drawer section
    const createDrawerSection = (title, startOpen = false) => {
        const drawer = document.createElement('div');
        drawer.style.cssText = 'margin-top:8px;padding:8px;background:rgba(0,0,0,0.15);border-radius:6px;';

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;cursor:pointer;padding:4px 0;';
        header.innerHTML = `<span style="font-weight:600;font-size:12px;">${title}</span><i class="fa-solid fa-chevron-down" style="font-size:10px;transition:transform 0.2s;"></i>`;

        const content = document.createElement('div');
        content.style.cssText = startOpen ? 'display:block;margin-top:8px;' : 'display:none;margin-top:8px;';

        if (startOpen) {
            header.querySelector('i').style.transform = 'rotate(180deg)';
        }

        let isOpen = startOpen;
        header.addEventListener('click', () => {
            isOpen = !isOpen;
            content.style.display = isOpen ? 'block' : 'none';
            header.querySelector('i').style.transform = isOpen ? 'rotate(180deg)' : '';
            clearStuckDrawerHeight(inlineDrawerContent);
        });

        drawer.append(header, content);

        return { drawer, header, content };
    };

    // Rows that do nothing in some styles are hidden by CSS (.tip-settings[data-style])
    const ALL_STYLES = ['classic', 'speech_bubble', 'bouncing_dots', 'pulsing_avatar', 'wave_dots', 'minimal', 'discord'];
    const hideFor = (el, styles) => { el.dataset.tipHideFor = styles.join(' '); return el; };
    const onlyFor = (el, styles) => hideFor(el, ALL_STYLES.filter(style => !styles.includes(style)));
    const isHiddenForStyle = el => (el.dataset.tipHideFor || '').split(' ').includes(settings.style);
    inlineDrawerContent.dataset.style = settings.style;

    const effectControls = new Map();
    const track = (key, row) => { effectControls.set(key, row.querySelector('input, select')); return row; };

    // ========== GENERAL ==========
    const generalDrawer = createDrawerSection('⚙️ 일반', true); // Start open
    inlineDrawerContent.append(generalDrawer.drawer);

    generalDrawer.content.append(
        createCheckbox('사용', settings.enabled, v => settings.enabled = v)
    );

    generalDrawer.content.append(
        createCheckbox('미리보기', settings.showPreview !== false, v => settings.showPreview = v)
    );

    generalDrawer.content.append(
        createSelect('스타일', [
            { value: 'classic', label: '클래식' },
            { value: 'speech_bubble', label: '말풍선' },
            { value: 'bouncing_dots', label: '통통 점' },
            { value: 'pulsing_avatar', label: '깜빡이는 아바타' },
            { value: 'wave_dots', label: '물결 점' },
            { value: 'minimal', label: '미니멀' },
            { value: 'discord', label: 'Discord' },
        ], settings.style, v => {
            settings.style = v;
            inlineDrawerContent.dataset.style = v;
            updateColorDrawer();
        })
    );


    generalDrawer.content.append(
        createSelect('위치', [
            { value: 'bottom', label: '하단 고정' },
            { value: 'inline', label: '메시지 뒤' },
            { value: 'floating', label: '떠 있음' },
        ], settings.position, v => settings.position = v)
    );

    generalDrawer.content.append(
        createSelect('애니메이션', [
            { value: 'smooth', label: '부드럽게' },
            { value: 'playful', label: '통통 튀게' },
            { value: 'minimal', label: '미니멀' },
            { value: 'wave', label: '물결' },
        ], settings.animationTheme, v => settings.animationTheme = v)
    );

    // ========== CHARACTER INDICATOR ==========
    const charDrawer = createDrawerSection('🤖 캐릭터 표시');
    inlineDrawerContent.append(charDrawer.drawer);

    const charOwnRow = createCheckbox('', false, v => {
        const key = getCurrentCharKey();
        if (!key) return;
        if (v) customTexts.characters[key] = { typing: settings.customText, thinking: settings.customThinkingText };
        else delete customTexts.characters[key];
        saveCustomTexts();
        syncCustomTextUI();
    });

    // Custom text for character
    const charTextRow = document.createElement('div');
    charTextRow.classList.add('typing-setting-row');
    const charTextLabel = document.createElement('label');
    charTextLabel.textContent = '입력 중 문구';
    const charTextInput = document.createElement('input');
    charTextInput.type = 'text';
    charTextInput.classList.add('text_pole');
    charTextInput.value = settings.customText;
    charTextInput.placeholder = '{{char}} 입력 중...';
    charTextInput.addEventListener('input', () => {
        const own = customTexts.characters[getCurrentCharKey()];
        if (own) { own.typing = charTextInput.value; saveCustomTexts(); }
        else { settings.customText = charTextInput.value; saveSettingsDebounced(); }
        refreshPreview();
    });
    charTextRow.append(charTextLabel, charTextInput);
    charDrawer.content.append(hideFor(charTextRow, ['bouncing_dots']));
    charDrawer.content.append(hideFor(charOwnRow, ['bouncing_dots']));

    charDrawer.content.append(
        hideFor(createCheckbox('캐릭터 아바타 표시', settings.showAvatar, v => settings.showAvatar = v), ['minimal'])
    );

    // Thinking detection subsection
    charDrawer.content.append(
        createCheckbox('"생각 중" 표시', settings.showThinking, v => settings.showThinking = v)
    );

    // Thinking text for character
    const charThinkingTextRow = document.createElement('div');
    charThinkingTextRow.classList.add('typing-setting-row');
    const charThinkingTextLabel = document.createElement('label');
    charThinkingTextLabel.textContent = '생각 중 문구';
    const charThinkingTextInput = document.createElement('input');
    charThinkingTextInput.type = 'text';
    charThinkingTextInput.classList.add('text_pole');
    charThinkingTextInput.value = settings.customThinkingText || '{{char}} 생각 중...';
    charThinkingTextInput.placeholder = '{{char}} 생각 중...';
    charThinkingTextInput.addEventListener('input', () => {
        const own = customTexts.characters[getCurrentCharKey()];
        if (own) { own.thinking = charThinkingTextInput.value; saveCustomTexts(); }
        else { settings.customThinkingText = charThinkingTextInput.value; saveSettingsDebounced(); }
        refreshPreview();
    });
    charThinkingTextRow.append(charThinkingTextLabel, charThinkingTextInput);
    charDrawer.content.append(hideFor(charThinkingTextRow, ['bouncing_dots']));

    // Thinking icon emoji
    const thinkingIconRow = document.createElement('div');
    thinkingIconRow.classList.add('typing-setting-row');
    const thinkingIconLabel = document.createElement('label');
    thinkingIconLabel.textContent = '생각 중 아이콘';
    const thinkingIconInput = document.createElement('input');
    thinkingIconInput.type = 'text';
    thinkingIconInput.classList.add('text_pole');
    thinkingIconInput.value = settings.thinkingIcon || '🧠';
    thinkingIconInput.placeholder = '🧠';
    thinkingIconInput.style.width = '60px';
    thinkingIconInput.addEventListener('input', () => { settings.thinkingIcon = thinkingIconInput.value; saveSettingsDebounced(); refreshPreview(); });
    thinkingIconRow.append(thinkingIconLabel, thinkingIconInput);
    charDrawer.content.append(hideFor(thinkingIconRow, ['pulsing_avatar']));

    // ========== USER INDICATOR ==========
    const userDrawer = createDrawerSection('👤 사용자 표시');
    inlineDrawerContent.append(userDrawer.drawer);

    userDrawer.content.append(
        createCheckbox('사용자 입력 표시', settings.userTypingEnabled, v => settings.userTypingEnabled = v)
    );

    userDrawer.content.append(
        createCheckbox('오른쪽 정렬', settings.userRightAlign, v => settings.userRightAlign = v)
    );

    const personaOwnRow = createCheckbox('', false, v => {
        const key = getCurrentPersonaKey();
        if (!key) return;
        if (v) customTexts.personas[key] = { typing: settings.userCustomText };
        else delete customTexts.personas[key];
        saveCustomTexts();
        syncCustomTextUI();
    });

    // Custom text for user
    const userTextRow = document.createElement('div');
    userTextRow.classList.add('typing-setting-row');
    const userTextLabel = document.createElement('label');
    userTextLabel.textContent = '입력 중 문구';
    const userTextInput = document.createElement('input');
    userTextInput.type = 'text';
    userTextInput.classList.add('text_pole');
    userTextInput.value = settings.userCustomText;
    userTextInput.placeholder = '{{user}} 입력 중...';
    userTextInput.addEventListener('input', () => {
        const own = customTexts.personas[getCurrentPersonaKey()];
        if (own) { own.typing = userTextInput.value; saveCustomTexts(); }
        else { settings.userCustomText = userTextInput.value; saveSettingsDebounced(); }
        refreshPreview();
    });
    userTextRow.append(userTextLabel, userTextInput);
    userDrawer.content.append(hideFor(userTextRow, ['bouncing_dots']));
    userDrawer.content.append(hideFor(personaOwnRow, ['bouncing_dots']));

    syncCustomTextUI = () => {
        // Character: only in a 1:1 chat
        const charKey = selected_group ? null : getCurrentCharKey();
        const charOwn = charKey ? customTexts.characters[charKey] : null;
        charOwnRow.style.display = charKey ? '' : 'none';
        charOwnRow.querySelector('span').textContent = `${characters[this_chid]?.name ?? ''} 전용`;
        charOwnRow.querySelector('input').checked = !!charOwn;
        charTextInput.value = charOwn ? (charOwn.typing ?? '') : settings.customText;
        charThinkingTextInput.value = charOwn ? (charOwn.thinking ?? '') : (settings.customThinkingText || '{{char}} 생각 중...');

        // Persona
        const personaKey = getCurrentPersonaKey();
        const personaOwn = personaKey ? customTexts.personas[personaKey] : null;
        personaOwnRow.style.display = personaKey ? '' : 'none';
        personaOwnRow.querySelector('span').textContent = '페르소나 전용';
        personaOwnRow.querySelector('input').checked = !!personaOwn;
        userTextInput.value = personaOwn ? (personaOwn.typing ?? '') : settings.userCustomText;
    };

    userDrawer.content.append(
        hideFor(createCheckbox('페르소나 아바타 표시', settings.showUserAvatar, v => settings.showUserAvatar = v), ['minimal'])
    );

    userDrawer.content.append(
        createNumberInput('사라지는 시간 (초)', (settings.userTypingTimeoutMs || 600) / 1000, '0.6', v => settings.userTypingTimeoutMs = Math.round(v * 1000), '0.1')
    );

    // User Sound settings
    const userSoundCheckbox = createCheckbox('사용자 입력 소리', settings.userSoundEnabled, v => {
        settings.userSoundEnabled = v;
        userSoundThemeRow.style.display = v ? 'block' : 'none';
    });
    userDrawer.content.append(userSoundCheckbox);

    const userSoundThemeRow = createSelect('사용자 소리 종류', [
        { value: 'ios', label: 'iOS 클릭' },
        { value: 'mechanical', label: '기계식' },
        { value: 'retro', label: '레트로 터미널' },
        { value: 'soft', label: '부드러운 탭' },
        { value: 'osu', label: 'Osu!' },
    ], settings.userSoundTheme || 'ios', v => settings.userSoundTheme = v);
    userSoundThemeRow.style.display = settings.userSoundEnabled ? 'block' : 'none';
    userDrawer.content.append(userSoundThemeRow);

    // ========== VISUAL EFFECTS ==========
    const visualDrawer = createDrawerSection('✨ 효과');
    inlineDrawerContent.append(visualDrawer.drawer);

    // Speech bubble only: first, since it decides where border/background go
    const bubbleBareRow = track('bubbleBare', createCheckbox('바깥 배경 투명', !!settings.bubbleBare, v => settings.bubbleBare = v));
    visualDrawer.content.append(onlyFor(bubbleBareRow, ['speech_bubble']));

    // Glow settings with toggle
    const glowCheckbox = track('glowEnabled', createCheckbox('빛 효과', settings.glowEnabled !== false, v => {
        settings.glowEnabled = v;
        glowColorBox.style.display = v ? '' : 'none';
        updateColorDrawer();
    }));
    visualDrawer.content.append(hideFor(glowCheckbox, ['minimal']));

    visualDrawer.content.append(
        hideFor(track('shadowEnabled', createCheckbox('그림자', settings.shadowEnabled !== false, v => settings.shadowEnabled = v)), ['minimal'])
    );

    visualDrawer.content.append(
        track('borderEnabled', createCheckbox('테두리', !!settings.borderEnabled, v => {
            settings.borderEnabled = v;
            borderOptions.style.display = v ? '' : 'none';
            borderColorBox.style.display = v ? '' : 'none';
            updateColorDrawer();
        }))
    );

    const borderOptions = document.createElement('div');
    borderOptions.classList.add('tip-sub-options');
    borderOptions.style.display = settings.borderEnabled ? '' : 'none';
    borderOptions.append(
        track('borderWidth', createNumberInput('두께 (px)', settings.borderWidth ?? 1, '1', v => settings.borderWidth = v)),
        track('borderStyle', createSelect('모양', [
            { value: 'solid', label: '실선' },
            { value: 'dotted', label: '점선' },
            { value: 'dashed', label: '파선' },
            { value: 'double', label: '이중선' },
        ], settings.borderStyle || 'solid', v => settings.borderStyle = v)),
    );
    visualDrawer.content.append(borderOptions);

    visualDrawer.content.append(
        track('bgEnabled', createCheckbox('배경색', !!settings.bgEnabled, v => {
            settings.bgEnabled = v;
            bgColorBox.style.display = v ? '' : 'none';
            updateColorDrawer();
        }))
    );

    visualDrawer.content.append(
        track('textColorEnabled', createCheckbox('글자색', !!settings.textColorEnabled, v => {
            settings.textColorEnabled = v;
            textColorBox.style.display = v ? '' : 'none';
            updateColorDrawer();
        }))
    );


    // Name gradient toggle
    const nameGradientCheckbox = track('nameGradient', createCheckbox('이름 그라데이션', settings.nameGradient || false, v => {
        settings.nameGradient = v;
        // Toggle visibility of gradient color inputs
        document.querySelectorAll('.tip-gradient-color').forEach(el => {
            el.style.display = v ? 'block' : 'none';
        });
        saveSettingsDebounced(); refreshPreview();
    }));
    visualDrawer.content.append(onlyFor(nameGradientCheckbox, ['discord', 'bouncing_dots']));


    // ===== COLLAPSIBLE COLOR SETTINGS DRAWER =====
    const colorDrawer = document.createElement('div');
    colorDrawer.className = 'tip-color-drawer';
    colorDrawer.style.cssText = 'margin-top:8px;padding:8px;background:rgba(0,0,0,0.2);border-radius:6px;';

    // Drawer toggle header
    const colorDrawerHeader = document.createElement('div');
    colorDrawerHeader.style.cssText = 'display:flex;align-items:center;justify-content:space-between;cursor:pointer;padding:4px 0;';
    colorDrawerHeader.innerHTML = '<span style="font-weight:600;font-size:12px;">🎨 색상</span><i class="fa-solid fa-chevron-down" style="font-size:10px;transition:transform 0.2s;"></i>';

    const colorDrawerContent = document.createElement('div');
    colorDrawerContent.style.cssText = 'display:none;margin-top:8px;';

    let colorDrawerOpen = false;
    colorDrawerHeader.addEventListener('click', () => {
        colorDrawerOpen = !colorDrawerOpen;
        colorDrawerContent.style.display = colorDrawerOpen ? 'block' : 'none';
        colorDrawerHeader.querySelector('i').style.transform = colorDrawerOpen ? 'rotate(180deg)' : '';
    });

    colorDrawer.append(colorDrawerHeader, colorDrawerContent);

    // Helper for square color input (key: the setting it edits, for the reset button)
    const colorInputs = new Map();
    const createSquareColor = (value, onChange, extraClass = '', key = '') => {
        const input = document.createElement('input');
        input.type = 'color';
        input.value = value;
        input.className = extraClass;
        input.style.cssText = 'width:36px;height:36px;border-radius:4px;border:2px solid rgba(255,255,255,0.15);cursor:pointer;padding:0;background:transparent;';
        input.addEventListener('input', () => { onChange(input.value); saveSettingsDebounced(); refreshPreview(); });
        if (key) colorInputs.set(key, input);
        return input;
    };

    // Helper for color row with grid
    const createColorRow = (label, colors) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;';
        const lbl = document.createElement('span');
        lbl.style.cssText = 'font-size:12px;opacity:0.9;';
        lbl.textContent = label;
        const colorBox = document.createElement('div');
        colorBox.style.cssText = 'display:flex;gap:6px;';
        colors.forEach(c => colorBox.appendChild(c));
        row.append(lbl, colorBox);
        return row;
    };

    // Character Glow colors
    const charGlow1 = createSquareColor(settings.glowColor || '#738adb', v => { settings.glowColor = v; updateActiveGlowColors(v); }, '', 'glowColor');
    const glowColorBox = document.createElement('div');
    glowColorBox.style.display = settings.glowEnabled !== false ? '' : 'none';
    colorDrawerContent.append(hideFor(glowColorBox, ['minimal']));
    glowColorBox.append(createColorRow('캐릭터 빛', [charGlow1]));

    // User Glow colors
    const userGlow1 = createSquareColor(settings.userGlowColor || '#5cb85c', v => settings.userGlowColor = v, '', 'userGlowColor');
    glowColorBox.append(createColorRow('사용자 빛', [userGlow1]));

    // Border colors
    const borderColorBox = document.createElement('div');
    borderColorBox.style.display = settings.borderEnabled ? '' : 'none';
    borderColorBox.append(
        createColorRow('캐릭터 테두리', [createSquareColor(settings.charBorderColor || '#b1bdc4', v => settings.charBorderColor = v, '', 'charBorderColor')]),
        createColorRow('사용자 테두리', [createSquareColor(settings.userBorderColor || '#b1bdc4', v => settings.userBorderColor = v, '', 'userBorderColor')]),
    );
    colorDrawerContent.append(borderColorBox);

    // Background colors
    const bgColorBox = document.createElement('div');
    bgColorBox.style.display = settings.bgEnabled ? '' : 'none';
    bgColorBox.append(
        createColorRow('캐릭터 배경', [createSquareColor(settings.charBgColor || '#ffffff', v => settings.charBgColor = v, '', 'charBgColor')]),
        createColorRow('사용자 배경', [createSquareColor(settings.userBgColor || '#ffffff', v => settings.userBgColor = v, '', 'userBgColor')]),
    );
    colorDrawerContent.append(bgColorBox);

    // Text colors
    const textColorBox = document.createElement('div');
    textColorBox.style.display = settings.textColorEnabled ? '' : 'none';
    textColorBox.append(
        createColorRow('캐릭터 글자', [createSquareColor(settings.charTextColor || '#384650', v => settings.charTextColor = v, '', 'charTextColor')]),
        createColorRow('사용자 글자', [createSquareColor(settings.userTextColor || '#384650', v => settings.userTextColor = v, '', 'userTextColor')]),
    );
    colorDrawerContent.append(textColorBox);

    // Name colors (only Discord and bouncing dots show a separate name)
    const nameColorBox = document.createElement('div');
    colorDrawerContent.append(onlyFor(nameColorBox, ['discord', 'bouncing_dots']));

    // Divider
    const divider = document.createElement('div');
    divider.style.cssText = 'border-top:1px solid rgba(255,255,255,0.1);margin:10px 0;';
    nameColorBox.append(divider);

    // Character Name colors
    const charName1 = createSquareColor(settings.charNameColor || '#738adb', v => settings.charNameColor = v, '', 'charNameColor');
    const charName2 = createSquareColor(settings.charNameColor2 || '#a855f7', v => settings.charNameColor2 = v, 'tip-gradient-color', 'charNameColor2');
    charName2.style.display = settings.nameGradient ? 'block' : 'none';
    nameColorBox.append(createColorRow('캐릭터 이름', [charName1, charName2]));

    // User Name colors
    const userName1 = createSquareColor(settings.userNameColor || '#5cb85c', v => settings.userNameColor = v, '', 'userNameColor');
    const userName2 = createSquareColor(settings.userNameColor2 || '#22c55e', v => settings.userNameColor2 = v, 'tip-gradient-color', 'userNameColor2');
    userName2.style.display = settings.nameGradient ? 'block' : 'none';
    nameColorBox.append(createColorRow('사용자 이름', [userName1, userName2]));

    visualDrawer.content.append(colorDrawer);

    // Hide the color drawer when none of its rows apply
    function updateColorDrawer() {
        const boxes = [glowColorBox, borderColorBox, bgColorBox, textColorBox, nameColorBox];
        colorDrawer.style.display = boxes.some(box => box.style.display !== 'none' && !isHiddenForStyle(box)) ? 'block' : 'none';
    }
    updateColorDrawer();

    // Reset the whole effects section to the install defaults
    const EFFECT_KEYS = [
        'bubbleBare', 'glowEnabled', 'shadowEnabled',
        'borderEnabled', 'borderWidth', 'borderStyle',
        'bgEnabled', 'textColorEnabled', 'nameGradient',
    ];
    const COLOR_KEYS = [
        'glowColor', 'glowColor2', 'userGlowColor', 'userGlowColor2',
        'charBorderColor', 'userBorderColor', 'charBgColor', 'userBgColor',
        'charTextColor', 'userTextColor',
        'charNameColor', 'charNameColor2', 'userNameColor', 'userNameColor2',
    ];
    const resetColorsButton = document.createElement('div');
    resetColorsButton.className = 'menu_button tip-reset-button';
    resetColorsButton.textContent = '초기화';
    resetColorsButton.addEventListener('click', async (event) => {
        event.stopPropagation(); // don't fold the section
        const result = await callGenericPopup('<h3>초기화하시겠습니까?</h3>효과 설정이 처음으로 돌아갑니다.', POPUP_TYPE.CONFIRM, '', { okButton: '초기화', cancelButton: '취소' });
        if (result !== POPUP_RESULT.AFFIRMATIVE) return;

        // Set each control and fire its own event, so the rows it shows or hides follow
        for (const key of EFFECT_KEYS) {
            const control = effectControls.get(key);
            const value = defaultSettings[key];
            if (control.type === 'checkbox') {
                control.checked = value;
                control.dispatchEvent(new Event('change'));
            } else {
                control.value = value;
                control.dispatchEvent(new Event(control.tagName === 'SELECT' ? 'change' : 'input'));
            }
        }
        for (const key of COLOR_KEYS) {
            const input = colorInputs.get(key);
            if (input) {
                input.value = defaultSettings[key];
                input.dispatchEvent(new Event('input'));
            } else {
                settings[key] = defaultSettings[key]; // second glow colors: no input
            }
        }
        settings.glowGradient = defaultSettings.glowGradient;

        // Indicator already showing in the chat
        const live = document.getElementById('typing_indicator_plus_minus');
        if (live) {
            if (settings.glowEnabled !== false) live.style.setProperty('--indicator-glow', settings.glowColor);
            applyOptionVars(live, settings, false);
        }

        saveSettingsDebounced(); refreshPreview();
    });
    visualDrawer.header.insertBefore(resetColorsButton, visualDrawer.header.querySelector('i'));

    // ========== SOUND & ADVANCED ==========
    const soundDrawer = createDrawerSection('🔊 소리·기타');
    inlineDrawerContent.append(soundDrawer.drawer);

    // Sound checkbox
    const soundCheckbox = createCheckbox('캐릭터 입력 소리', settings.soundEnabled, v => {
        settings.soundEnabled = v;
        volumeRow.style.display = v ? 'flex' : 'none';
    });
    soundDrawer.content.append(soundCheckbox);

    // Volume slider
    const volumeRow = document.createElement('div');
    volumeRow.classList.add('typing-setting-row');
    volumeRow.style.display = settings.soundEnabled ? 'flex' : 'none';
    const volumeLabel = document.createElement('label');
    volumeLabel.textContent = '음량';
    const volumeSlider = document.createElement('input');
    volumeSlider.type = 'range';
    volumeSlider.min = '0';
    volumeSlider.max = '1';
    volumeSlider.step = '0.1';
    volumeSlider.value = String(settings.soundVolume);
    volumeSlider.addEventListener('input', () => { settings.soundVolume = parseFloat(volumeSlider.value); saveSettingsDebounced(); refreshPreview(); });
    volumeRow.append(volumeLabel, volumeSlider);
    soundDrawer.content.append(volumeRow);

    // Sound Theme dropdown
    soundDrawer.content.append(
        createSelect('캐릭터 소리 종류', [
            { value: 'ios', label: 'iOS 클릭' },
            { value: 'mechanical', label: '기계식' },
            { value: 'retro', label: '레트로 터미널' },
            { value: 'soft', label: '부드러운 탭' },
            { value: 'osu', label: 'Osu!' },
        ], settings.soundTheme, v => settings.soundTheme = v)
    );

    // Custom Sound File Upload for Character
    const customSoundRow = document.createElement('div');
    customSoundRow.classList.add('typing-setting-row');
    const customSoundLabel = document.createElement('label');
    customSoundLabel.textContent = '캐릭터 소리 파일';
    const customSoundInput = document.createElement('input');
    customSoundInput.type = 'file';
    customSoundInput.accept = 'audio/*';
    customSoundInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = async (event) => {
                try {
                    const oldPath = settings.customSoundPath;
                    settings.customSoundPath = await saveCustomSoundFile(event.target.result, file.name);
                    settings.customSoundFile = null;
                    if (oldPath && oldPath !== settings.customSoundPath) deleteUserFile(oldPath);
                    audioCache.custom = loadCustomSound(settings.customSoundPath);
                    customSoundClear.style.display = '';
                    saveSettingsDebounced(); refreshPreview();
                } catch (error) {
                    console.error('[TIP+-] Could not save the sound file', error);
                    toastr.error('소리 파일을 저장하지 못했어요');
                }
            };
            reader.readAsDataURL(file);
        }
    });
    const customSoundClear = document.createElement('button');
    customSoundClear.textContent = '지우기';
    customSoundClear.classList.add('menu_button');
    customSoundClear.addEventListener('click', () => {
        deleteUserFile(settings.customSoundPath);
        settings.customSoundPath = null;
        settings.customSoundFile = null;
        audioCache.custom = null;
        customSoundInput.value = '';
        customSoundClear.style.display = 'none';
        saveSettingsDebounced(); refreshPreview();
    });
    customSoundClear.style.display = (settings.customSoundPath || settings.customSoundFile) ? '' : 'none';
    // ST hides every file input, so a button opens the picker
    const customSoundPick = document.createElement('button');
    customSoundPick.textContent = '파일 선택';
    customSoundPick.classList.add('menu_button');
    customSoundPick.addEventListener('click', () => customSoundInput.click());
    const customSoundButtons = document.createElement('div');
    customSoundButtons.classList.add('tip-file-buttons');
    customSoundButtons.append(customSoundPick, customSoundClear);
    customSoundRow.append(customSoundLabel, customSoundInput, customSoundButtons);
    soundDrawer.content.append(customSoundRow);

    soundDrawer.content.append(
        createCheckbox('타이핑 멈춤 흉내', settings.simulatePauses, v => settings.simulatePauses = v)
    );

    soundDrawer.content.append(
        createCheckbox('불규칙한 소리 간격', settings.dynamicRhythm, v => settings.dynamicRhythm = v)
    );

    soundDrawer.content.append(
        createCheckbox('스트리밍 시작 후 소리', settings.soundOnStreamStart, v => settings.soundOnStreamStart = v)
    );

    soundDrawer.content.append(
        createCheckbox('파일 없으면 합성음', settings.fallbackToSynthesized, v => settings.fallbackToSynthesized = v)
    );

    soundDrawer.content.append(
        createCheckbox('모바일 최적화', settings.mobileMode, v => {
            settings.mobileMode = v;
            updateMobileMode(v);
        })
    );

    soundDrawer.content.append(
        createCheckbox('그룹 채팅 (실험)', settings.groupChatSupport, v => settings.groupChatSupport = v)
    );

    // Apply mobile mode on load
    updateMobileMode(settings.mobileMode);

    refreshPreview();
}

/**
 * Update mobile mode class on body
 * @param {boolean} enabled
 */
function updateMobileMode(enabled) {
    if (enabled) {
        document.body.classList.add('typing-indicator-mobile-mode');
    } else {
        document.body.classList.remove('typing-indicator-mobile-mode');
    }
}

/**
 * Get the user/persona avatar URL
 * @returns {string} Avatar URL or empty string
 */
function getUserAvatar() {
    // Try to get from user_avatar global
    if (user_avatar && typeof user_avatar === 'string') {
        // user_avatar contains just the filename, need to build full path
        return `/User Avatars/${user_avatar}`;
    }

    // Try to get from user's last message
    const userMsgs = document.querySelectorAll('#chat .mes[is_user="true"] .avatar img');
    if (userMsgs.length > 0) {
        const lastUserAvatar = userMsgs[userMsgs.length - 1];
        if (lastUserAvatar && lastUserAvatar.src) {
            return lastUserAvatar.src;
        }
    }

    return '';
}

/**
 * Show user typing indicator
 */
let userTypingTimeout = null;
function showUserTypingIndicator(event) {
    const settings = getSettings();
    if (!settings.enabled || !settings.userTypingEnabled) return;

    // Skip rendering indicator if it's a non-typing key
    if (event) {
        const key = event.key;
        const nonTypingKeys = ['Shift', 'Control', 'Alt', 'Meta', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
            'Home', 'End', 'PageUp', 'PageDown', 'CapsLock', 'NumLock', 'ScrollLock',
            'Escape', 'Tab', 'Insert', 'PrintScreen'];
        if (nonTypingKeys.includes(key) || (key.startsWith('F') && key.length <= 3)) {
            return;
        }
    }

    // Clear existing timeout
    if (userTypingTimeout) {
        clearTimeout(userTypingTimeout);
        userTypingTimeout = null;
    }

    // Play sound on each keystroke if enabled
    if (settings.userSoundEnabled) {
        playTypingSound(settings.soundVolume * (0.7 + Math.random() * 0.3), settings.userSoundTheme || 'ios', true, event ? event.key : null);
    }

    let indicator = document.getElementById('typing_indicator_user');

    // Only update DOM if indicator doesn't exist
    if (!indicator) {
        // Get indicator content with unified styling
        const htmlContent = generateIndicatorHTML(settings, true);

        indicator = document.createElement('div');
        indicator.id = 'typing_indicator_user';
        const alignClass = settings.userRightAlign ? 'right-aligned' : '';
        indicator.className = `typing_indicator_plus_minus typing-user-indicator typing-position-${settings.position} typing-style-${settings.style} ${getOptionClasses(settings)} ${alignClass} visible`;
        applyOptionVars(indicator, settings, true);
        indicator.innerHTML = htmlContent;

        // Apply user glow color (or disable glow)
        if (settings.glowEnabled !== false) {
            indicator.style.setProperty('--indicator-glow', settings.userGlowColor || '#5cb85c');
        } else {
            indicator.style.setProperty('--indicator-glow', 'transparent');
        }

        const sendForm = document.getElementById('send_form');
        if (sendForm) {
            sendForm.parentNode.insertBefore(indicator, sendForm);
        }
    }

    // Hide after configured timeout
    userTypingTimeout = setTimeout(() => {
        hideUserTypingIndicator();
    }, settings.userTypingTimeoutMs || 600);
}

/**
 * Hide user typing indicator immediately
 */
function hideUserTypingIndicator() {
    if (userTypingTimeout) {
        clearTimeout(userTypingTimeout);
        userTypingTimeout = null;
    }
    const el = document.getElementById('typing_indicator_user');
    if (el) el.remove();
}

// Initialize
(function () {
    const settings = getSettings();
    addExtensionSettings(settings);

    // Initialize audio files (bundled + custom sounds)
    initAudioFiles();

    const showEvents = [event_types.GENERATION_AFTER_COMMANDS];
    const hideEvents = [event_types.GENERATION_STOPPED, event_types.GENERATION_ENDED, event_types.CHAT_CHANGED];
    const chunkEvents = [event_types.CHARACTER_MESSAGE_RENDERED];

    showEvents.forEach(e => eventSource.on(e, showTypingIndicator));
    hideEvents.forEach(e => {
        eventSource.on(e, () => {
            typingCharacters.clear();
            hideTypingIndicator();
            refreshPreview();
        });
    });
    chunkEvents.forEach(e => eventSource.on(e, handleMessageChunk));

    // Streaming token event - trigger sounds when streaming starts
    eventSource.on(event_types.STREAM_TOKEN_RECEIVED, handleStreamToken);

    // Hide user typing indicator when message is sent
    eventSource.on(event_types.MESSAGE_SENT, hideUserTypingIndicator);

    // Character list may load after this extension
    eventSource.on(event_types.APP_READY, () => { syncCustomTextUI(); refreshPreview(); });

    loadCustomTexts().then(() => { syncCustomTextUI(); refreshPreview(); });
    eventSource.on(event_types.CHAT_CHANGED, () => { draftedCharAvatar = null; syncCustomTextUI(); refreshPreview(); });
    eventSource.on(event_types.PERSONA_CHANGED, () => { syncCustomTextUI(); refreshPreview(); });
    eventSource.on(event_types.GROUP_MEMBER_DRAFTED, (chId) => { draftedCharAvatar = characters[chId]?.avatar ?? null; });

    // User typing indicator - listen to keydown events (for backspace detection)
    const textarea = document.getElementById('send_textarea');
    if (textarea) {
        textarea.addEventListener('keydown', showUserTypingIndicator);
    }

    // Apply mobile mode on load
    updateMobileMode(settings.mobileMode);
})();

