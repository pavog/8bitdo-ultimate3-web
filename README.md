# 8bitdo-ultimate3-web

A web page that shows, backs up and changes the profiles of the **8BitDo Ultimate 3-mode Controller for Xbox**.
It runs in the browser and needs no installation.
It speaks English and German.

**[Open the page](https://www.paulvogel.me/8bitdo-ultimate3-web/)**

![A profile with one unsaved change](docs/screenshot.png)

This is an unofficial project and has nothing to do with 8BitDo.

## What it does

- **Home:** shows live what arrives from the buttons, sticks and triggers, and counts which buttons you have tested.
- **Profiles:** changes what the buttons send and the names of the profiles.
- **Backups:** keeps the state from before every change, restores it, and saves it as a file.
- **Demo:** runs the four motors, one at a time, in patterns, or while you press LT and RT.

"See an example" shows a made-up controller, on which everything works in every browser, saving too.

## What you need

- a Mac with Chrome or Edge, because other browsers have no access to USB devices
- the controller on its cable, switched on with the Xbox button

Windows and Linux do not work: their drivers do not let go of the controller.
Phones and tablets show only the example.

## Good to know

- The controller has separate profiles for the cable and for Bluetooth.
  This page only changes the ones for the cable.
- Sticks, triggers, vibration and the other options of a profile are only shown.
  Their meaning comes from a sibling model and is not confirmed for this controller.
- Before every change, the page makes a backup, and afterwards it reads the controller and compares.
  If the connection breaks while it saves, it looks after the next connection what the controller has kept, and says so.
- Connecting, testing the buttons, testing the vibration and saving were tried on a controller.
  Restoring a backup, undoing and what happens when the connection breaks were only tested with a simulated one so far.
- Backups stay in the browser.
  The page sends nothing anywhere: its security policy forbids the browser every connection.
- The page does not update the firmware.

## Run it yourself

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
```

```bash
npm run build
```

```bash
npm run preview
```

Then open the address that it shows in Chrome.

## Develop it

| Command | What it does |
|---|---|
| `npm run dev` | starts the page and shows every change at once |
| `npm run check` | checks the types |
| `npm test` | tests the protocol and the state with a simulated controller |
| `npm run test:browser` | builds the page and tests it in Chrome, which has to be installed |

The page is made with [Svelte](https://svelte.dev) and TypeScript.
Every push to `main` is checked and published on GitHub Pages.
The protocol and what is known about it are described in [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Thanks and license

This project started from [8bitdo-ultimate2-linux](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux) by Miguel Sanz, and the drawing of the controller is partly from there.
[8bitdo-3E-customuGui](https://github.com/man33li/8bitdo-3E-customuGui) and [8bitdo-gyro](https://github.com/AriesAlex/8bitdo-gyro) showed how sibling models are configured over USB.

It is available under the [MIT License](LICENSE).
