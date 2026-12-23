jest.mock('../../scripts/logger', () => jest.fn())
jest.mock('../../auth/spotify/checkSpotifyAccessToken', () => ({
	checkSpotifyAccessToken: jest.fn().mockResolvedValue('spotify-access-sensitive'),
}))

const util = require('util')
const axios = require('axios')
const MockAdapter = require('axios-mock-adapter')
const db = require('../../database/database')
const logToFile = require('../../scripts/logger')
const { initSpotifyAuthToken, exchangeCodeForSpotifyToken } = require('../../auth/spotify/createSpotifyAccessToken')
const { getSpotifyAccessToken } = require('../../auth/spotify/getSpotifyAccessToken')
const { initTwitchAuthToken, getTwitchRefreshToken, exchangeCodeForToken } = require('../../auth/twitch/createTwitchAccessToken')
const { initDiscordAuthToken, exchangeCodeForDiscordToken } = require('../../auth/discord/handleDiscordAuth')
const { setSpotifyUserId } = require('../../auth/spotify/setSpotifyUserId')
const { checkSpotifyAccessToken } = require('../../auth/spotify/checkSpotifyAccessToken')
const { createSpotifyPlaylist } = require('../../bot-assets/spotify/createSpotifyPlaylist')
const { sharePlaylistToDiscord } = require('../../database/helpers/playlists/sharePlaylistToDiscord')

describe('credential-safe logging', () => {
	let mock
	let output
	const user = {
		_id: 'test-user',
		twitchChannelName: 'channel',
		obsWebsocketPassword: 'obs-password-sensitive',
		discord: { webhook_url: 'https://webhook.example/webhook-sensitive' },
		twitchRefreshToken: 'legacy-refresh-sensitive',
		spotifyRefreshToken: 'spotify-refresh-sensitive',
	}
	const wss = { clients: [{ readyState: 1, send: jest.fn() }] }
	const mainWindow = { webContents: { send: jest.fn() } }
	const sensitive = [
		'auth-code-sensitive',
		'client-secret-sensitive',
		'spotify-access-sensitive',
		'spotify-refresh-sensitive',
		'twitch-access-sensitive',
		'twitch-refresh-sensitive',
		'discord-access-sensitive',
		'discord-refresh-sensitive',
		'webhook-sensitive',
		'obs-password-sensitive',
		'legacy-refresh-sensitive',
	]

	beforeEach(() => {
		output = []
		for (const method of ['log', 'error', 'warn']) {
			jest.spyOn(console, method).mockImplementation((...args) => {
				output.push(util.inspect(args, { depth: 10 }))
			})
		}
		logToFile.mockImplementation((...args) => output.push(util.inspect(args, { depth: 10 })))
		checkSpotifyAccessToken.mockResolvedValue('spotify-access-sensitive')
		jest.spyOn(db.users, 'findOne').mockImplementation((query, cb) => cb(null, user))
		jest.spyOn(db.users, 'update').mockImplementation((query, update, options, cb) => cb(null, 1))
		process.env.SPOTIFY_CLIENT_ID = 'spotify-client'
		process.env.SPOTIFY_CLIENT_SECRET = 'client-secret-sensitive'
		process.env.SPOTIFY_REDIRECT_URI = 'http://127.0.0.1/callback'
		process.env.TWITCH_CLIENT_ID = 'twitch-client'
		process.env.TWITCH_CLIENT_SECRET = 'client-secret-sensitive'
		process.env.TWITCH_AUTH_URL = 'https://twitch.example/token'
		process.env.TWITCH_AUTH_REDIRECT_URL = 'http://127.0.0.1/callback'
		process.env.DISCORD_CLIENT_ID = 'discord-client'
		process.env.DISCORD_CLIENT_SECRET = 'client-secret-sensitive'
		process.env.DISCORD_REDIRECT_URI = 'http://127.0.0.1/callback'
		mock = new MockAdapter(axios)
	})

	afterEach(() => {
		mock.restore()
		jest.restoreAllMocks()
	})

	const expectNoCredentials = () => {
		const logs = output.join('\n')
		for (const secret of sensitive) expect(logs).not.toContain(secret)
	}

	it('does not log credentials during authorization, token refresh, or playlist creation', async () => {
		mock.onPost('https://accounts.spotify.com/api/token')
			.replyOnce(200, { access_token: 'spotify-access-sensitive', refresh_token: 'spotify-refresh-sensitive' })
			.onPost('https://accounts.spotify.com/api/token')
			.replyOnce(200, { access_token: 'spotify-access-sensitive' })
		mock.onPost('https://twitch.example/token')
			.replyOnce(200, { access_token: 'twitch-access-sensitive', refresh_token: 'twitch-refresh-sensitive' })
			.onPost('https://twitch.example/token')
			.replyOnce(200, { access_token: 'twitch-access-sensitive' })
		mock.onPost('https://discord.com/api/oauth2/token').reply(200, {
			access_token: 'discord-access-sensitive',
			refresh_token: 'discord-refresh-sensitive',
			webhook: { url: 'https://webhook.example/webhook-sensitive' },
		})
		mock.onPost('https://api.spotify.com/v1/me/playlists').reply(200, {
			id: 'playlist-id', external_urls: { spotify: 'https://spotify.example/playlist' },
		})

		await initSpotifyAuthToken('auth-code-sensitive', wss, mainWindow)
		await getSpotifyAccessToken()
		await initTwitchAuthToken('auth-code-sensitive', wss, mainWindow)
		await getTwitchRefreshToken('twitch-refresh-sensitive')
		await initDiscordAuthToken('auth-code-sensitive', wss, mainWindow)
		expect((await createSpotifyPlaylist()).success).toBe(true)

		expectNoCredentials()
	})

	it('logs safe HTTP diagnostics without logging echoed secrets or request details', async () => {
		mock.onPost('https://discord.com/api/oauth2/token').reply(400, {
			code: 30007, message: 'webhook-sensitive',
		})
		mock.onPost('https://accounts.spotify.com/api/token').reply(400, {
			message: 'client-secret-sensitive',
		})
		mock.onPost('https://twitch.example/token').reply(400, {
			message: 'auth-code-sensitive',
		})
		mock.onGet('https://api.spotify.com/v1/me').reply(500, {
			message: 'spotify-access-sensitive',
		})
		mock.onPost('https://webhook.example/webhook-sensitive').reply(400, {
			message: 'webhook-sensitive',
		})
		mock.onPost('https://api.spotify.com/v1/me/playlists').reply(400, {
			message: 'spotify-access-sensitive',
		})

		await exchangeCodeForDiscordToken('auth-code-sensitive')
		await exchangeCodeForSpotifyToken('auth-code-sensitive')
		await getSpotifyAccessToken()
		await exchangeCodeForToken('auth-code-sensitive')
		await setSpotifyUserId()
		await sharePlaylistToDiscord('https://spotify.example', user.discord.webhook_url, 'channel')
		expect((await createSpotifyPlaylist()).success).toBe(false)

		expect(output.join('\n')).toContain('HTTP 400, provider code 30007')
		expect(output.join('\n')).toContain('HTTP 500')
		expectNoCredentials()
	})
})
