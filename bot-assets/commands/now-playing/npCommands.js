const createLiveReport = require('../create-serato-report/createLiveReport')
const clearOBSResponse = require('../../../obs/obsHelpers/obsHelpers')
const { npSongsQueried } = require('../../command-use/commandUse')
const {
	vibeCheckSelector,
} = require('../now-playing/npCommandHelpers/npCommandHelpers')
const { formatTimeSince } = require('./timeSinceHelpers')
const { getCurrentPlaylistSummary } = require('../../command-use/commandUse')
const {
	getArtistPlayHistory,
} = require('../../../database/helpers/playlistSummaries/getArtistPlayHistory')
const {
	extractArtist,
	extractSong,
	getArtistPlayStats,
	getTopArtists,
	getSongPlayStats,
	formatOrdinal,
} = require('./artistHistoryHelpers')

const {
	NO_LIVE_DATA_MESSAGE,
	ERROR_MESSAGE,
} = require('../../constants/constants')

const NP_OPTIONS =
	'npChatbot options: !np, !np artist, !np artists, !np rank, !np previous, !np start, !np vibecheck, !dyp (query), !np stats, !np doubles, !np shortest, !np longest'
// formatTimeSince is shared via ./timeSinceHelpers so !dyp, !np
// vibecheck, and !np doubles all behave consistently.

const updateOBSWithText = (obs, text, obsClearDisplayTime, config) => {
	if (config.isObsResponseEnabled) {
		obs.call('SetInputSettings', {
			inputName: 'npchatbot-response',
			inputSettings: { text },
		})
		clearOBSResponse(obs, obsClearDisplayTime)
	}
}

// !np test response
const handleTest = (channel, twitchClient, tags) => {
	twitchClient.say(
		channel,
		'npChatbot is properly linked to your Twitch channel.'
	)
}

// !np options response
const handleOptions = (channel, twitchClient) => {
	const message =
		'You can find the full npChatbot command list at www.npchatbot.com/commands'
	twitchClient.say(channel, message)
}

// !np response
const handleDefault = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config
) => {
	// track_log is ordered oldest -> newest; current song is the last entry
	const latestIndex = reportData.track_log.length - 1
	const currentTrackPlaying =
		latestIndex >= 0
			? reportData.track_log[latestIndex].full_track_id ||
			  reportData.track_log[latestIndex].track_id
			: 'Unknown'
	const message = `Now playing: ${currentTrackPlaying}`
	npSongsQueried.push({ name: currentTrackPlaying })
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`Now playing: \n${currentTrackPlaying}`,
		obsClearDisplayTime,
		config
	)
}

// !np previous response
const handlePrevious = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config
) => {
	// previous track is the one immediately before the latest entry
	const latestIndex = reportData.track_log.length - 1
	const previousIndex = latestIndex - 1
	if (previousIndex < 0) {
		const message = `${config.twitchChannelName} has not played a previous song yet in this stream.`
		twitchClient.say(channel, message)
		updateOBSWithText(obs, message, obsClearDisplayTime, config)
		return
	}
	const previousTrackPlayed =
		reportData.track_log[previousIndex].full_track_id ||
		reportData.track_log[previousIndex].track_id
	const message = `Previous song: ${previousTrackPlayed}`
	npSongsQueried.push({ name: previousTrackPlayed })
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`The previous song played was:\n${previousTrackPlayed}`,
		obsClearDisplayTime,
		config
	)
}

// !np start response
const handleStart = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	// track_log is ordered oldest -> newest; the first song in the set
	// is therefore the first entry in the array.
	const firstIndex = 0
	const firstTrackPlayed =
		reportData.track_log[firstIndex]?.track_id || 'Unknown'
	const message = `${config.twitchChannelName} kicked off this stream with ${firstTrackPlayed}`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`${config.twitchChannelName} kicked off this stream with:\n\n${firstTrackPlayed}`,
		obsClearDisplayTime,
		config
	)
}

