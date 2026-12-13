const { EventEmitter } = require('events')
const createNowPlayingDisplay = require('../../obs/nowPlayingDisplay')

describe('OBS now playing display', () => {
	let obs
	let messages
	let display

	beforeEach(() => {
		jest.useFakeTimers()
		jest.spyOn(console, 'error').mockImplementation(() => {})
		obs = new EventEmitter()
		obs.call = jest.fn().mockResolvedValue({})
		obs.connect = jest.fn().mockResolvedValue({})
		messages = { readyState: 1, send: jest.fn() }
		display = createNowPlayingDisplay(obs, {
			obsWebsocketAddress: 'localhost:4455',
			obsWebsocketPassword: '',
		}, { clients: new Set([messages]) })
	})

	afterEach(() => {
		jest.clearAllTimers()
		jest.useRealTimers()
		jest.restoreAllMocks()
	})

	test('updates the dedicated source without a clear timer and clears on stop', async () => {
		display.update('Artist - Title')
		await jest.advanceTimersByTimeAsync(60000)
		expect(obs.call).toHaveBeenCalledTimes(1)
		expect(obs.call).toHaveBeenCalledWith('SetInputSettings', {
			inputName: 'obs-now-playing-enabled',
			inputSettings: { text: 'Now Playing:\n\nArtist -\nTitle' },
		})
		await display.stop()
		expect(obs.call).toHaveBeenLastCalledWith('SetInputSettings', {
			inputName: 'obs-now-playing-enabled',
			inputSettings: { text: '' },
		})
	})

	test('reconnects and resynchronizes the latest published song', async () => {
		display.update('Artist - First')
		await jest.advanceTimersByTimeAsync(0)
		obs.emit('ConnectionClosed')
		display.update('Artist - Second')
		await jest.advanceTimersByTimeAsync(5000)
		expect(messages.send).toHaveBeenCalledWith(expect.stringContaining('OBS disconnected'))
		expect(obs.connect).toHaveBeenCalledWith('ws://localhost:4455', '')
		expect(obs.call).toHaveBeenLastCalledWith('SetInputSettings', {
			inputName: 'obs-now-playing-enabled',
			inputSettings: { text: 'Now Playing:\n\nArtist -\nSecond' },
		})
		await display.stop()
	})

	test('reports and retries a missing source without interrupting updates', async () => {
		obs.call.mockRejectedValueOnce(new Error('source not found'))
		display.update('Artist - Title')
		await jest.advanceTimersByTimeAsync(5000)
		expect(messages.send).toHaveBeenCalledWith(expect.stringContaining('could not update'))
		expect(obs.call).toHaveBeenCalledTimes(2)
		await display.stop()
	})

	test('clears on Twitch disconnect and can display songs again after reconnect', async () => {
		display.update('Artist - First')
		display.clear()
		display.update('Artist - Second')
		await jest.advanceTimersByTimeAsync(0)
		expect(obs.call.mock.calls.map((call) => call[1].inputSettings.text)).toEqual([
			'Now Playing:\n\nArtist -\nFirst', '', 'Now Playing:\n\nArtist -\nSecond',
		])
		await display.stop()
	})

	test('preserves additional separators or a title without an artist separator', async () => {
		display.update('Artist - Title - Remix')
		display.update('Unknown title')
		await jest.advanceTimersByTimeAsync(0)
		expect(obs.call.mock.calls.map((call) => call[1].inputSettings.text)).toEqual([
			'Now Playing:\n\nArtist -\nTitle - Remix',
			'Now Playing:\n\nUnknown title',
		])
		await display.stop()
	})
})
