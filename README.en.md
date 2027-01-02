# Anizium for webOS

[Türkçe](README.md) · **English** · [Install](#install) · [Update](#update) · [Troubleshooting](#troubleshooting) · [Download the latest release](https://github.com/mert-ayhan/anizium-webos/releases/latest)

An independent [Anizium](https://anizium.co/) client for LG webOS TVs with a Turkish interface. Search the catalogue, switch profiles, manage your watchlist and resume episodes with the TV remote. You can turn off your computer after installation.

You need an internet connection and an Anizium account. Anizium manages profiles, subscriptions and content access. This is a community project independent of Anizium and LG.

## Screenshots

Captured on an LG webOS TV using a sample viewing history and search query.

[![Home screen with the Continue Watching row, episode numbers and progress bars](docs/screenshots/home.jpg)](docs/screenshots/home.jpg)

| Season and episode selection | Search results |
| :---: | :---: |
| [![Demon Slayer season tabs with episode three selected](docs/screenshots/episodes.jpg)](docs/screenshots/episodes.jpg) | [![Series and films matching a search for Dragon Ball](docs/screenshots/search.jpg)](docs/screenshots/search.jpg) |

## Supported releases

One package is built for every webOS TV release since webOS 1 in 2014.

| webOS | TV year | How it was tested |
| --- | --- | --- |
| 6 | 2021 | On a real TV with real episodes |
| 2 | 2015 | On a virtual TV running LG's webOS 2.2.3 firmware, with real episodes |
| 3, 4, 5 | 2016–2020 | On a computer with a browser engine and Node.js version of the same generation |
| 22 and later | 2022+ | On a computer with current Chromium and Node.js |
| 1 | 2014 | On a computer, local service only |

Video playback has not been confirmed on a real TV other than webOS 6. If you try one, please report the TV model, webOS version and result under [Issues](https://github.com/mert-ayhan/anizium-webos/issues).

## Install

### Prepare the TV

1. Connect your TV and computer to the same network.
2. On the TV, open LG's **Developer Mode** app, sign in and enable **Dev Mode Status**. Restart the TV if prompted. [LG's guide](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app) shows these steps with screenshots.
3. Reopen Developer Mode, turn on **Key Server** and note the IP address on the screen.

Then choose one of the two methods below.

### Install with an AI assistant

Copy the prompt, replace `<TV_IP>` with the TV's IP address and give it to an AI assistant that can run terminal commands on your computer. Keep your pairing passphrase and account passwords out of the chat.

```text
Install and launch Anizium for webOS on my LG webOS TV at <TV_IP>.
Developer Mode and Key Server are on. My computer and TV share a network.

Download the latest stable .ipk and SHA256SUMS from
https://github.com/mert-ayhan/anizium-webos/releases/latest
Verify the IPK's SHA-256 checksum. Stop if it doesn't match.

Check for the LG webOS CLI (npm package @webos-tools/cli) on my computer
and install it if needed. Use only the TV address I provided. Reuse a
working pairing if available. If pairing is needed, guide me through
entering the passphrase in my own terminal. Keep it out of chat.

If the app is installed, update it in place without uninstalling it.
Launch co.anizium.tv and verify that it is running on the TV. Report the
installed version and result. I'll sign in to Anizium on the TV myself.
For any step you can't perform directly, give me the command to run.
```

### Manual installation

1. Install Node.js 20 or later and the [webOS CLI](https://webostv.developer.lge.com/develop/tools/cli-introduction) on your computer.

   ```sh
   npm install -g @webos-tools/cli
   ares-config --profile tv
   ```

2. Add the TV. Choose **add** in the wizard. Use `lgtv` as the name, the TV's IP address, port `9922` and username `prisoner`.

   ```sh
   ares-setup-device
   ```

3. Pair with the TV. Enter the passphrase from the Developer Mode screen when prompted.

   ```sh
   ares-novacom --device lgtv --getkey
   ```

4. Download `co.anizium.tv_1.1.4_all.ipk` from **Assets** on the [latest release](https://github.com/mert-ayhan/anizium-webos/releases/latest). Install and open it from the download folder.

   ```sh
   ares-install --device lgtv co.anizium.tv_1.1.4_all.ipk
   ares-launch --device lgtv co.anizium.tv
   ```

When the app opens, sign in to Anizium on the TV. You can now turn off your computer.

## Update

The app doesn't update itself. Install the new version over the old one. **Don't uninstall the app**, because that can erase your saved session.

To hear about new versions, turn on **Watch → Custom → Releases** on GitHub.

### Update with an AI assistant

Turn on the TV and open its Developer Mode app. Copy the prompt and replace `<TV_IP>` with the address on the Developer Mode screen.

```text
Update Anizium for webOS (co.anizium.tv) on my LG webOS TV to the latest
release. The TV is at <TV_IP>. It is on, Developer Mode is enabled, and my
computer is on the same network. This computer was paired with it before.

First use the LG webOS CLI (npm package @webos-tools/cli) to read the
version installed on the TV. If the saved device has a different IP
address, change only its address. If pairing fails, guide me through
turning on Key Server and entering the passphrase in my own terminal.
Keep the passphrase out of chat.

Compare it with the latest stable release at
https://github.com/mert-ayhan/anizium-webos/releases/latest
If they match, install nothing and tell me. If the release is newer,
download the .ipk and SHA256SUMS and verify the IPK's SHA-256 checksum.
Stop if it doesn't match.

Close the running app and install the new IPK over it. Even if the install
fails, don't uninstall the app without asking me, as I could lose my
session. Launch the app, read the installed version again, and report the
old version, the new version and the important changes in the release notes.
```

### Manual update

Run these from the folder containing the new IPK.

```sh
ares-launch --device lgtv --close co.anizium.tv
ares-install --device lgtv co.anizium.tv_1.1.4_all.ipk
ares-launch --device lgtv co.anizium.tv
```

To see the installed version, run `ares-install --device lgtv --listfull` and find the `version` line under `co.anizium.tv`.

### Developer Mode time limit

Developer Mode stays on for a limited time. If the TV restarts after the time runs out, the mode turns off and **the app is removed from the TV**. Check the remaining time in the TV's Developer Mode app and press **EXTEND** before it ends. If the app has been removed, repeat the [installation](#install).

## Usage

### Remote controls

| Button | Catalogue | Player |
| --- | --- | --- |
| Left / Right | Select a card or button | Seek 10 seconds, or hold for 30-second steps |
| Up / Down | Switch rows | Open audio, subtitles, quality and source options |
| Up | Move from a Continue Watching card to the top buttons | Skip the intro when the prompt appears |
| OK | Select or open the keyboard | Pause, play or confirm a menu choice |
| Channel + / − | — | Next or previous episode |
| Back | Previous screen | Close the menu or leave playback |

### Continue Watching

- The **İzlemeye Devam Et** card and banner show the season and episode that OK will open. The bar shows progress for that episode.
- The app saves your position to Anizium when you pause or leave, and roughly every 30 seconds during playback. The TV briefly hides video and mutes audio while seeking to the saved position.
- Finishing an episode selects the next unwatched one, including across seasons. If you watch the finale early, you can still return to skipped episodes.
- Once you finish all published episodes, the series leaves Continue Watching. Your viewing history stays intact. To replay an episode, find the series and select the episode under **Detaylar**.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| **Anizium istemcisi yüklenemedi** (client failed to load) | Check your internet connection and select **Tekrar Dene**. If it continues, [update the app](#update). A new version may be needed when Anizium changes its scripts. |
| Video doesn't start or keeps stopping | Switch sources with **Kaynağı Değiştir** on the error screen, or **Kaynak** in the player menu. Older models may not play 4K or high-bitrate video, so try a lower option under **Kalite**. |
| The **Teknik ayrıntı** box says **DNS yok**, **TCP yok** or **TLS yok** (no DNS, TCP or TLS) | The TV can't connect to the video server. Try connecting the TV to your phone's mobile hotspot. If the video plays there, the problem is in your home network or internet provider, so restart the router and check its DNS setting. |
| The **Teknik ayrıntı** box shows an older version than the one you installed | The TV still has the old version in memory. Unplug the TV for 10 seconds. From 1.1.4 on, a newly installed version replaces the old one by itself when the app opens. |
| **Yerel TV servisi zaman aşımına uğradı** (local service timed out) | Press OK to retry. If it continues, restart the TV. First check that your Developer Mode time hasn't run out. |
| The computer can't reach the TV | Check that the TV is on and on the same network. If its IP address changed, choose **modify** in the `ares-setup-device` wizard. Turn on **Key Server** and pair again if needed. |
| The app disappeared from the TV | Your [Developer Mode time](#developer-mode-time-limit) may have run out. Enable it again and reinstall the app. |

If the problem continues, open an [issue](https://github.com/mert-ayhan/anizium-webos/issues) with the TV model, webOS version, app version and the error on the screen. If a **Teknik ayrıntı** (technical details) box appears, add a photo of it. It stays for 10 seconds. The box never shows your session or video links. Leave out account details, IP addresses, pairing codes, network traces and signed media links.

## Privacy

- The TV stores your session and selected profile. On a shared TV, sign out under **Profil → Oturumu Kapat**.
- The local webOS service listens only on the TV's loopback interface (`127.0.0.1:18420`). It relays video and subtitle requests on the TV, plus Anizium API requests on webOS 1 to 3, and holds temporary links in memory.

## Build from source

Use Node.js 22.14 or later and npm. From the repository root, run

```sh
npm ci
npm test
npm run package
```

The IPK is written to `dist/`. With a paired target named `lgtv`, use `npm run install-tv` and `npm run launch`. Tests use synthetic data. The optional `npm run check:provider` checks Anizium's live client and player page over the internet without a TV or a signed-in account.

## License

The original project code is available under the [MIT license](LICENSE). See [third-party notices](THIRD_PARTY.md) for branding, scripts and media.
