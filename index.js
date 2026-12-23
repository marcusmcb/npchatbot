const tmi = require('tmi.js')
const WebSocket = require('ws')

// auth, OBS, and utility methods
const {
	returnTwitchRefreshTokenConfig,
} = require('./auth/twitch/twitchAccessTokenConfig')
const { obs, connectToOBS } = require('./obs/obsConnection')
const createNowPlayingDisplay = require('./obs/nowPlayingDisplay')
const logToFile = require('./scripts/logger')
const safeHttpError = require('./scripts/safeHttpError')

// command config and command methods
const autoCommandsConfig = require('./bot-assets/auto-commands/config/autoCommandsConfig')
const {
	commandList,
	urlCommandList,
} = require('./bot-assets/command-list/commandList')

// auto-id and spotify methods
const {
	trackCurrentSongPlaying,
	endTrackCurrentSongPlaying,
} = require('./bot-assets/auto-id/trackCurrentSongPlaying')

const wss = new WebSocket.Server({ port: 8081 })

const initializeBot = async (config) => {
	let userCommandHistory = {}
	let urlCommandCooldown = false
	const COOLDOWN_DURATION = 5000
	const COMMAND_REPEAT_LIMIT = 10
	const displayOBSMessage = config.isObsResponseEnabled
	const seratoDisplayName = config.seratoDisplayName.replaceAll(' ', '_')

	const url = `https://serato.com/playlists/${seratoDisplayName}/live`

	// Prefer keystore-stored Twitch access token (if migrated), otherwise fall back to DB field
	const { getToken: getKeystoreToken } = require('./database/helpers/tokens')
	let twitchAuthToken = config.twitchAccessToken
	try {
		const blob = await getKeystoreToken('twitch', config._id)
		if (blob && blob.access_token) twitchAuthToken = blob.access_token
	} catch (e) {
		console.error('Error reading twitch token from keystore:', safeHttpError(e))
	}

	const refreshTokenConfig = returnTwitchRefreshTokenConfig(
		config,
		twitchAuthToken
	)

	logToFile('Twitch connection configuration prepared.')
	logToFile('*******************************')

	const twitchClient = new tmi.Client(refreshTokenConfig)

	const usesOBS = config.isObsResponseEnabled === true || config.isObsNowPlayingEnabled === true
	if (usesOBS) {
		await connectToOBS(config)
	}
	const nowPlayingDisplay = config.isObsNowPlayingEnabled === true
		? createNowPlayingDisplay(obs, config, wss)
		: null
	let stopPromise
	const stopOutputs = () => {
		if (!stopPromise) {
			endTrackCurrentSongPlaying()
			stopPromise = (async () => {
				if (nowPlayingDisplay) await nowPlayingDisplay.stop()
				if (usesOBS) {
					try {
						await obs.disconnect()
					} catch (error) {
						console.error('Failed to disconnect from OBS:', error)
					}
				}
			})()
		}
		return stopPromise
	}
	twitchClient.stopOutputs = stopOutputs

	try {
		twitchClient.connect()
	} catch (error) {
		await stopOutputs()
		logToFile(`TWITCH CONNECTION ERROR: ${safeHttpError(error)}`)
		logToFile('*******************************')
		console.error('TWITCH CONNECTION ERROR:', safeHttpError(error))
		throw error
	}

	autoCommandsConfig(twitchClient, obs, config)

	twitchClient.on('connected', (channel, tags, message, self) => {
		console.log('Twitch connection successful')
		console.log('---------------------------------')
		if (config.isSpotifyEnabled || config.isAutoIDEnabled === true || config.isObsNowPlayingEnabled === true) {
			console.log('Config: ')
			console.log('Spotify Enabled: ', config.isSpotifyEnabled)
			console.log('Auto Id Enabled: ', config.isAutoIDEnabled)
			console.log('Cleanup Enabled: ', config.isAutoIDCleanupEnabled)
			trackCurrentSongPlaying(config, url, twitchClient, wss, nowPlayingDisplay).catch((error) => {
				console.error('Failed to track the current song:', error)
			})
		}
	})

	twitchClient.on('disconnected', () => {
		// console.log(npSongsQueried)
		// console.log(dypSearchTerms)
		console.log('---------------------------------')
		console.log('Twitch client has been disconnected')
		console.log('---------------------------------')
		endTrackCurrentSongPlaying()
		if (nowPlayingDisplay) nowPlayingDisplay.clear()
	})

	twitchClient.on('message', (channel, tags, message, self) => {
		if (self || !message.startsWith('!')) {
			return
		}

		const args = message.slice(1).split(' ')
		const command = args.shift().toLowerCase()

		if (!userCommandHistory[tags.username]) {
			userCommandHistory[tags.username] = []
		}

		let history = userCommandHistory[tags.username]
		history.push(command)

		if (history.length > COMMAND_REPEAT_LIMIT) {
			history.shift()
		}

		if (command in commandList) {
			if (
				history.length >= COMMAND_REPEAT_LIMIT &&
				history.every((hist) => hist === command)
			) {
				twitchClient.say(
					channel,
					`@${tags.username}, try a different command before using that one again.`
				)
			} else {
				if (command in urlCommandList && displayOBSMessage) {
					if (urlCommandCooldown) {
						twitchClient.say(
							channel,
							`@${tags.username}, please wait for the current command on screen to clear before using that one.`
						)
						return
					}
					urlCommandCooldown = true
					commandList[command](
						channel,
						tags,
						args,
						twitchClient,
						obs,
						url,
						config
					)
					setTimeout(() => {
						urlCommandCooldown = false
					}, COOLDOWN_DURATION)
				} else {
					commandList[command](
						channel,
						tags,
						args,
						twitchClient,
						obs,
						url,
						config
					)
				}
			}
		}
	})
	return twitchClient
}

module.exports = initializeBot

// Start a background migration (non-blocking) so legacy DB tokens move to keystore on startup
// NOTE: migration moved to the main process startup (electron-main.js) so it runs when the
// application is launched rather than when the bot process is started.
