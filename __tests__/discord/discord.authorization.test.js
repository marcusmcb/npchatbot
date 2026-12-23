const axios = require('axios')
const MockAdapter = require('axios-mock-adapter')
const request = require('supertest')
const db = require('../../database/database')
const keytar = require('keytar')
const { getToken } = require('../../database/helpers/tokens')
const { startDiscordCallbackServer } = require('../../auth/discord/discordCallbackServer')

let server
let mock
let send

beforeEach(async () => {
	mock = new MockAdapter(axios)
	send = jest.fn()
	jest.spyOn(db.users, 'findOne').mockImplementation((query, cb) => cb(null, { _id: 'auth-test' }))
	jest.spyOn(db.users, 'update').mockImplementation((query, update, options, cb) => cb(null, 1))
	await keytar.deletePassword('npchatbot-discord', 'auth-test')
	server = startDiscordCallbackServer({ port: 0, wss: { clients: [{ readyState: 1, send }] } })
})

afterEach(async () => {
	mock.restore()
	jest.restoreAllMocks()
	await new Promise((resolve) => server.close(resolve))
})

test('returns success only after storing credentials and non-secret metadata', async () => {
	mock.onPost('https://discord.com/api/oauth2/token').reply(200, {
		access_token: 'access', refresh_token: 'refresh',
		webhook: { url: 'https://discord.example/secret', channel_id: 'channel' },
	})
	const response = await request(server).get('/auth/discord/callback?code=example')
	expect(response.status).toBe(200)
	expect((await getToken('discord', 'auth-test')).webhook.url).toBe('https://discord.example/secret')
	expect(db.users.update).toHaveBeenCalledWith(
		{ _id: 'auth-test' }, { $set: { discord: {
			channel_id: 'channel', guild_id: undefined, webhook_id: undefined,
		} } }, {}, expect.any(Function)
	)
	expect(send).toHaveBeenCalledWith('npChatbot successfully linked to your Discord channel')
})

test.each(['exchange', 'missing webhook', 'storage'])('reports %s failures instead of success', async (failure) => {
	if (failure === 'exchange') {
		mock.onPost('https://discord.com/api/oauth2/token').reply(400, { code: 30007 })
	} else {
		mock.onPost('https://discord.com/api/oauth2/token').reply(200, {
			access_token: 'access', ...(failure === 'storage' && { webhook: { url: 'https://discord.example/secret' } }),
		})
		if (failure === 'storage') jest.spyOn(keytar, 'setPassword').mockRejectedValueOnce(new Error('unavailable'))
	}
	const response = await request(server).get('/auth/discord/callback?code=example')
	expect(response.status).toBe(500)
	expect(send).toHaveBeenCalledWith('Error during Discord auth.')
	expect(send).not.toHaveBeenCalledWith('npChatbot successfully linked to your Discord channel')
})
