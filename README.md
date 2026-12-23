### npChatbot for Serato DJ Pro & Twitch

#### Visit the npChatbot project website <a href="https://www.npchatbot.com">here</a>!

This repo contains the source code the npChatbot desktop software for PC & Mac.

npChatbot is a utility app for DJs who stream live on Twitch using Serato.  

Once downloaded, installed, and authorized with Twitch, npChatbot enables a series of interactive music discovery commands that allow your viewers to search your play history in real-time.  

npChatbot also has the option to authorize the app with your Spotify account, allowing you to create and update playlists of your DJ sets with each song you play, which you can easily share with your streaming community using the included <strong>!np playlist</strong> command.

The app is built and packaged with Electron, utilizing NodeJS, React, custom CSS, and a mix of both JavaScript and TypeScript.

<hr>

### Chat Commands:

You can view the full command list <a href="https://www.npchatbot.com/commands">here</a>.

#### `!np artist`

Reports how many times the artist of the currently playing song appears in saved
local play histories and the active stream during the rolling last 30 days:

> TestDJ has played Daft Punk 23 times in the last 30 days. Daft Punk is currently the 16th most played artist in this channel over the last 30 days.

Ranking uses the same 30-day plays and ownership rules as the count. The top
artist is described as "the most played artist"; other ranks use ordinals such as
"2nd" or "16th". Equal play counts share a rank and are described as "tied for":
two artists tied for first are followed by third place (1, 1, 3). Artists with no
qualifying plays are unranked.

Each play counts, including repeats and the current song. Matching ignores case
and extra whitespace, using the full artist credit before ` - ` in
`Artist - Title`; collaborations and featured artists are not split into separate
artists. Unidentifiable current artists produce an unavailable-data response.

The window uses individual track timestamps, not playlist save dates. Entries
with missing or invalid timestamps are excluded and logged. Seeded Serato times
are approximate. Copies with the same title and timestamp across histories and
the active stream count only once; repeated plays within a history remain counted.
Resumed sets with different reconstructed timestamps cannot reliably be deduplicated.

New histories record the Twitch channel. Older histories use their recorded Serato
DJ name when available; histories without either owner identifier are treated as
belonging to this app installation. Counts cover recorded local history only, not
all plays on Serato or Spotify. Database errors produce an error response, not zero.

#### `!np artists`

Lists up to five most played artists in the channel's recorded local history over
the rolling past 30 days:

> The 5 most played artists in @TestDJ's streams for the past 30 days are Daft Punk, Beastie Boys, Missy Elliott, The Chemical Brothers, and Busta Rhymes.

Only artists played at least twice qualify. Results are ordered by play count,
then most recent qualifying play for ties, with alphabetical order as a final
fallback. The list never exceeds five artists, even when counts are tied.
Responses contain names only and use the actual number returned, with singular
wording for one artist. If none qualify:

> No artists have been played at least twice in @TestDJ's streams over the past 30 days.

Uses the same full-credit artist matching, timestamp filtering, channel ownership
and snapshot deduplication rules as `!np artist`. Saved histories and the active
stream (including the current song) contribute, but no active playlist is required.
Artist display names use the spelling from their latest qualifying play. Database
errors produce an error response rather than an empty list. When OBS responses
are enabled, the introduction ends with a colon, followed by a blank line and
the comma-separated artist list with "and" before the final artist. For four or
five artists, an explicit line break after the third artist places the remaining
artists on the next line. Artist credits containing commas remain intact.

#### `!np rank`

Reports the current song's rank and play count across the same rolling 30-day
history used by `!np artist`, including the current play:

> One More Time by Daft Punk is the 16th most played song in this channel. It's been played 23 times in the past 30 days.

The first ` - ` separates the artist from the title. Artist credits retain
parentheses, brackets and internal hyphens. Parentheses/bracket tags are always
removed from the title for ranking, even when Auto ID cleanup is disabled.
For example, `Daft Punk - One More Time (Remix A)` and
`Daft Punk - One More Time [Remix B]` count as two plays of the same song.
Meaningful title subtitles are also removed; this is an accepted limitation.
Matching otherwise requires the same artist and cleaned title, ignoring case
and extra whitespace. Different artists or different cleaned titles stay separate.

Each distinct version play counts; copies of a play with the same raw title and
timestamp across snapshots count once. The existing resumed-history timestamp
limitation applies. Ranking uses competition ties (1, 1, 3), with "tied for"
wording, and first place is "the most played song". Songs with no qualifying plays
are unranked. Missing artist/title data produces an unavailable-data response.
Responses also appear in OBS when enabled.

<hr>

### Authorizing via Twitch:

When starting the app for the first time, choose Twitch in the Linked Accounts section on the left. After completing authorization, the account row will show Linked. Clicking an already-linked account starts its authorization workflow again.

<b>NOTE:</b> Most live-streamers on Twitch will typically use a second, dedicated chatbot account for utilities such as npChatbot, but the app can be configured to use your primary Twitch channel to receive npChatbot's responses.

If you're using a dedicated chatbot account for this app, the chatbot account <i>must</i> be set as a moderator for your primary channel in order for it to work.

<hr>

### User Credentials

Once authorized, you can then enter in your user credentials:

- Twitch Channel Name (your primary streaming channel)
- Twitch Chatbot Name (the account you've authorized npChatbot with)
- Serato Display Name (your Serato user profile name)

Use the Update button in the header to save credentials and preferences across all sections.

Authorization codes, tokens, and passwords should not be included in diagnostic logs.
Logs created by earlier versions may contain credentials; treat them as sensitive.
Discord webhook URLs are stored in the operating system credential store. Existing
URLs are migrated on startup or the next share; if storage is unavailable, the
app reports an error and retries later. Migration compacts the active user database,
but does not remove copies from backups, old logs, or previously distributed builds.
The current packaging configuration can include local `.env`, `server.key`, and
`server.cert` files. Do not distribute builds containing secrets: an Electron
archive does not keep its contents confidential.

<hr>

### OBS Websocket & Password (optional)

To display command responses on-screen via OBS during your livestream, you'll need to enable/configure a <a href="https://obsproject.com/forum/resources/obs-websocket-remote-control-obs-studio-using-websockets.466/">web socket</a> connection for OBS.

Once done, store the OBS websocket address and password (if secured) in the OBS section. Use Hide Sensitive Fields to mask or reveal them. The "Enable OBS Responses" option and display time are in the Session section.

<hr>

### Enable On-Screen OBS Responses (optional)

This setting determines how long the text response from npChatbot will appear on-screen in OBS before clearing; a value of 5 seconds is set by default if this option is enabled but no value is entered.

The OBS responses are configured within the chatbot script to return its responses to a common Text (GDI+) element named `'npchatbot-response'`. You can easily create this element and set its name and add it to any scene in your OBS collection.

Font size/color, element sizing, and placement are <b>not</b> programmatically set by this script; you'll need to make these determinations for best use within your own Twitch stream.

<hr>

### Authorizing via Spotify (optional):

npChatbot also gives you the option to connect the app to your Spotify account.  Once authorized, enabling the "Create Spotify Playlist" option from the UI will create a new Spotify playlist each time npChatbot is connected to Twitch.

The playlist created will then be updated with the songs you play during your DJ set in real time.  You and your viewers can view the playlist at any time during your stream using the included "!np playlist" command which returns a link to the current stream's playlist to your chat.

<hr>

### Auto ID & Tag Cleanup (optional)

When enabled, npChatbot will automatically send a message to your channel's chat with the artist and title of each new song you play during your stream.  Additionally, npChatbot includes a tag clean-up feature which removes any additional text in parentheses or brackets from the current song playing before sending it to your chat.

The **OBS** toggle beside Enable Auto ID displays the current song independently of chat Auto ID. Save the OBS websocket address and, if authentication is enabled, its password first. In OBS, create a text source named `obs-now-playing-enabled` and add it to your scene: use Text (GDI+) on Windows or Text (FreeType 2) on macOS. Set its appearance and position in OBS. The current song appears at startup, updates as songs change, and is cleared when the bot disconnects. If OBS is unavailable at disconnect, the text may need to be cleared manually.

Auto ID Cleanup and Auto ID Delay apply to whichever outputs are enabled. Subsequent song changes are delayed for both outputs when delay is enabled; the initial OBS display appears immediately. This source is separate from the temporary `npchatbot-response` command source. If OBS disconnects or the source is missing, npChatbot reports the error and retries while chat continues.

### Automated/Interval Messages (optional)

In the Session section, when "Enable Interval Messages" is enabled, npChatbot will periodically add a message to your chat that prompts your viewers to try out the various npChatbot commands.

The "interval duration" value (given in minutes) determines how often these message will appear if enabled; a value of 15 minutes is set by default if this option is enabled but no value is entered.

<hr>

### Enabling/Starting a Serato Live Playlist

In order for this script to work properly, you'll need to be familiar with how to start a <a href='https://support.serato.com/hc/en-us/articles/228019568-Live-Playlists'>Live Playlist</a> session in Serato DJ Pro, a feature which allows you to transmit your real-time playlist data to the web.

After starting the live playlist, your Serato profile will pop up in a new browser window. Click the "start live playlist" button by scrolling down a bit. Once done, click the "edit details" button to the right and make sure the playlist is set to "public" (Serato sets this to "private" by default).

Save the changes and begin playing tracks in your Serato DJ software. You should begin to see the tracks played in the Serato live playlist window in your browser; at this point, the npChatbot commands should behave as expected when used in your Twitch channel's chat.

NOTE: To ensure the accuracy of the analysis in several commands' responses, the Live Playlist should be started roughly the same time that your live stream does.

### Testing your Serato Live Playlist's status

As mentioned above, your Serato Live Playlist's status will need to be set as "public" in order for npChatbot to work properly.

In the Chatbot Controls section of the UI, you'll see a control marked "Playlist Status".

You can tap or click this button at any time to test the current status and visibility of your Serato Live Playlist.  If configured properly, you'll see a message in the UI indicating this and, if not, a message will provide guidance on how to properly configure your live playlist.  

<hr>

### Chatbot Controls

The desktop window is fixed at 1130 x 575 pixels, with space reserved for native window controls and the dashboard's lower borders.

Once your user credentials and preferences have been saved, click "Connect" to start the npChatbot script. The header displays connection status, and Chatbot Controls displays uptime while connected.

With a Serato Live Playlist successfully running, you'll now be able to use all of the commands within the npChatbot app in your Twitch chat while live-streaming.

When connected, the same button changes to "Disconnect". Click it when you've completed your live stream to disconnect the npChatbot script. The Messages section displays status, errors, and contextual help; when idle it displays a welcome message.

<hr>

### Playlist Analytics

Clicking "Search Your Play Histories" in Analytics Controls will open a new page in your default web browser that displays the npChatbot Playlist Summaries and Analytics sections.

This control is available whenever playlist histories are ready, whether or not
the chatbot is connected to Twitch.

The top section will display a summary section for the playlist selected, beginning with the most recent.  You can select the summary for any previous stream from the dropdown or by using the navigation icons.  Clicking the red X to the right will prompt you to delete that summary from your play histories.

The bottom section displays a deeper dive into your play histories based on a number of factors that you can select from in the UI.  You can specify the range of play histories shown in the analytics section using the dropdown selector or by entering a specific date/stream range.

<hr>

### Development Stack:

- React + TypeScript (client UI)
- Electron (back end logic, data API, and handlers)
- Electron-Forge (desktop build and packaging)
- NodeJS (ES modules for chatbot scripting, web scraping, playlist analytics, and API/auth handlers)
- Twitch API (app authorization & chat event listeners)
- Spotify API (playlist creation, song-level queries, real-time playlist updates)
- Discord API (channel webhook creation for sharing Spotify playlists)
- OBS-Websocket-JS (OBS text integration)

<hr>

### A note on file tags:

The cleaner your audio file tags are, the better. However the text appears in your Serato is how it'll appear in the chat. Just a heads up.

<hr>

### Testing:

Tested and verified working using Serato DJ Pro (versions 3.0.1 -> 3.2.4) and OBS Studio (versions 29.0.2 -> 31.0.0) (64-bit) on Windows 10/11 and Mac (Sequoia).  

Development testing has also been done utilizing the latest Serato 4.x version and no issues were present in the results.

<hr>

#### Questions & Bug Reports:

Feel free to message me with any questions regrading the app, configuration/setup, or feature requests to expand the core concept <a href='mailto:npchatbotapp@gmail.com'>here</a>.

Likewise, you can report any bugs or errors to this address as well (I check it regularly!).  Screen-shots help if you happen to have one of the bug/error in question.

<hr>

#### The big idea...

To create and integrate a set of interactive chat tools for your Twitch channel that allow your viewers to directly interact with your Serato play history in real time during your live streams.

Music discovery is a key and often under-rated aspect of Twitch.  npChatbot aims to facilitate this by giving viewers a direct means to interact with a streamer's live play history.  

Doing so allows viewers to directly look up any song currently playing, any song or artist previously played, along with real-time stats that are unique to each DJ and each stream.  

The real time command use by viewers also gives DJs streaming on Twitch some insight as to what artists, songs, or genres of music their live audiences are signalling an interest in.

The added Spotify integration gives streaming DJs an easily shareable playlist with their communities, further fortifying the bond with their respective audiences.

This began as a simple Node script, running on a Raspberry Pi in my office to give viewers in my own channel an easy way to look up the song "now playing" while streaming.  It's now a fully-fledged desktop app, ready for you to download and try out for yourself.

Marcus McBride, 2026.
Built in Southern California 🐻✌️
Version 2.0 available now.