// !np vibecheck response
const handleVibeCheck = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	const vibeCheckSelection = vibeCheckSelector(reportData.track_log)
	console.log('Vibe check selection: ', vibeCheckSelection)
	console.log('---------------------------------')

	// Compute how long ago the selected track was played based on its
	// timestamp using the shared formatter so behavior stays consistent
	// with !dyp and !np doubles.
	let safeTimePlayed = 'earlier in this stream'
	if (
		vibeCheckSelection &&
		vibeCheckSelection.timestamp &&
		vibeCheckSelection.timestamp !== 'N/A'
	) {
		const playedAt = new Date(vibeCheckSelection.timestamp)
		const isSeeded = vibeCheckSelection.source === 'seeded'
		const hasConcreteLength =
			vibeCheckSelection.length &&
			vibeCheckSelection.length !== '0:00' &&
			vibeCheckSelection.length !== 'Still playing'
		safeTimePlayed = formatTimeSince(playedAt, isSeeded, hasConcreteLength)
	}

	const selectedTitle =
		vibeCheckSelection.full_track_id || vibeCheckSelection.track_id
	const message = `${config.twitchChannelName} played "${selectedTitle}" ${safeTimePlayed}.`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`vibe check:\n\n${config.twitchChannelName} played\n"${selectedTitle}"\n${safeTimePlayed}.`,
		obsClearDisplayTime,
		config
	)
}

// !np shortest response
const handleShortest = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	const shortestTrack = reportData.shortest_track.track_id
	const shortestTrackLength = reportData.shortest_track['length']
	const message = `The shortest song that ${config.twitchChannelName} has played in this set (so far) was ${shortestTrack} (${shortestTrackLength}).`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`The shortest song played in this set (so far) was:\n\n${shortestTrack}\n(${shortestTrackLength})`,
		obsClearDisplayTime,
		config
	)
}

// !np longest response
const handleLongest = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	const longestTrack = reportData.longest_track.track_id
	const longestTrackLength = reportData.longest_track['length']
	const message = `The longest song that ${config.twitchChannelName} has played in this set (so far) was ${longestTrack} (${longestTrackLength}).`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`The longest song played in this set (so far) was:\n\n${longestTrack}\n(${longestTrackLength})`,
		obsClearDisplayTime,
		config
	)
}

// !np doubles response
const handleDoubles = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	if (reportData.doubles_played.length === 0) {
		const message = `${config.twitchChannelName} hasn't played any doubles in this set so far.`
		twitchClient.say(channel, message)
		updateOBSWithText(obs, message, obsClearDisplayTime, config)
		return
	}

	const timesDoublesPlayed = reportData.doubles_played.length
	const lastDouble = reportData.doubles_played[timesDoublesPlayed - 1]
	let safeTimePlayed = 'earlier in this stream'
	let lastDoubleTitle = lastDouble ? lastDouble.track_id : ''

	if (lastDouble && lastDouble.time_played) {
		const playedAt = new Date(lastDouble.time_played)
		// doubles_played entries are derived from the underlying
		// track_log; if that entry was seeded, treat the time
		// conservatively as well.
		const matchingTrack = reportData.track_log.find(
			(entry) => entry.timestamp === lastDouble.time_played
		)
		const isSeeded = matchingTrack && matchingTrack.source === 'seeded'
		if (matchingTrack && (matchingTrack.full_track_id || matchingTrack.track_id)) {
			lastDoubleTitle = matchingTrack.full_track_id || matchingTrack.track_id
		}
		const hasConcreteLength =
			matchingTrack &&
			matchingTrack.length &&
			matchingTrack.length !== '0:00' &&
			matchingTrack.length !== 'Still playing'
		safeTimePlayed = formatTimeSince(playedAt, isSeeded, hasConcreteLength)
	}

	const message = `${config.twitchChannelName} has played ${timesDoublesPlayed} set(s) of doubles so far in this set. The most recent song was "${lastDoubleTitle}", played ${safeTimePlayed}.`
	console.log(message)
	console.log('Doubles played: ', reportData.doubles_played)
	console.log('---------------------------------')

	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`Doubles check:\n\n${config.twitchChannelName} has played ${timesDoublesPlayed} set(s) of doubles so far in this set.\n\nThe most recent song was\n"${lastDoubleTitle}"\nPlayed ${safeTimePlayed}.`,
		obsClearDisplayTime,
		config
	)

}

