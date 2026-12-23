// obs/obsConnection.js
const OBSWebSocket = require('obs-websocket-js').default
const safeHttpError = require('../scripts/safeHttpError')

const connectToOBS = async (config) => {
	if (config.isObsResponseEnabled === true || config.isObsNowPlayingEnabled === true) {
		const obsWebsocketAddress = 'ws://' + config.obsWebsocketAddress
		try {
			await obs.connect(obsWebsocketAddress, config.obsWebsocketPassword)			
		} catch (error) {
			console.error('Failed to connect to OBS:', safeHttpError(error))
			throw error
		}
	} else {
		return
	}
}

const obs = new OBSWebSocket()

module.exports = { obs, connectToOBS }
