# Parts Bin V5 source code

This is the source code for Parts Bin 5.0.2, a free and open source inventory app for makers.

Just want to use the app? Download it from https://printlab3d-official.github.io

## What's in here

- `web` is the app itself (plain HTML, CSS and JavaScript)
- `src-tauri` is the Windows desktop shell, made with Tauri and Rust
- `connector` is the optional Claude connector
- `scripts` has a few checks, like the one that makes sure no unexpected network code gets added

## Building it

You need Node.js, Rust and the Tauri requirements for Windows.

1. Run `npm install` in this folder
2. In `src-tauri/tauri.conf.json`, set `createUpdaterArtifacts` to `false` (official updates are signed with a private key that isn't in this repo)
3. Run `npm run build`

Run `npm run dev` to try it without building an installer.

## Licence

GPL-3.0, see the LICENSE file. If you share a changed version, it has to stay open source under the same licence.