// !np stats response
const handleStats = (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config,
	tags
) => {
	const minutes = reportData.average_track_length.minutes
	let seconds = reportData.average_track_length.seconds
	if (typeof seconds === 'number') {
		seconds = seconds < 10 ? '0' + seconds : String(seconds)
	} else {
		seconds = String(seconds)
	}
	const averageTrackLength = minutes + ':' + seconds
	console.log('Average track length: ')
	console.log('Minutes: ', minutes)
	console.log('Seconds: ', seconds)
	const totalTracksPlayed = reportData.total_tracks_played
	const message = `${config.twitchChannelName} has played ${totalTracksPlayed} songs so far in this set with an average track length of ${averageTrackLength}.`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`${config.twitchChannelName} has played\n${totalTracksPlayed} songs so far with an\naverage track length of ${averageTrackLength}`,
		obsClearDisplayTime,
		config
	)
}

// !np playlist response
const handlePlaylist = (channel, twitchClient, config) => {
	if (config.isSpotifyEnabled && config.currentSpotifyPlaylistLink) {
		twitchClient.say(
			channel,
			`If you're enjoying the tunes, check out ${config.twitchChannelName}'s Spotify playlist for this live stream here: ${config.currentSpotifyPlaylistLink}`
		)
	} else {
		twitchClient.say(
			channel,
			`${config.twitchChannelName} does not have a Spotify playlist set up for this stream.`
		)
	}
}

const handleArtist = async (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config
) => {
	const trackLog = reportData.track_log
	if (!Array.isArray(trackLog) || trackLog.length === 0) {
		twitchClient.say(channel, NO_LIVE_DATA_MESSAGE)
		return
	}
	const artist = extractArtist(trackLog[trackLog.length - 1])
	if (!artist) {
		const message = "npChatbot couldn't identify the artist of the current song."
		twitchClient.say(channel, message)
		updateOBSWithText(obs, message, obsClearDisplayTime, config)
		return
	}
	const now = Date.now()
	const playlists = await getArtistPlayHistory(config)
	const { count, rank, tied } = getArtistPlayStats(artist, playlists, trackLog, now)
	const rankPhrase = rank === null
		? 'unranked'
		: `${tied ? 'tied for ' : ''}the ${rank === 1 ? '' : `${formatOrdinal(rank)} `}most played artist`
	const playCount = `${config.twitchChannelName} has played ${artist} ${count} ${count === 1 ? 'time' : 'times'} in the last 30 days.`
	const message = `${playCount} ${artist} is currently ${rankPhrase} in this channel over the last 30 days.`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`${playCount}\n${artist} is currently ${rankPhrase}\nin this channel over the last 30 days.`,
		obsClearDisplayTime,
		config
	)
}

const handleArtists = async (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config
) => {
	const now = Date.now()
	const playlists = await getArtistPlayHistory(config)
	const artists = getTopArtists(playlists, reportData?.track_log, now)
	const owner = `@${config.twitchChannelName.trim().replace(/^[@#]/, '')}`
	let message
	let obsText
	if (artists.length === 0) {
		message = `No artists have been played at least twice in ${owner}'s streams over the past 30 days.`
		obsText = message
	} else {
		const names = artists.map(({ name }) => name)
		const artistList = names.length === 1
			? names[0]
			: names.length === 2
				? names.join(' and ')
				: `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`
		const introduction = names.length === 1
			? `The most played artist in ${owner}'s streams for the past 30 days is`
			: `The ${names.length} most played artists in ${owner}'s streams for the past 30 days are`
		const obsArtistList = names.length > 3
			? `${names.slice(0, 3).join(', ')},\n${names.length === 4 ? 'and ' : ''}${names.slice(3).join(', and ')}`
			: artistList
		message = `${introduction} ${artistList}.`
		obsText = `${introduction}:\n\n${obsArtistList}`
	}
	twitchClient.say(channel, message)
	updateOBSWithText(obs, obsText, obsClearDisplayTime, config)
}

