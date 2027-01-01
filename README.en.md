# Anizium for webOS

[Türkçe](README.md) · **English** · [Install with an AI assistant](#install-with-an-ai-assistant) · [Download the latest release](https://github.com/mert-ayhan/anizium-webos/releases/latest)

An independent [Anizium](https://anizium.co/) client for LG webOS TVs with a Turkish interface. Search the catalogue, switch profiles, manage your watchlist and resume episodes with the TV remote. You can turn off your computer after installation.

One package is built for every webOS TV release since webOS 1 in 2014. See [which releases were tested](#supported-releases). You need an internet connection and an Anizium account. Anizium manages profiles, subscriptions and content access. This is a community project independent of Anizium and LG.

## Screenshots

Captured on an LG webOS TV using a sample viewing history and search query.

[![Home screen with the Continue Watching row, episode numbers and progress bars](docs/screenshots/home.jpg)](docs/screenshots/home.jpg)

| Season and episode selection | Search results |
| :---: | :---: |
| [![Demon Slayer season tabs with episode three selected](docs/screenshots/episodes.jpg)](docs/screenshots/episodes.jpg) | [![Series and films matching a search for Dragon Ball](docs/screenshots/search.jpg)](docs/screenshots/search.jpg) |

## Supported releases

| webOS | TV year | How it was tested |
| --- | --- | --- |
| 6 | 2021 | On a real TV with real episodes |
| 2, 3, 4, 5 | 2015–2020 | On a computer with a browser engine and Node.js version of the same generation. The interface used synthetic data and the local service used Anizium's servers |
| 1 | 2014 | On a computer, local service only |
| 22 and later | 2022+ | On a computer with current Chromium and Node.js |

Video playback has not been confirmed on a real TV other than webOS 6. If you try one, please report the TV model, webOS version and result under [Issues](https://github.com/mert-ayhan/anizium-webos/issues). Older models may not play 4K or high-bitrate video. Choose a lower option under **Kalite** in that case.

## Install with an AI assistant

1. Connect your TV and computer to the same network. On the TV, open LG's **Developer Mode** app, sign in and enable **Dev Mode Status**. Restart the TV if prompted. [LG's setup guide](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) shows these steps with screenshots.
2. Reopen Developer Mode, turn on **Key Server** and note the TV's IP address. Keep your pairing passphrase and account passwords out of the chat.
3. Copy the prompt below, replace `<TV_IP>` with the local IP address displayed on the TV and give it to an AI assistant that can run terminal commands on your computer.

```text
Install and launch Anizium for webOS on my LG webOS TV at <TV_IP>.
Developer Mode and Key Server are on. My computer and TV share a network.

Download the latest stable .ipk and SHA256SUMS from
https://github.com/mert-ayhan/anizium-webos/releases/latest
Verify the IPK's SHA-256 checksum. Stop if it doesn't match.

Check for the LG webOS CLI on my computer and install it if needed.
Use only the TV address I provided. Reuse a working pairing if available.
If pairing is needed, guide me through entering the passphrase in my own
terminal. Keep it out of chat. I'll sign in to Anizium on the TV myself.

If the app is installed, update it in place without uninstalling it.
Launch co.anizium.tv and verify that it is running on the TV. Report the
installed version and result. For any step you can't perform directly,
give me the command to run.
```

When the app opens, sign in to Anizium on the TV if prompted. You can turn off your computer after installation.

## Manual installation

1. Download `co.anizium.tv_1.1.0_all.ipk` from **Assets** on the [release page](https://github.com/mert-ayhan/anizium-webos/releases/latest).
2. Connect your TV and computer to the same network. Follow [LG's Developer Mode guide](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) and restart the TV if prompted.
3. On your computer, run the commands below with the [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-introduction). Choose **add** in the setup wizard. Use `lgtv` as the device name, the IP address shown on the TV, port `9922` and username `prisoner`.

```sh
ares-config --profile tv
ares-setup-device
```

4. Turn on **Key Server** in the TV's Developer Mode app. Enter the passphrase shown on your TV when the first command prompts you. Run the install command from the folder containing the IPK.

```sh
ares-novacom --device lgtv --getkey
ares-install --device lgtv co.anizium.tv_1.1.0_all.ipk
ares-launch --device lgtv co.anizium.tv
```

**To update**, close the running app with `ares-launch -d lgtv -c co.anizium.tv` and install the new IPK. Uninstalling can erase the saved session. Check the Developer Mode timer on the TV and use **EXTEND** before the session expires.

## Continue Watching

- The **İzlemeye Devam Et** card and banner show the season and episode that OK will open. The bar shows progress for that episode.
- The app saves your position to Anizium when you pause or leave, and roughly every 30 seconds during playback. The TV briefly hides video and mutes audio while seeking to the saved position.
- Finishing an episode selects the next unwatched one, including across seasons. If you watch the finale early, you can still return to skipped episodes.
- Once you finish all published episodes, the series leaves Continue Watching. Your viewing history stays intact. To replay an episode, find the series and select the episode under **Detaylar**.

## Remote controls

| Button | Catalogue | Player |
| --- | --- | --- |
| Left / Right | Select a card or button | Seek 10 seconds, or hold for 30-second steps |
| Up / Down | Switch rows | Open audio, subtitles, quality and source options |
| Up | Move from a Continue Watching card to the top buttons | Skip the intro when the prompt appears |
| OK | Select or open the keyboard | Pause, play or confirm a menu choice |
| Channel + / − | — | Next or previous episode |
| Back | Previous screen | Close the menu or leave playback |

## Build from source

Use Node.js 22.14 or later and npm. From the repository root, run

```sh
npm ci
npm test
npm run package
```

The IPK is written to `dist/`. With a paired target named `lgtv`, use `npm run install-tv` and `npm run launch`. Tests use synthetic data. The optional `npm run check:provider` checks Anizium's live client and player page over the internet without a TV or a signed-in account.

## Privacy and troubleshooting

- The TV stores your session and selected profile. On a shared TV, sign out under **Profil → Oturumu Kapat**. Keep account details, IP addresses, pairing codes, network traces and signed media links out of issue reports.
- The local webOS service listens only on the TV's loopback interface (`127.0.0.1:18420`). It relays video and subtitle requests on the TV, plus Anizium API requests on webOS 1 to 3, and holds temporary links in memory.
- If playback fails, try **Kaynağı Değiştir** to switch sources. If the client fails to load, check your connection and look for a new release. Changes to Anizium's web scripts may require an updated compatibility check.

## License

The original project code is available under the [MIT license](LICENSE). See [third-party notices](THIRD_PARTY.md) for branding, scripts and media.
