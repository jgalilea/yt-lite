<div align="center">
  <img src="icons/icon.svg" alt="Stillwatch icon: an outlined red play triangle on a dark rounded square" width="96">
  <h1>Stillwatch for YouTube</h1>
  <p><strong>A calmer, minimal YouTube with your settings applied every time: no Shorts, no social clutter, original titles and audio.</strong></p>
  <p><a href="#install"><strong>Install</strong></a> · <a href="#configuration">Configuration</a> · <a href="#limitations">Limitations</a></p>
</div>

Stillwatch is a small Manifest V3 browser extension for Brave and other Chromium browsers. It replaces a general-purpose extension like Enhancer for YouTube (about 1.8 MB) with only the tweaks that are always wanted: about 42 KB in total, icons included, with no dependencies, no build step and no extension permissions beyond running on `www.youtube.com`.

Ads are left to a dedicated blocker (uBlock Origin or Brave Shields) and sponsor segments to SponsorBlock, so Stillwatch doesn't duplicate them.

## What it does

### Playback

- **1080p by default.** If a video has no 1080p, it picks the best quality below it.
- **1.4× speed at the start of every video**, and still adjustable: YouTube's own menu and shortcuts work, and Stillwatch adds a speed button to the player. Scroll over it to change speed in 0.1 steps (0.25× to 4×), click it to switch between 1× and 1.4×. After a mid-roll ad, your chosen speed comes back. Live streams are left at normal speed.
- **60 % volume at the start of every video**, which you can change while it plays.
- **Theater mode** and **dark theme** by default.
- **Picture-in-picture button** in the player controls.
- **Original language everywhere.** Video titles, descriptions and the audio track stay in the language the video was made in, instead of YouTube's automatic translations and AI dubbing.

### Navigation

- **Subscriptions is the home page**, as a plain newest-first list without the "Más relevantes" (Most relevant) shelf. Opening `youtube.com` or clicking the logo takes you there. The "Inicio" (Home) entry in the side menu still opens the regular home feed.
- **Channels open on their Videos tab** when you click a channel name or avatar.
- **"Historial" (History) button** in the compact side menu, right below Subscriptions, matching the other icons (its name shows on hover). The expanded menu already has History inside the "Tú" (You) group, so it is only added there if YouTube doesn't show one.
- **Shorts links open as normal videos** (`/shorts/ID` becomes `/watch?v=ID`).

### Layout

- **More compact video grid on large screens.** On the home page, Subscriptions and a channel's Videos tab, the number of columns grows with the window width (4 columns from 1390 px, up to 8 from 2590 px), so thumbnails stay around 285–330 px wide instead of stretching. Below 1390 px YouTube's own layout is kept. The breakpoints are in [`src/style.css`](src/style.css).

### Hidden

| Area | What disappears |
|---|---|
| Shorts | Shelves, Shorts in feeds and search, the menu entry and the channel tab |
| Social | Community posts, Hype (button and feed badges), "Unirse" (Join), "Gracias" (Thanks), membership offers, live chat |
| Shopping | Products, merch, tickets and the channel "Tienda" (Store) tab |
| Below the video | "Compartir" (Share), "Clip" and "Descargar" (Download), also from the "…" menu; like/dislike, Save, "Preguntar" (Ask) and "…" remain |
| Player | End-screen cards, info cards and the suggestions grid at the end of a video |
| Feeds | The category chip bar, Mixes and auto-generated playlists, Playables (games) |
| Header and menu | Voice search, and the side menu's "Más" (More) group: Explore links (music, live, gaming, podcasts…), "More from YouTube" (Premium, Music, Kids…), games and channel memberships. On older menu layouts, the Explore and More from YouTube sections and the legal footer |

Comments are left alone. The sort chips on a channel's Videos tab (Latest, Popular, Oldest) are kept, because they are useful.

## Install

Stillwatch isn't published in an extension store. You load it straight from its folder.

1. Get the code:

   ```sh
   git clone https://github.com/jgalilea/yt-stillwatch
   ```

