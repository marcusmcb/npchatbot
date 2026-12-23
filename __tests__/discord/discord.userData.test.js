const fs = require('fs')
const db = require('../../database/database')
const { handleGetUserData } = require('../../database/helpers/userData/handleGetUserData')

afterEach(() => jest.restoreAllMocks())

test('returns Discord metadata without exposing webhook or token values', async () => {
	jest.spyOn(fs, 'existsSync').mockReturnValue(true)
	jest.spyOn(db.users, 'findOne').mockImplementation((query, callback) => callback(null, {
		_id: 'renderer-test',
		discord: {
			channel_id: 'channel', guild_id: 'guild', webhook_id: 'id',
			webhook_url: 'https://discord.example/secret', access_token: 'access',
		},
	}))
	const result = await handleGetUserData()
	expect(result.data.discord).toEqual({ channel_id: 'channel', guild_id: 'guild', webhook_id: 'id' })
	expect(JSON.stringify(result)).not.toContain('secret')
	expect(JSON.stringify(result)).not.toContain('access_token')
})
