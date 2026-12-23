const axios = require('axios')
const db = require('../../database/database')
const logToFile = require('../../scripts/logger')
const WebSocket = require('ws')
const { storeToken, getToken, deleteToken } = require('../../database/helpers/tokens')
const safeHttpError = require('../../scripts/safeHttpError')

const exchangeCodeForToken = async (code) => {
	// mainWindow.webContents.send('auth-code', { exchangeCodeForToken: code })
	logToFile('Exchanging Twitch authorization code.')

	const params = new URLSearchParams()
	params.append('client_id', `${process.env.TWITCH_CLIENT_ID}`)
	params.append('client_secret', `${process.env.TWITCH_CLIENT_SECRET}`)
	params.append('code', code)
	params.append('grant_type', 'authorization_code')
	params.append('redirect_uri', `${process.env.TWITCH_AUTH_REDIRECT_URL}`)
	try {
		const response = await axios.post(`${process.env.TWITCH_AUTH_URL}`, params)
		if (response.data) {
			// mainWindow.webContents.send('auth-code', {
			// 	exchanged_token: response.data,
			// })
			logToFile('Twitch token exchange successful.')
			logToFile(`* * * * * * * * * * * * * * * * * * *`)
			return response.data
		} else {
			// mainWindow.webContents.send('auth-code', { foo_error: response })
			logToFile('Twitch token exchange returned no data.')
			logToFile(`* * * * * * * * * * * * * * * * * * *`)
		}
	} catch (error) {
		console.error('Error exchanging Twitch code for token:', safeHttpError(error))
		logToFile(`* * * * * * * * * * * * * * * * * * *`)
		// mainWindow.webContents.send('auth-code', { exchange_token_error: error })
		logToFile(`Error exchanging Twitch code for token: ${safeHttpError(error)}`)
		logToFile(`* * * * * * * * * * * * * * * * * * *`)
	}
}

const initTwitchAuthToken = async (code, wss, mainWindow) => {
	// mainWindow.webContents.send('auth-code', { initTwitchAuthToken: code })
	try {
		const token = await exchangeCodeForToken(code)
		if (token) {
			logToFile('Twitch token exchange result received.')
			logToFile(`* * * * * * * * * * * * * * * * * * *`)
		} else {
			logToFile('Twitch token exchange failed.')
			logToFile(`* * * * * * * * * * * * * * * * * * *`)
			// add return statement here and logic to notify user
			// in the client UI that the token exchange failed
			// and to try again or contact support
		}

		// Resolve current user (if any) using promises so we can use await cleanly
		const user = await new Promise((resolve, reject) =>
			db.users.findOne({}, (err, doc) => (err ? reject(err) : resolve(doc)))
		)

	if (user) {
			logToFile('User found for Twitch authorization.')
			logToFile(`* * * * * * * * * * * * * * * * * * *`)
			// store token securely in OS keystore and mark authorized in DB
			try {
				await storeToken('twitch', user._id, token)
				// If this user's tokens haven't been migrated yet, mark them as authorized
				// in the DB so older versions of the app (or users without keystore
				// entries) will still see the authorized flag. If the user has already
				// been migrated (user._tokensMigrated?.twitch), skip updating the DB.
				if (!user._tokensMigrated || !user._tokensMigrated.twitch) {
					await new Promise((resolve, reject) =>
						db.users.update({ _id: user._id }, { $set: { isTwitchAuthorized: true } }, {}, (err) => (err ? reject(err) : resolve(true)))
					)
				}
			} catch (e) {
				const msg = safeHttpError(e)
				logToFile(`Error storing twitch token in keystore: ${msg}`)
				console.error('Error storing twitch token in keystore:', msg)
			}
		} else {
			// insert new user doc and store token in keystore
			// create a user record but DO NOT persist sensitive tokens in DB
			const newDoc = await new Promise((resolve, reject) =>
				db.users.insert({}, (err, doc) => (err ? reject(err) : resolve(doc)))
			)
			// notify renderer immediately (without tokens)
			mainWindow.webContents.send('auth-successful', { _id: newDoc._id })

			// store token securely in OS keystore under the new user id and set authorized flag
			try {
				await storeToken('twitch', newDoc._id, token)
				await new Promise((resolve, reject) =>
					db.users.update({ _id: newDoc._id }, { $set: { isTwitchAuthorized: true } }, {}, (err) => (err ? reject(err) : resolve(true)))
				)
			} catch (e) {
				const msg = safeHttpError(e)
				logToFile(`Error storing twitch token in keystore (insert): ${msg}`)
				console.error('Error storing twitch token in keystore (insert):', msg)
			}
		}
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('npChatbot successfully linked to your Twitch account')
			}
		})
	} catch (error) {
		console.error('Error during Twitch authorization:', safeHttpError(error))
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) {
				client.send('Error during authorization 01.')
			}
		})
	}
}

