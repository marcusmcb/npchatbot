const fs = require('fs')
const os = require('os')
const path = require('path')
const Datastore = jest.requireActual('nedb')
const keytar = require('keytar')
const { getToken, storeToken } = require('../../database/helpers/tokens')
const { migrateUserTokensForProviders } = require('../../database/helpers/migrateTokens')
const {
	getDiscordWebhook,
	saveDiscordAuthorization,
	migrateDiscordWebhooks,
} = require('../../database/helpers/discordWebhook')

const oldUrl = 'https://discord.example/old-secret'
const newUrl = 'https://discord.example/new-secret'
let dir
let db

const insert = (user) => new Promise((resolve, reject) =>
	db.users.insert(user, (error, doc) => error ? reject(error) : resolve(doc))
)
const find = () => new Promise((resolve, reject) =>
	db.users.findOne({ _id: 'webhook-test' }, (error, doc) => error ? reject(error) : resolve(doc))
)

beforeEach(async () => {
	dir = fs.mkdtempSync(path.join(os.tmpdir(), 'npchatbot-webhook-test-'))
	db = { users: new Datastore({ filename: path.join(dir, 'users.db') }) }
	await new Promise((resolve, reject) =>
		db.users.loadDatabase((error) => error ? reject(error) : resolve())
	)
	await keytar.deletePassword('npchatbot-discord', 'webhook-test')
	await keytar.deletePassword('npchatbot-discord', 'default')
})

afterEach(() => {
	jest.restoreAllMocks()
	fs.rmSync(dir, { recursive: true, force: true })
})

test('migrates the URL and legacy tokens and removes historical copies from the active database', async () => {
	await insert({ _id: 'webhook-test', discord: {
		webhook_url: oldUrl, access_token: 'legacy-access', refresh_token: 'legacy-refresh',
	} })
	expect(fs.readFileSync(db.users.filename, 'utf8')).toContain(oldUrl)
	await migrateDiscordWebhooks(db)
	expect(await getToken('discord', 'webhook-test')).toMatchObject({
		access_token: 'legacy-access', refresh_token: 'legacy-refresh', webhook: { url: oldUrl },
	})
	expect((await find()).discord.webhook_url).toBeUndefined()
	expect(fs.readFileSync(db.users.filename, 'utf8')).not.toContain(oldUrl)
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(oldUrl)
})

test('preserves existing secure credentials and prefers their webhook over a legacy URL', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	await storeToken('discord', 'webhook-test', { refresh_token: 'secure-refresh', webhook: { url: newUrl } })
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(newUrl)
	expect(await getToken('discord', 'webhook-test')).toMatchObject({ refresh_token: 'secure-refresh' })
	expect(fs.readFileSync(db.users.filename, 'utf8')).not.toContain(oldUrl)
})

test('preserves credentials from the legacy default account', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	await storeToken('discord', 'default', { refresh_token: 'default-refresh' })
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(oldUrl)
	expect(await getToken('discord', 'webhook-test')).toMatchObject({
		refresh_token: 'default-refresh', webhook: { url: oldUrl },
	})
})

test('retains the legacy URL if updating the database fails', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	const update = jest.spyOn(db.users, 'update').mockImplementationOnce((query, changes, options, callback) =>
		callback(new Error('database unavailable'))
	)
	await expect(getDiscordWebhook(db, 'webhook-test')).rejects.toThrow('database unavailable')
	expect((await find()).discord.webhook_url).toBe(oldUrl)
	update.mockRestore()
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(oldUrl)
})

test('leaves legacy data intact if a secure write or verification fails', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	const write = jest.spyOn(keytar, 'setPassword').mockRejectedValueOnce(new Error('unavailable'))
	await expect(getDiscordWebhook(db, 'webhook-test')).rejects.toThrow()
	expect((await find()).discord.webhook_url).toBe(oldUrl)
	write.mockRestore()
	const read = jest.spyOn(keytar, 'getPassword')
		.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
	await expect(getDiscordWebhook(db, 'webhook-test')).rejects.toThrow('verification')
	expect((await find()).discord.webhook_url).toBe(oldUrl)
	read.mockRestore()
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(oldUrl)
})

test('retains the legacy URL if the credential store cannot be read', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	jest.spyOn(keytar, 'getPassword').mockRejectedValueOnce(new Error('unavailable'))
	await expect(getDiscordWebhook(db, 'webhook-test')).rejects.toThrow('unavailable')
	expect((await find()).discord.webhook_url).toBe(oldUrl)
})

test('retries compaction when cleanup fails', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	const persist = jest.spyOn(db.users.persistence, 'persistCachedDatabase')
		.mockImplementationOnce((callback) => callback(new Error('disk error')))
	await expect(getDiscordWebhook(db, 'webhook-test')).rejects.toThrow('disk error')
	expect((await find()).discord.webhook_cleanup_pending).toBe(true)
	expect(fs.readFileSync(db.users.filename, 'utf8')).toContain(oldUrl)
	persist.mockRestore()
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(oldUrl)
	expect((await find()).discord.webhook_cleanup_pending).toBeUndefined()
	expect(fs.readFileSync(db.users.filename, 'utf8')).not.toContain(oldUrl)
})

test('serializes migration and reauthorization without restoring the old webhook', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	const auth = {
		access_token: 'new-access', refresh_token: 'new-refresh',
		webhook: { url: newUrl, channel_id: 'channel' },
	}
	await Promise.all([
		getDiscordWebhook(db, 'webhook-test'),
		saveDiscordAuthorization(db, 'webhook-test', auth, 'code'),
	])
	expect(await getDiscordWebhook(db, 'webhook-test')).toBe(newUrl)
	expect(await getToken('discord', 'webhook-test')).toMatchObject(auth)
	expect((await find()).discord).toEqual({ channel_id: 'channel' })
	expect(fs.readFileSync(db.users.filename, 'utf8')).not.toContain(oldUrl)
})

test('does not let generic token migration overwrite a newer Discord authorization', async () => {
	const legacy = { _id: 'webhook-test', discord: {
		webhook_url: oldUrl, access_token: 'old-access', refresh_token: 'old-refresh',
	} }
	await insert(legacy)
	const auth = { access_token: 'new-access', refresh_token: 'new-refresh', webhook: { url: newUrl } }
	await Promise.all([
		saveDiscordAuthorization(db, 'webhook-test', auth, 'code'),
		migrateUserTokensForProviders(legacy, ['discord'], db),
	])
	expect(await getToken('discord', 'webhook-test')).toMatchObject(auth)
})

test('does not delete an existing credential when reauthorization cannot be saved', async () => {
	await insert({ _id: 'webhook-test', discord: { webhook_url: oldUrl } })
	await storeToken('discord', 'webhook-test', { webhook: { url: oldUrl } })
	jest.spyOn(keytar, 'setPassword').mockRejectedValueOnce(new Error('unavailable'))
	await expect(saveDiscordAuthorization(db, 'webhook-test', {
		access_token: 'new-access', webhook: { url: newUrl },
	}, 'code')).rejects.toThrow()
	expect((await getToken('discord', 'webhook-test')).webhook.url).toBe(oldUrl)
	expect((await find()).discord.webhook_url).toBe(oldUrl)
})
