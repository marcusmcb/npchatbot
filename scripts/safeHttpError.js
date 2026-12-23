const safeHttpError = (error) => {
	const details = []
	const status = error?.response?.status
	const providerCode = error?.response?.data?.code
	if (Number.isInteger(status) && status >= 100 && status <= 599) {
		details.push(`HTTP ${status}`)
	}
	if (Number.isSafeInteger(providerCode) && providerCode >= 0) {
		details.push(`provider code ${providerCode}`)
	}
	const networkCodes = ['ECONNABORTED', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT']
	if (networkCodes.includes(error?.code)) {
		details.push(error.code)
	}
	return details.length ? details.join(', ') : 'details unavailable'
}

module.exports = safeHttpError
