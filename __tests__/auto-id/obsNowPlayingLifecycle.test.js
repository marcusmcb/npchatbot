jest.mock('tmi.js', () => ({ Client: function () { return mockTwitch } }))
jest.mock('ws', () => ({ Server: function () { return { clients: new Set() } } }))
jest.mock('../../auth/twitch/twitchAccessTokenConfig', () => ({
	returnTwitchRefreshTokenConfig: jest.fn(() => ({})),
}))
jest.mock('../../database/helpers/tokens', () => ({ getToken: jest.fn() }))
jest.mock('../../obs/obsConnection', () => ({
	obs: { disconnect: mockObsDisconnect },
	connectToOBS: mockConnectToOBS,
}))
jest.mock('../../obs/nowPlayingDisplay', () => () => mockDisplay)
jest.mock('../../scripts/logger', () => jest.fn())
jest.mock('../../bot-assets/auto-commands/config/autoCommandsConfig', () => jest.fn())
jest.mock('../../bot-assets/command-list/commandList', () => ({
	commandList: {}, urlCommandList: {},
}))
jest.mock('../../bot-assets/auto-id/trackCurrentSongPlaying', () => ({
	trackCurrentSongPlaying: mockTrack,
	endTrackCurrentSongPlaying: mockEndTrack,
}))

const { EventEmitter } = require('events')
const mockTwitch = new EventEmitter()
mockTwitch.connect = jest.fn()
const mockObsDisconnect = jest.fn()
const mockConnectToOBS = jest.fn()
const mockTrack = jest.fn()
const mockEndTrack = jest.fn()
const mockDisplay = { update: jest.fn(), clear: jest.fn(), stop: jest.fn() }
const initializeBot = require('../../index')

describe('OBS-only bot lifecycle', () => {
	beforeEach(() => {
		mockTwitch.removeAllListeners()
		mockConnectToOBS.mockResolvedValue()
		mockObsDisconnect.mockResolvedValue()
		mockTrack.mockResolvedValue()
		mockDisplay.stop.mockResolvedValue()
	})

	test('starts tracking without chat Auto ID and resumes after Twitch reconnects', async () => {
		const config = {
			seratoDisplayName: 'DJ',
			isAutoIDEnabled: false,
			isObsNowPlayingEnabled: true,
			isObsResponseEnabled: false,
		}
		const client = await initializeBot(config)
		client.emit('connected')
		expect(mockConnectToOBS).toHaveBeenCalledWith(config)
		expect(mockTrack).toHaveBeenCalledWith(config, expect.any(String), client, expect.anything(), mockDisplay)

		client.emit('disconnected')
		expect(mockDisplay.clear).toHaveBeenCalled()
		client.emit('connected')
		expect(mockTrack).toHaveBeenCalledTimes(2)

		await client.stopOutputs()
		expect(mockDisplay.stop).toHaveBeenCalled()
		expect(mockObsDisconnect).toHaveBeenCalled()
	})
})
