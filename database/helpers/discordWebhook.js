const { getToken, storeToken } = require('./tokens')

const pending = new Map()

const withUserLock = async (userId, operation) => {
	const previous = pending.get(userId) || Promise.resolve()
	const current = previous.catch(() => {}).then(operation)
	pending.set(userId, current)
	try {
		return await current
	} finally {
		if (pending.get(userId) === current) pending.delete(userId)
	}
}

const findUser = (db, userId) => new Promise((resolve, reject) => {
	db.users.findOne({ _id: userId }, (err, user) => err ? reject(err) : resolve(user))
})

const updateUser = (db, userId, update) => new Promise((resolve, reject) => {
	db.users.update({ _id: userId }, update, {}, (err, count) => {
		if (err) return reject(err)
		if (count !== 1) return reject(new Error('Discord user record not found'))
		resolve()
	})
})

const compactUsers = (db) => new Promise((resolve, reject) => {
	const persistence = db.users.persistence
	// NeDB's public compactDatafile does not report errors or accept a callback.
	db.users.executor.push({
		this: persistence,
		fn: persistence.persistCachedDatabase,
		arguments: [(err) => err ? reject(err) : resolve()],
	})
})

const finishCleanup = async (db, userId) => {
	await compactUsers(db)
	await updateUser(db, userId, { $unset: { 'discord.webhook_cleanup_pending': true } })
}

const migrateUnlocked = async (db, userId) => {
	const user = await findUser(db, userId)
	if (!user) throw new Error('Discord user record not found')
	const legacyUrl = user.discord?.webhook_url
	let token = await getToken('discord', userId)
	if (legacyUrl) {
		let copyFallback = false
		if (!token && userId !== 'default') {
			token = await getToken('discord', 'default')
			copyFallback = !!token
		}
		if (token && (typeof token !== 'object' || Array.isArray(token))) {
			throw new Error('Invalid Discord credential format')
		}
		if (!token?.webhook?.url || copyFallback) {
			const legacy = user.discord || {}
			token = {
				...(legacy.access_token && { access_token: legacy.access_token }),
				...((legacy.refresh_token || user.discordRefreshToken || user.discord_refresh_token) && {
					refresh_token: legacy.refresh_token || user.discordRefreshToken || user.discord_refresh_token,
				}),
				...((legacy.authorization_code || legacy.authorizationCode) && {
					authorization_code: legacy.authorization_code || legacy.authorizationCode,
				}),
				...(token || {}),
				webhook: { ...(token?.webhook || {}), url: token?.webhook?.url || legacyUrl },
			}
			await storeToken('discord', userId, token, { preserveExisting: true })
		}
		const verified = await getToken('discord', userId)
		if (!verified?.webhook?.url || verified.webhook.url !== token.webhook.url) {
			throw new Error('Discord webhook credential verification failed')
		}
		await updateUser(db, userId, {
			$set: { 'discord.webhook_cleanup_pending': true },
			$unset: { 'discord.webhook_url': true },
		})
		await finishCleanup(db, userId)
		return verified.webhook.url
	}
	if (user.discord?.webhook_cleanup_pending) await finishCleanup(db, userId)
	return token?.webhook?.url || null
}

const getDiscordWebhook = (db, userId) =>
	withUserLock(userId, () => migrateUnlocked(db, userId))

const saveDiscordAuthorization = (db, userId, tokenData, code) =>
	withUserLock(userId, async () => {
		const user = await findUser(db, userId)
		if (!user) throw new Error('Discord user record not found')
		const token = {
			access_token: tokenData.access_token,
			refresh_token: tokenData.refresh_token,
			authorization_code: code,
			webhook: tokenData.webhook,
		}
		await storeToken('discord', userId, token, { preserveExisting: true })
		const verified = await getToken('discord', userId)
		if (verified?.webhook?.url !== tokenData.webhook.url ||
			verified?.access_token !== tokenData.access_token ||
			verified?.refresh_token !== tokenData.refresh_token) {
			throw new Error('Discord webhook credential verification failed')
		}
		const discord = {
			channel_id: tokenData.webhook.channel_id,
			guild_id: tokenData.webhook.guild_id,
			webhook_id: tokenData.webhook.id,
		}
		if (user.discord?.webhook_url || user.discord?.webhook_cleanup_pending) {
			discord.webhook_cleanup_pending = true
		}
		await updateUser(db, userId, { $set: { discord } })
		if (discord.webhook_cleanup_pending) await finishCleanup(db, userId)
	})

const migrateDiscordWebhooks = async (db) => {
	const users = await new Promise((resolve, reject) =>
		db.users.find({}, (err, docs) => err ? reject(err) : resolve(docs))
	)
	for (const user of users) {
		if (user.discord?.webhook_url || user.discord?.webhook_cleanup_pending) {
			await getDiscordWebhook(db, user._id)
		}
	}
}

module.exports = { getDiscordWebhook, saveDiscordAuthorization, migrateDiscordWebhooks, withUserLock }
