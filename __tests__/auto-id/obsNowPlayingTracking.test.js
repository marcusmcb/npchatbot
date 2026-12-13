jest.mock('../../bot-assets/commands/create-serato-report/createLiveReport', () => jest.fn())
jest.mock('../../bot-assets/playlist-providers/providerRegistry', () => ({
	getEnabledPlaylistProviders: () => [],
}))
jest.mock('../../bot-assets/auto-id/helpers/autoIdHelpers', () => ({
	getUniqueSongs: jest.fn(),
	hasSongBeenPlayed: jest.fn(),
	checkCurrentSong: jest.fn(),
	checkCurrentSongWithPrevious: jest.fn(),
}))

const createLiveReport = require('../../bot-assets/commands/create-serato-report/createLiveReport')
const { checkCurrentSongWithPrevious } = require('../../bot-assets/auto-id/helpers/autoIdHelpers')
const trackLogStore = require('../../bot-assets/auto-id/trackLogStore')
const {
	trackCurrentSongPlaying,
	endTrackCurrentSongPlaying,
} = require('../../bot-assets/auto-id/trackCurrentSongPlaying')

describe('Auto ID outputs', () => {
	beforeEach(() => {
		jest.useFakeTimers()
		createLiveReport.mockResolvedValue({
			track_log: [{ track_id: 'Artist - Initial (Remix)', length: 'Still playing' }],
		})
		checkCurrentSongWithPrevious.mockResolvedValue({
			current: 'Artist - Next (Remix)',
			previous: 'Artist - Initial (Remix)',
		})
	})

	afterEach(() => {
		endTrackCurrentSongPlaying()
		jest.clearAllTimers()
		jest.useRealTimers()
	})

	test.each([
		[true, false],
		[false, true],
		[true, true],
	])('chat=%s and OBS=%s publish cleaned changes with the same delay', async (chatEnabled, obsEnabled) => {
		const twitch = { say: jest.fn() }
		const display = obsEnabled ? { update: jest.fn() } : undefined
		await trackCurrentSongPlaying({
			twitchChannelName: 'test',
			isAutoIDEnabled: chatEnabled,
			isObsNowPlayingEnabled: obsEnabled,
			isAutoIDCleanupEnabled: true,
			isAutoIDDelayEnabled: true,
			autoIDDelaySeconds: 2,
		}, 'url', twitch, { clients: new Set() }, display)

		if (display) expect(display.update).toHaveBeenCalledWith('Artist - Initial')
		await jest.advanceTimersByTimeAsync(10000)
		expect(twitch.say).not.toHaveBeenCalledWith('#test', 'Now playing: Artist - Next')
		if (display) expect(display.update).toHaveBeenCalledTimes(1)
		await jest.advanceTimersByTimeAsync(2000)
		expect(twitch.say.mock.calls.some((args) => args[1] === 'Now playing: Artist - Next')).toBe(chatEnabled)
		if (display) expect(display.update).toHaveBeenLastCalledWith('Artist - Next')
	})

	test('stopping cancels queued delayed output', async () => {
		const twitch = { say: jest.fn() }
		const display = { update: jest.fn() }
		await trackCurrentSongPlaying({
			twitchChannelName: 'test',
			isAutoIDEnabled: true,
			isAutoIDDelayEnabled: true,
			autoIDDelaySeconds: 5,
		}, 'url', twitch, { clients: new Set() }, display)
		await jest.advanceTimersByTimeAsync(10000)
		endTrackCurrentSongPlaying()
		await jest.advanceTimersByTimeAsync(5000)
		expect(display.update).toHaveBeenCalledTimes(1)
		expect(twitch.say).not.toHaveBeenCalledWith('#test', 'Now playing: Artist - Next (Remix)')
	})

	test('stopping during the initial scrape does not seed or publish stale data', async () => {
		let resolveReport
		createLiveReport.mockReturnValue(new Promise((resolve) => { resolveReport = resolve }))
		const display = { update: jest.fn() }
		const tracking = trackCurrentSongPlaying({
			twitchChannelName: 'test',
		}, 'url', { say: jest.fn() }, { clients: new Set() }, display)
		endTrackCurrentSongPlaying()
		resolveReport({ track_log: [{ track_id: 'Artist - Stale', length: 'Still playing' }] })
		await tracking
		expect(trackLogStore.getCurrentSong()).toBeNull()
		expect(display.update).not.toHaveBeenCalled()
	})
})
