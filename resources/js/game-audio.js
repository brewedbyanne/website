/*
 * Sound for the kids' games (Make Way!, Word Mine, Monster Maze, Car Coder, Story Bot, Switching
 * Yard and Memory Flip), kept working on iPads. Each game page loads this before its own script.
 *
 * A game makes its sound effects and plays its voice clips through one Web Audio "context". An
 * iPad only lets a context start from a tap, and it stops the context whenever the app goes to
 * the background, the screen locks or something else takes the speaker (a call, Siri, an alarm,
 * a video in another app). Afterwards the context says "suspended", or "interrupted" (a state
 * only Safari has), and after a long time away it can even say "running" while making no
 * sound at all. Until December 2026 the games only restarted a "suspended" one, so the sound
 * could vanish until the Home Screen app was closed all the way and opened again.
 *
 * So after the page has been hidden or interrupted, or if the context's clock has stopped, the
 * next tap anywhere swaps in a brand-new context. That's cheap: sound effects are made on the
 * fly, and clips are kept as decoded recordings, which play in any context.
 *
 *   gameAudio.wake()  from a tap or key press: brings the sound back if it needs it
 *   gameAudio.get()   for a sound that plays later (a jingle when a level ends, thunder)
 *
 * Both return the context to play through, or null if the browser has no Web Audio.
 */
window.gameAudio = (function () {
    'use strict';

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    let audio = null;
    let stale = false; // hidden or interrupted since it last worked, so start fresh on the next tap
    let replacedAt = -Infinity;
    let clock = null; // the context's clock and the real one, as read on the last tap

    const quietly = promise => {
        if (promise && promise.catch) {
            promise.catch(() => { });
        }
    };

    function replace() {
        const old = audio;
        const made = new AudioContext();
        audio = made;
        made.addEventListener('statechange', () => {
            if (made !== audio) {
                return;
            }
            if (made.state === 'interrupted') {
                stale = true;
            } else if (made.state === 'running' && !stale) {
                clock = { audio: made, wall: performance.now(), time: made.currentTime };
            }
        });
        stale = false;
        clock = null;
        replacedAt = performance.now();
        if (old && old.state !== 'closed') {
            // Not straight away: a voice clip may still be decoding with it
            setTimeout(() => quietly(old.close()), 3000);
        }
    }

    // It says "running", but its clock has fallen behind since the last tap: an iPad bug after a
    // long time in the background. (A working clock keeps time with the real one.)
    function stuck(now) {
        return clock && clock.audio === audio && audio.state === 'running' && now - clock.wall > 3000 &&
            (audio.currentTime - clock.time) * 1000 < (now - clock.wall) / 2;
    }

    // Is this running inside a tap? Only then can a new context start. (Browsers without
    // navigator.userActivation are trusted to call wake from taps, which the games do.)
    function inTap() {
        return !navigator.userActivation || navigator.userActivation.isActive;
    }

    function wake() {
        if (!AudioContext) {
            return null;
        }
        const now = performance.now();
        if (!audio || audio.state === 'closed' ||
            ((stale || stuck(now)) && inTap() && now - replacedAt > 1000)) {
            replace();
        }
        if (audio.state !== 'running') {
            quietly(audio.resume());
        }
        clock = audio.state === 'running' && !stale ? { audio, wall: now, time: audio.currentTime } : null;
        return audio;
    }

    function get() {
        if (!AudioContext) {
            return null;
        }
        if (!audio) {
            replace(); // made outside a tap it waits, quiet, until the next one starts it
        } else if (audio.state === 'suspended' && !stale) {
            quietly(audio.resume());
        }
        return audio;
    }

    // Going away: let go of the speaker, and start fresh on the first tap back
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && audio) {
            stale = true;
            if (audio.state === 'running') {
                quietly(audio.suspend());
            }
        }
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted && audio) {
            stale = true;
        }
    });

    // Any tap or key press brings the sound back, even one the game itself makes no sound for
    ['touchend', 'pointerup', 'click', 'keydown'].forEach(type => {
        document.addEventListener(type, () => {
            if (audio) {
                wake();
            }
        }, { capture: true, passive: true });
    });

    return { wake, get };
})();
