# Third-party components

Anizium for webOS is an independent client. The project MIT license covers the
original code in this repository. Anizium's name, logo, web client, player
scripts, catalogue and media remain with their respective owners.

The TV downloads Anizium's web client and player scripts over HTTPS at runtime.
The adapter verifies the selected client code and the player script against
pinned SHA-256 digests before applying webOS compatibility changes in memory.
These scripts and any catalogue or video data are excluded from the Git tree
and the IPK.

The IPK includes the following dependencies, built from the versions in
`package-lock.json`. Their notices and license texts are in `app/NOTICES.txt`
inside the installed application.

| Component | License | Use |
| --- | --- | --- |
| [jQuery](https://jquery.org/license/) | MIT | Browser integration |
| [Artplayer](https://github.com/zhw2590582/ArtPlayer) | MIT | Player UI, compiled for Chromium 79 |
| [hls.js](https://github.com/video-dev/hls.js) | Apache-2.0 | HLS playback, compiled for Chromium 79 |
| [Sucrase](https://github.com/alangpierce/sucrase) | MIT | Player syntax compatibility, bundled for Node 8 |
| lines-and-columns, @jridgewell/gen-mapping, resolve-uri, sourcemap-codec and trace-mapping | MIT | Sucrase dependencies |
| ts-interface-checker | Apache-2.0 | Sucrase dependency |

The webOS CLI, esbuild and Acorn are development tools. LG and webOS are
trademarks of their respective owners.
