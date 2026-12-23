const axios = require('axios')
const db = require('../../database/database')
const { getCurrentDate } = require('../spotify/helpers/spotifyPlaylistHelpers')
const logToFile = require('../../scripts/logger')
const safeHttpError = require('../../scripts/safeHttpError')

const createSpotifyPlaylist = async () => {
	try {
		const user = await new Promise((resolve, reject) => {
			db.users.findOne({}, (err, doc) => {
				if (err) reject(err)
				else resolve(doc)
			})
		})

		if (!user) {
			logToFile('No user found for Spotify playlist creation')
			throw new Error('No user found for Spotify playlist creation')
		} else {
			logToFile('User data found for Spotify playlist creation')
			logToFile('-------------------------')
			console.log('User data found for Spotify playlist creation')
			console.log('-------------------------')
		}
		const { checkSpotifyAccessToken } = require('../../auth/spotify/checkSpotifyAccessToken')
		const accessToken = await checkSpotifyAccessToken()
		if (!accessToken) {
			logToFile('No valid Spotify access token available')
			throw new Error('No valid Spotify access token available')
		}
		const playlistName = `Twitch Stream Playlist - ${getCurrentDate()}`

		const data = {
			name: playlistName,
			description: `Selections from my stream over at twitch.tv/${user.twitchChannelName}`,
			public: true,
		}

		logToFile('Creating new Spotify playlist...')
		logToFile('-------------------------')
		logToFile(`Playlist name: ${playlistName}`)


		try {
			const response = await axios.post(
				`https://api.spotify.com/v1/me/playlists`,
				data,
				{
					headers: {
						'Content-Type': 'application/json',
						Authorization: `Bearer ${accessToken}`,
					},
				}
			)

			console.log('New playlist created successfully!')
			console.log('-------------------------')
			// console.log(response.data)

			await new Promise((resolve, reject) => {
				db.users.update(
					{},
					{
						$set: {
							currentSpotifyPlaylistLink: response.data.external_urls.spotify,
							currentSpotifyPlaylistId: response.data.id,
						},
					},
					{ multi: false },
					(err, numReplaced) => {
						if (err) reject(err)
						else resolve(numReplaced)
					}
				)
			})
			return {
				success: true,
				message: 'New Spotify playlist created successfully.',
			}
		} catch (error) {			
			logToFile(`Spotify playlist creation failed: ${safeHttpError(error)}`)
			logToFile('-------------------------')
			console.error('Error creating new playlist:', safeHttpError(error))
			console.log('Spotify Playlist error - playlist creation failed')
			return {
				success: false,
				error:
					'There was an error creating your Spotify playlist. Please reauthorize npChatbot with Spotify and try again.',
			}
		}
	} catch (error) {
		logToFile('No user found for Spotify playlist creation')
		logToFile(`Spotify playlist setup failed: ${safeHttpError(error)}`)
		logToFile('-------------------------')
		console.error('Error creating new playlist:', safeHttpError(error))
		console.log('Spotify Playlist error - no user found')
		return null
	}
}

module.exports = { createSpotifyPlaylist }