2. Open `brave://extensions` (or `chrome://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the `yt-stillwatch` folder.
4. Reload any open YouTube tabs.

The dark theme is stored in YouTube's preferences cookie. If the first page you open is still light, reload it once.

## Updating

```sh
cd yt-stillwatch && git pull
```

Then click the reload button (↻) on Stillwatch for YouTube in `brave://extensions` and reload your YouTube tabs. There's no need to remove and re-add it.

## Configuration

Behaviour is set in the `CONFIG` block at the top of [`src/main.js`](src/main.js). Edit it, then reload the extension as in [Updating](#updating).

| Setting | Default | What it does |
|---|---|---|
| `quality` | `'hd1080'` | Highest quality to pick (`'hd720'`, `'hd1440'`, `'hd2160'`…) |
| `speed` | `1.4` | Speed at the start of each video |
| `speedStep` | `0.1` | Step when scrolling over the speed button |
| `speedMin` / `speedMax` | `0.25` / `4` | Limits for the speed button |
| `volume` | `60` | Volume (0–100) at the start of each video |
| `theater` | `true` | Theater mode by default |
| `dark` | `true` | Dark theme |
| `pip` | `true` | Picture-in-picture button |
| `shortsToWatch` | `true` | Open Shorts links as normal videos |
| `homeToSubs` | `true` | `youtube.com` and the logo go to Subscriptions |
| `channelVideos` | `true` | Channels open on their Videos tab |
| `originalTitles` | `true` | Original titles and descriptions |
| `originalAudio` | `true` | Original audio track instead of dubbing |
| `hideThanks` | `true` | Hide Thanks, Hype, Join, Share, Clip and Download |
| `historyEntry` | `true` | Add History to the side menu |

Everything in the [Hidden](#hidden) table except those buttons is plain CSS in [`src/style.css`](src/style.css). Each block has a comment; delete a block to bring that element back.

## Privacy

- The extension asks for no permissions. It only runs on `https://www.youtube.com/*`.
- It talks to no server other than YouTube. The one network request it makes is to YouTube's own public `oembed` endpoint, to get the original title of videos shown in lists. The original title and description of the video you're watching come from data the player already has.
- Original titles are cached in `youtube.com`'s local storage (key `stillwatch-titles`, at most 1,500 titles, each kept for 3 days), so revisiting a feed doesn't repeat the requests.
- It sets two YouTube cookies on `youtube.com`, the same ones YouTube sets when you change these options yourself: `PREF` (dark theme) and `wide` (theater mode).

## Limitations

- **YouTube changes its page often.** Hiding things depends on YouTube's element names, so after a redesign something may reappear. When that happens, the fix is usually a selector in `src/style.css`.
- **Some buttons are matched by their text.** Thanks, Hype, Join, Share, Clip and Download have no stable identifier, so they are recognised by their label in Spanish or English only. With YouTube in another language they stay visible.
- **The Videos tab is found by its name** ("Vídeos" or "Videos"). If it can't be found, Stillwatch loads the channel's `/videos` page directly, which is slower.
- **Original audio uses YouTube's internal player API**, which is undocumented and could change.
- **Titles in lists are fixed one request at a time** (at most 4 in parallel), so a video you haven't seen in the last 3 days can briefly show the translated title first.
- Developer-mode extensions can make the browser show an occasional reminder banner. It's harmless.

## Project layout

```
manifest.json     Extension manifest (Manifest V3)
src/main.js       Player settings, redirects, original titles/audio, added buttons
src/style.css     Everything that's hidden, plus styles for the added buttons
icons/            Icon source (icon.svg) and the PNG sizes the browser uses
```

`main.js` runs in the page's own context (`"world": "MAIN"`) so it can use YouTube's player API, and it follows YouTube's in-page navigation through its `yt-navigate-finish` event instead of polling.

To regenerate the PNG icons after editing `icons/icon.svg`:

```sh
for s in 16 32 48 128; do rsvg-convert -w $s -h $s icons/icon.svg -o icons/icon-$s.png; done
```

## License

No license has been chosen yet.
