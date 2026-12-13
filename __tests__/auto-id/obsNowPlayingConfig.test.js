jest.mock('../../database/helpers/tokens', () => ({ getToken: jest.fn() }))
jest.mock('../../database/helpers/getRefreshToken', () => ({
	getRefreshToken: jest.fn().mockResolvedValue('refresh'),
}))
jest.mock('../../auth/twitch/createTwitchAccessToken', () => ({
	getTwitchRefreshToken: jest.fn().mockResolvedValue({ status: 200 }),
	updateUserToken: jest.fn().mockResolvedValue({}),
}))
jest.mock('../../database/helpers/userData/getUserData', () => jest.fn().mockResolvedValue({ _id: 'user' }))
jest.mock('../../bot-assets/playlist-providers/providerRegistry', () => ({
	getEnabledPlaylistProviders: () => [],
}))
jest.mock('obs-websocket-js', () => ({
	default: jest.fn().mockImplementation(() => ({
		connect: mockConnect,
		disconnect: mockDisconnect,
	})),
}))

const mockConnect = jest.fn()
const mockDisconnect = jest.fn()
const { updateUserData } = require('../../database/helpers/updateUserParams/updateUserParams')
const { handleStartBotScript } = require('../../bot-scripts/handleStartBotScript')
const { getRefreshToken } = require('../../database/helpers/getRefreshToken')
const { getTwitchRefreshToken, updateUserToken } = require('../../auth/twitch/createTwitchAccessToken')
const getUserData = require('../../database/helpers/userData/getUserData')

describe('OBS now playing configuration', () => {
	beforeEach(() => {
		getUserData.mockResolvedValue({ _id: 'user' })
		getRefreshToken.mockResolvedValue('refresh')
		getTwitchRefreshToken.mockResolvedValue({ status: 200 })
		updateUserToken.mockResolvedValue({})
	})

	test('persists and returns the independent preference', async () => {
		const db = { users: {
			findOne: jest.fn((query, callback) => callback(null, { _id: 'user' })),
			update: jest.fn((query, update, options, callback) => callback(null, 1)),
		} }
		const result = await updateUserData(db, { reply: jest.fn() }, {
			_id: 'user',
			isAutoIDEnabled: false,
			isObsNowPlayingEnabled: true,
			obsWebsocketAddress: 'localhost:4455',
		})
		expect(db.users.update).toHaveBeenCalledWith(
			{ _id: 'user' },
			expect.objectContaining({ $set: expect.objectContaining({
				isAutoIDEnabled: false, isObsNowPlayingEnabled: true,
			}) }),
			{},
			expect.any(Function)
		)
		expect(result.data.isObsNowPlayingEnabled).toBe(true)
	})

	test('preflights OBS for now playing without command responses', async () => {
		mockConnect.mockResolvedValue({})
		mockDisconnect.mockResolvedValue()
		const event = { reply: jest.fn() }
		await handleStartBotScript(event, {
			isObsResponseEnabled: false,
			isObsNowPlayingEnabled: true,
			obsWebsocketAddress: 'localhost:4455',
			obsWebsocketPassword: '',
		}, false)
		expect(mockConnect).toHaveBeenCalledWith('ws://localhost:4455', '')
		expect(mockDisconnect).toHaveBeenCalled()
	})

	test('blocks startup when OBS now playing connection fails', async () => {
		mockConnect.mockRejectedValue(new Error('OBS unavailable'))
		const event = { reply: jest.fn() }
		const result = await handleStartBotScript(event, {
			isObsNowPlayingEnabled: true,
			obsWebsocketAddress: 'localhost:4455',
		}, false)
		expect(result).toBe(false)
		expect(event.reply).toHaveBeenCalledWith('start-bot-response', expect.objectContaining({ success: false }))
	})
})