const getTwitchRefreshToken = async (refreshToken) => {
	const params = new URLSearchParams()
	params.append('client_id', `${process.env.TWITCH_CLIENT_ID}`)
	params.append('client_secret', `${process.env.TWITCH_CLIENT_SECRET}`)
	params.append('grant_type', 'refresh_token')
	params.append('refresh_token', refreshToken)

	try {
		const response = await axios.post(`${process.env.TWITCH_AUTH_URL}`, params)
		logToFile('Twitch access token refreshed.')
		// console.log('TOKEN DATA: ')
		// console.log(response.data)
		console.log('Twitch Auth Token Returned')
		// console.log(response.data)
		console.log('--------------------------------------')
		return response.data
	} catch (error) {
		logToFile(`TWITCH REFRESH TOKEN ERROR: ${safeHttpError(error)}`)
		console.error('TWITCH REFRESH TOKEN ERROR:', safeHttpError(error))
		return error.response.data
	}
}

const updateUserToken = async (db, event, token) => {
	event.reply('botProcessResponse', '*** Update user token called ***')
	try {
		// Resolve current user using promises so we can use await cleanly
		const user = await new Promise((resolve, reject) =>
			db.users.findOne({}, (err, doc) => (err ? reject(err) : resolve(doc)))
		)

		if (!user) {
			logToFile('No user found for token update')
			return { success: false, error: 'No user found' }
		}

		logToFile('User found for Twitch token update.')

		try {
			// Do NOT persist raw access tokens to the DB. Store in OS keystore instead.
			const existingBlob = await getToken('twitch', user._id).catch(() => null)
			await storeToken('twitch', user._id, {
				...(existingBlob || {}),
				access_token: token.access_token,
				refreshed_at: Date.now(),
			})

			// Fetch the updated user data (non-sensitive) to notify renderer
			const userDoc = await new Promise((resolve, reject) =>
				db.users.findOne({ _id: user._id }, (err, doc) => (err ? reject(err) : resolve(doc)))
			)

			if (userDoc) {
				logToFile('User data retrieved after Twitch token update.')
				logToFile('*******************************')
				// sanitize before sending to renderer
				const sanitized = {
					_id: userDoc._id,
					twitchChannelName: userDoc.twitchChannelName || '',
					twitchChatbotName: userDoc.twitchChatbotName || '',
					seratoDisplayName: userDoc.seratoDisplayName || '',
					isObsResponseEnabled: !!userDoc.isObsResponseEnabled,
					isIntervalEnabled: !!userDoc.isIntervalEnabled,
					isSpotifyEnabled: !!userDoc.isSpotifyEnabled,
				}
				event.reply('userDataUpdated', sanitized)
				return {
					success: true,
					message: 'User token successfully updated',
					data: sanitized,
				}
			}
		} catch (error) {
			logToFile(`ERROR UPDATING TOKEN: ${safeHttpError(error)}`)
			logToFile('*******************************')
			console.error('ERROR UPDATING TOKEN:', safeHttpError(error))
			return { success: false, error }
		}
	} catch (error) {
		logToFile(`ERROR UPDATING TOKEN: ${safeHttpError(error)}`)
		logToFile('*******************************')
		console.error('Error updating the user token:', safeHttpError(error))
		return { success: false, error: 'Error updating user token' }
	}
}

module.exports = {
	exchangeCodeForToken,
	getTwitchRefreshToken,
	updateUserToken,
	initTwitchAuthToken,
}
