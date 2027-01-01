# In Her Garden — a walkable birthday garden

A 3D flower garden you walk through with your finger (phone) or the scroll wheel (laptop).
Based on [her-garden](https://github.com/Argupta99/creative-code-reels/tree/main/her-garden) (React + Three.js / React Three Fiber).

The walk has three parts, in this order:

1. **Her photos first** — eight framed photos on posts along both sides of the path. She sees every photo as she walks forward; each photo counts up ("Photo 3 of 8") and she can tap any frame to see it big.
2. **Happy Birthday** — a cloth banner across the path that reads "Happy Birthday, NAME".
3. **The cake in the clearing** — the cake on a small round table, and her hero photo on a wooden stand behind it. There is no tent, so the sky stays open for the fireworks.
   - Cute animals sit around the cake: rabbits, cats and dogs of different breeds. When she comes near, they look at her, clap their paws and sing "Happy Birthday" in their own language (bow-wow, meow, squeak-squeak), with their mouths and heads moving to the tune. Tap an animal and it hops and calls out in its own voice. The sounds are made by the browser, so they need no audio files.
   - She presses **Blow** (or taps **Mic** and really blows into the phone).
   - The candles waver and go out.
   - Fireworks burst in the sky, her hero photo lights up and sparkles, the sky turns to a starry night with the moon, and a card with your message fades in.

## Run it

You need Node.js 18+.

```shell
cd birthday-garden
npm install
npm run dev
```

Open the link Vite prints (usually http://localhost:5173).

Phones start on the "low" quality setting so the walk stays smooth.
Add `?q=medium` or `?q=high` to the link to change it.
Add `?night&blow` to the link to preview the full night look with fireworks straight away.

## Phone controls

- Swipe up to walk forward, swipe down to walk back. The walk glides on after your finger lifts.
- Swipe sideways to look left and right.
- Tap a photo frame to open the picture. Use the arrows to move through all of them.
- Tap an animal around the cake: it hops and says hello in its own voice.
- Tap **Blow** on the cake card to blow the candles. Tap **Mic** to blow with your breath (the browser asks for microphone permission; it works on HTTPS or localhost). If the mic is blocked, the **Blow** button always works.

## Add her photos

Put her pictures in `public/photos/` and name them:

```
public/photos/photo-1.jpg
public/photos/photo-2.jpg
...
public/photos/photo-8.jpg
```

- `jpg`, `jpeg`, `png` and `webp` all work.
- Photos are centre-cropped to 4:5. Portrait or square photos look best.
- The first photo (`photo-1`) is also her hero photo on the stand behind the cake. To pick another one, change `HERO_PHOTO` in `src/story/config.js`.
- If a photo is missing, a soft placeholder card shows instead, so the site still runs.

## Make it yours

| What to change | Where |
| Her name, the photo captions, your message and the hero photo | `src/story/config.js` |
| Where the frames, banner, cake and photo stand are | `src/story/layout.js` |
| The night change, moon and fireworks timing | `src/World.jsx` (`Clock`) |
| The cake, candles and flames | `src/story/Cake.jsx` |
| The singing animals around the cake | `src/story/pals.js`, `src/story/CakePals.jsx`, `src/story/animalSong.js` |
| The photo stand and the sparkling hero photo | `src/story/PhotoStand.jsx` |
| The Happy Birthday banner | `src/story/BirthdaySign.jsx` |
| The fireworks | `src/story/Fireworks.jsx` |
| The photo frames | `src/story/MemoryFrames.jsx` |
| Text on screen, the blow buttons and mic blowing | `src/ui/Overlay.jsx` |
| Touch walking, camera turns, look-at points | `src/camera/CameraDirector.jsx` |

## Files

- `src/story/` — the birthday story: config, layout, photo loader, gallery frames, banner, photo stand, cake, singing animals, fireworks
- `src/world/`, `src/garden/`, `src/flowers/`, `src/creatures/` — the valley from the reference garden
- `src/camera/` — the walk camera and touch controls
- `src/ui/`, `src/styles.css` — the overlay and its styles
- `src/night/` — the sky/time-of-day, night grade, fireflies and night flowers; also the original reel mode (`?reel`), kept from the reference