const handleRank = async (
	channel,
	twitchClient,
	reportData,
	obs,
	obsClearDisplayTime,
	config
) => {
	const trackLog = reportData.track_log
	if (!Array.isArray(trackLog) || trackLog.length === 0) {
		twitchClient.say(channel, NO_LIVE_DATA_MESSAGE)
		return
	}
	const song = extractSong(trackLog[trackLog.length - 1])
	if (!song) {
		const message = "npChatbot couldn't identify the artist and title of the current song."
		twitchClient.say(channel, message)
		updateOBSWithText(obs, message, obsClearDisplayTime, config)
		return
	}
	const now = Date.now()
	const playlists = await getArtistPlayHistory(config)
	const { count, rank, tied } = getSongPlayStats(song, playlists, trackLog, now)
	const rankPhrase = rank === null
		? 'currently unranked'
		: `${tied ? 'tied for ' : ''}the ${rank === 1 ? '' : `${formatOrdinal(rank)} `}most played song`
	const playCount = `It's been played ${count} ${count === 1 ? 'time' : 'times'} in the past 30 days.`
	const message = `${song.title} by ${song.artist} is ${rankPhrase} in this channel. ${playCount}`
	twitchClient.say(channel, message)
	updateOBSWithText(
		obs,
		`${song.title} by ${song.artist} is ${rankPhrase}\nin this channel. ${playCount}`,
		obsClearDisplayTime,
		config
	)
}

const COMMAND_MAP = {
	undefined: handleDefault,
	artist: handleArtist,
	artists: handleArtists,
	rank: handleRank,
	previous: handlePrevious,
	start: handleStart,
	vibecheck: handleVibeCheck,
	options: handleOptions,
	test: handleTest,
	shortest: handleShortest,
	longest: handleLongest,
	doubles: handleDoubles,
	stats: handleStats,
	playlist: handlePlaylist,
}

const npCommands = async (
	channel,
	tags,
	args,
	twitchClient,
	obs,
	url,
	config
) => {
	const obsClearDisplayTime = config.obsClearDisplayTime
	try {
		const handler = COMMAND_MAP[args[0]]
		if (args[0] === 'test') {
			handler(channel, twitchClient, tags)
			return
		}
		if (args[0] === 'playlist') {
			handler(channel, twitchClient, config)
			return
		}
		if (args[0] === 'options') {
			handler(channel, twitchClient)
			return
		}
		
		const reportData = getCurrentPlaylistSummary()
		// const reportData = await createLiveReport(url)
		if (reportData === undefined && args[0] !== 'artists') {
			twitchClient.say(channel, NO_LIVE_DATA_MESSAGE)
			return
		}

		if (handler) {
			console.log('np Command handler: ', handler)
			await handler(
				channel,
				twitchClient,
				reportData,
				obs,
				obsClearDisplayTime,
				config,
				tags
			)
		} else {
			twitchClient.say(channel, NP_OPTIONS)
		}
	} catch (error) {
		console.log('np Command error: ', error)
		twitchClient.say(channel, ERROR_MESSAGE)
	}
}

module.exports = {
	npCommands,
	handleDefault,
	handlePrevious,
	handleStart,
	handleVibeCheck,
	handleShortest,
	handleLongest,
	handleDoubles,
	handleStats,
	handleArtist,
	handleArtists,
	handleRank,
}
