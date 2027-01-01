# Third-party components

Anizium for webOS is an independent client. The project MIT license covers the
original code in this repository. Anizium's name, logo, web client,
catalogue and media remain with their respective owners.

The TV downloads Anizium's web client over HTTPS at runtime. The app uses only
its request functions and verifies them against a pinned SHA-256 digest before
loading them. This code and any catalogue or video data are excluded from the
Git tree and the IPK.

The IPK includes the following dependencies, built from the versions in
`package-lock.json`. Their notices and license texts are in `app/NOTICES.txt`
inside the installed application.

| Component | License | Use |
| --- | --- | --- |
| [jQuery](https://jquery.org/license/) | MIT | Browser integration |
| [core-js](https://github.com/zloirock/core-js) | MIT | Standard features missing from older TV browsers |
| [Babel](https://github.com/babel/babel) | MIT | Helper functions in the compiled interface |

`service/ca.json` holds public root certificates for TVs whose own list is too old.
The webOS CLI, esbuild, Lightning CSS and Acorn are development tools. LG and webOS are
trademarks of their respective owners.
