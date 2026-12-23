const axios = require('axios')
const querystring = require('querystring')
const db = require('../../database/database')
const WebSocket = require('ws')
const { saveDiscordAuthorization } = require('../../database/helpers/discordWebhook')
const safeHttpError = require('../../scripts/safeHttpError')

const getDiscordClientId = () => process.env.DISCORD_CLIENT_ID
const getDiscordClientSecret = () => process.env.DISCORD_CLIENT_SECRET
const getDiscordRedirectUri = () =>
	process.env.DISCORD_REDIRECT_URI ||
	'http://localhost:5003/auth/discord/callback'

const getDiscordAuthUrl = (state) => {
	const DISCORD_CLIENT_ID = getDiscordClientId()
	const DISCORD_REDIRECT_URI = getDiscordRedirectUri()
	const params = querystring.stringify({
		client_id: DISCORD_CLIENT_ID,
		redirect_uri: DISCORD_REDIRECT_URI,
		response_type: 'code',
		scope: 'identify guilds webhook.incoming',
		state,
		prompt: 'consent',
	})
	return `https://discord.com/oauth2/authorize?${params}`
}

const exchangeCodeForDiscordToken = async (code) => {
	try {
		const DISCORD_CLIENT_ID = getDiscordClientId()
		const DISCORD_CLIENT_SECRET = getDiscordClientSecret()
		const DISCORD_REDIRECT_URI = getDiscordRedirectUri()

		console.log('Discord Token Exchange called.')
		console.log('-------------------------------')
		const params = new URLSearchParams()
		params.append('client_id', DISCORD_CLIENT_ID)
		params.append('client_secret', DISCORD_CLIENT_SECRET)
		params.append('grant_type', 'authorization_code')
		params.append('code', code)
		params.append('redirect_uri', DISCORD_REDIRECT_URI)
		params.append('scope', 'identify guilds webhook.incoming')
		console.log('Discord redirect URI:', DISCORD_REDIRECT_URI)
		console.log('-------------------------------')

		const response = await axios.post(
			'https://discord.com/api/oauth2/token',
			params.toString(),
			{ headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
		)
		return response.data
	} catch (error) {
			console.error('Error exchanging Discord code for token:', safeHttpError(error))
			console.log('-------------------------------')
			return error?.response?.data || { error: error.message }
	}
}

const initDiscordAuthToken = async (code, wss, mainWindow) => {
	try {
		console.log('Exchanging Discord code for token...')
		const tokenData = await exchangeCodeForDiscordToken(code)
		if (!tokenData?.access_token || typeof tokenData.webhook?.url !== 'string' || !tokenData.webhook.url) {
			throw new Error('Discord authorization did not return a webhook')
		}
		let user = await new Promise((resolve, reject) =>
			db.users.findOne({}, (err, doc) => err ? reject(err) : resolve(doc))
		)
		if (!user) {
			user = await new Promise((resolve, reject) =>
				db.users.insert({}, (err, doc) => err ? reject(err) : resolve(doc))
			)
		}
		await saveDiscordAuthorization(db, user._id, tokenData, code)

		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('npChatbot successfully linked to your Discord channel')
			}
		})
		return true
	} catch (error) {
		console.error('Error during Discord authorization:', safeHttpError(error))
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('Error during Discord auth.')
			}
		})
		return false
	}
}

module.exports = {
	getDiscordAuthUrl,
	exchangeCodeForDiscordToken,
	initDiscordAuthToken,
}
