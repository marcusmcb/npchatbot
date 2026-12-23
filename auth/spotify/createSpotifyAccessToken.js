/*

Per the recent Spotify API changes, the user authorization redirect will
need to use secured HTTP to receive the initial app authorization code.

Update the stored .env Spotify redirect URI to use HTTPS and test
before the next build

*/

const axios = require('axios')
const db = require('../../database/database')
const logToFile = require('../../scripts/logger')
const WebSocket = require('ws')
const { storeToken } = require('../../database/helpers/tokens')
const safeHttpError = require('../../scripts/safeHttpError')

const exchangeCodeForSpotifyToken = async (code) => {
	logToFile('Exchanging Spotify authorization code.')

	const authHeader = Buffer.from(
		`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
	).toString('base64')

	const data = new URLSearchParams({
		code: code,
		redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
		grant_type: 'authorization_code',
	}).toString()

	try {
		const response = await axios.post(
			'https://accounts.spotify.com/api/token',
			data,
			{
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
					Authorization: `Basic ${authHeader}`,
				},
			}
		)

		if (response.data) {
			console.log('Spotify token exchange successful.')
			logToFile('Spotify token exchange successful.')
			logToFile(`* * * * * * *`)
			return response.data
		} else {
			console.error('Spotify token exchange returned no data.')
			logToFile('Spotify token exchange returned no data.')
			logToFile(`* * * * * * *`)
		}
	} catch (error) {
		console.error(
			'Error exchanging code for token:',
			safeHttpError(error)
		)
		logToFile(
			`Error exchanging Spotify code for token: ${safeHttpError(error)}`
		)
		logToFile(`* * * * * * *`)
	}
}

const initSpotifyAuthToken = async (code, wss, mainWindow) => {
	try {
		const token = await exchangeCodeForSpotifyToken(code)
		if (!token) logToFile('Spotify token exchange failed.')

			// Wrap the DB operations in promises so we can await them and ensure tests observe the changes
			const findOneAsync = () =>
				new Promise((resolve, reject) => db.users.findOne({}, (err, user) => (err ? reject(err) : resolve(user))))
			const insertAsync = (doc) =>
				new Promise((resolve, reject) => db.users.insert(doc, (err, newDoc) => (err ? reject(err) : resolve(newDoc))))
			const updateAsync = (q, u) =>
				new Promise((resolve, reject) => db.users.update(q, u, {}, (err, num) => (err ? reject(err) : resolve(num))))

			const user = await findOneAsync()

			if (user) {
				try {
					// Persist tokens into OS keystore via keytar
					await storeToken('spotify', user._id, {
						access_token: token.access_token,
						refresh_token: token.refresh_token,
						authorization_code: code,
						expires_in: token.expires_in,
					})
					// If this user's tokens haven't been migrated yet, mark them as
					// authorized in the DB so older versions or non-migrated state
					// will still reflect authorization. If migrated, skip DB write.
					if (!user._tokensMigrated || !user._tokensMigrated.spotify) {
						await updateAsync({ _id: user._id }, { $set: { isSpotifyAuthorized: true } })
					}
					console.log('User updated successfully! (tokens stored in keytar)')
					logToFile('User updated successfully! (tokens stored in keytar)')
				} catch (e) {
					const msg = safeHttpError(e)
					console.error('Error storing tokens in keytar:', msg)
					logToFile(`Error storing tokens in keytar: ${msg}`)
				}
			} else {
				try {
					// create user without persisting sensitive tokens in the DB
					const newDoc = await insertAsync({})
					await storeToken('spotify', newDoc._id, {
						access_token: token.access_token,
						refresh_token: token.refresh_token,
						authorization_code: code,
						expires_in: token.expires_in,
					})
					await updateAsync({ _id: newDoc._id }, { $set: { isSpotifyAuthorized: true } })
					console.log('New user created and tokens stored in keytar')
					logToFile('New user created and tokens stored in keytar')
					// notify renderer that auth succeeded, but do NOT include tokens or sensitive fields
					mainWindow.webContents.send('auth-successful', { _id: newDoc._id })
				} catch (e) {
					const msg = safeHttpError(e)
					console.error('Error creating new user or storing new user tokens in keytar:', msg)
					logToFile(`Error creating new user or storing new user tokens in keytar: ${msg}`)
				}
			}
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('npChatbot successfully linked to your Spotify account')
			}
		})
	} catch (error) {
		console.error('Error during Spotify authorization:', safeHttpError(error))
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('Error during Spotify auth.')
			}
		})
		logToFile(`Error during Spotify authorization: ${safeHttpError(error)}`)
		logToFile(`* * * * * * *`)
	}
}

module.exports = {
	exchangeCodeForSpotifyToken,
	initSpotifyAuthToken,
}
