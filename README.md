# 8bitdo-ultimate3-web

Test, configure and back up the **8BitDo Ultimate 3-mode Controller for Xbox** in the browser, without installing anything.
In English and German.

**[Open the page](https://pavog.github.io/8bitdo-ultimate3-web/)**

![Profiles: P1 is about to send LB](docs/screenshots/profiles.png)

No controller at hand? "See an example" lets you try every page with a made-up one.

This is an unofficial project and has nothing to do with 8BitDo.

## Features

| Page | What it does |
|---|---|
| **Home** | shows buttons, sticks and triggers live, and counts which of 16 buttons you have tested |
| **Profiles** | changes what each of the 20 buttons sends, including the paddles P1 and P2, and names the 3 profiles |
| **Backups** | keeps the state from before every change, restores it, and saves it as a file |
| **Demo** | runs the 4 motors one at a time, in 7 patterns, or while you press LT and RT |

| Home | Backups | Demo |
|---|---|---|
| ![Home: P1 arrives as A](docs/screenshots/home.png) | ![Backups: what restoring would change](docs/screenshots/backups.png) | ![Demo: RT vibrates while it is pressed](docs/screenshots/demo.png) |

## Requirements

| | Your controller | Example |
|---|---|---|
| Mac with Chrome or Edge | yes, on the cable | yes |
| Mac with another browser | no, it has no access to USB devices | yes |
| Windows, Linux | no, the driver of the system keeps the controller | yes |
| Phone, tablet | no | yes |

## How to use it

1. Plug in the controller with its cable and press the Xbox button, or it will only charge.
2. Click "Connect controller" and choose it in the list that the browser shows.
3. Under "Profiles", choose a profile, then a button in the drawing, then what it should send.
4. Click "Save".
   The page makes a backup first, and afterwards it reads the controller and compares.
5. On the controller, press the small button below the three lights until the light of your profile is on.
   Without this step, the profile has no effect.

## Limits

- Only the profiles for the cable can be changed, the ones for Bluetooth are separate.
- Sticks, triggers, vibration and the other options of a profile are only shown, because their meaning is not confirmed for this controller.
- Backups stay in this browser until you save them as a file.
- The page sends nothing anywhere, its security policy forbids it.
- It does not update the firmware.
- Connecting, testing and saving were tried on a real controller.
  Restoring, undoing and a connection that breaks while saving were only tried with a simulated one.

## Development

You need [Node.js](https://nodejs.org) 22.12, 24, or 26 and newer.

```bash
npm install
npm run dev
```

The page is made with [Svelte](https://svelte.dev) and TypeScript:

| Folder | Content |
|---|---|
| `src/core` | messages, format of the profiles and vibration patterns, without any interface |
| `src/transport` | access to the controller through WebUSB |
| `src/example` | the example controller |
| `src/state` | connection, unsaved changes, backups and settings |
| `src/app` | what is around every page: menu, messages and settings |
| `src/pages` | the pages, each in a folder of its own |
| `src/drawing` | the drawing of the controller |
| `src/components` | parts that several pages use |
| `src/texts` | all texts in English and German |
| `tests`, `e2e` | tests without and with a browser |

How the controller talks over USB is described in [docs/PROTOCOL.md](docs/PROTOCOL.md).
Every push to `main` is checked and published on GitHub Pages.

## Credits and license

This project started from [8bitdo-ultimate2-linux](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux) by Miguel Sanz, and the drawing of the controller is partly from there.
[8bitdo-3E-customuGui](https://github.com/man33li/8bitdo-3E-customuGui) and [8bitdo-gyro](https://github.com/AriesAlex/8bitdo-gyro) showed how sibling models are configured over USB.

[MIT License](LICENSE)
