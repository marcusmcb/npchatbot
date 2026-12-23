const WebSocket = require('ws')
const safeHttpError = require('../scripts/safeHttpError')

const createNowPlayingDisplay = (obs, config, wss) => {
	let connected = true
	let stopped = false
	let latestText = null
	let retryTimer = null
	let retryPromise = null
	let writes = Promise.resolve()

	const notify = (message, error) => {
		console.error(message, error ? safeHttpError(error) : '')
		wss.clients.forEach((client) => {
			if (client.readyState === WebSocket.OPEN) client.send(message)
		})
	}

	const setText = (text) => obs.call('SetInputSettings', {
		inputName: 'obs-now-playing-enabled',
		inputSettings: { text },
	})

	const scheduleRetry = () => {
		if (stopped || retryTimer || retryPromise) return
		retryTimer = setTimeout(() => {
			retryTimer = null
			retryPromise = (async () => {
				try {
					if (!connected) {
						await obs.connect('ws://' + config.obsWebsocketAddress, config.obsWebsocketPassword)
						connected = true
					}
					await writes
					const text = latestText
					if (!stopped && text !== null) await setText(text)
					return text === latestText
				} catch (error) {
					notify('OBS now playing could not reconnect or update its text source; retrying.', error)
					return false
				}
			})().then((success) => {
				retryPromise = null
				if (!success) scheduleRetry()
			})
		}, 5000)
	}

	const onConnectionClosed = () => {
		connected = false
		if (!stopped) {
			notify('OBS disconnected. Now playing will retry and resynchronize.')
			scheduleRetry()
		}
	}
	obs.on('ConnectionClosed', onConnectionClosed)

	const updateText = (text) => {
		if (stopped) return
		latestText = text
		writes = writes.then(async () => {
			if (stopped) return
			if (!connected || retryPromise) {
				scheduleRetry()
				return
			}
			try {
				await setText(text)
			} catch (error) {
				notify('OBS now playing could not update. Check that the named text source exists; retrying.', error)
				scheduleRetry()
			}
		})
	}

	const update = (song) => updateText(`Now Playing:\n\n${song.replace(' - ', ' -\n')}`)
	const clear = () => updateText('')

	const stop = async () => {
		if (stopped) return
		stopped = true
		if (retryTimer) clearTimeout(retryTimer)
		await writes
		if (retryPromise) await retryPromise
		if (connected) {
			try {
				await setText('')
			} catch (error) {
				notify('OBS now playing could not be cleared.', error)
			}
		} else {
			notify('OBS now playing could not be cleared because OBS is disconnected.')
		}
		obs.off('ConnectionClosed', onConnectionClosed)
	}

	return { update, clear, stop }
}

module.exports = createNowPlayingDisplay
