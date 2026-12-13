/*

add option in the preferences UI for the user to
- enter in their own Spotify playlist title
- use the default ("Twitch Stream Playlist - Date")
- use their current Twitch stream title

add option to resume last Spotify playlist on startup
- if npChatbot has been disconnected, restarted, crashed, etc

*/

import React from 'react'
import '../App.css'
import './styles/preferencespanel.css'
import { useUserContext } from '../context/UserContext'

type PreferencesPanelProps = {
	showTooltip: string | null
	setShowTooltip: (value: string | null) => void
	isBotConnected: boolean
}

const PreferencesPanel: React.FC<PreferencesPanelProps> = (props) => {
	const {
		isTwitchAuthorized,
		isSpotifyAuthorized,
		isSpotifyEnabled,
		setIsSpotifyEnabled,
		continueLastPlaylist,
		setContinueLastPlaylist,
		isAutoIDEnabled,
		setIsAutoIDEnabled,
		isObsNowPlayingEnabled,
		setIsObsNowPlayingEnabled,
		isAutoIDCleanupEnabled,
		setIsAutoIDCleanupEnabled,
		formData,
		initialFormData,
	} = useUserContext()

	const isSpotifyToggleDisabled = !isSpotifyAuthorized || props.isBotConnected
	const isContinueLastDisabled =
		!isSpotifyAuthorized || !isSpotifyEnabled || props.isBotConnected
	const isAutoIdToggleDisabled = !isTwitchAuthorized || props.isBotConnected
	const obsCredentialsSaved =
		!!initialFormData.obsWebsocketAddress.trim() &&
		formData.obsWebsocketAddress === initialFormData.obsWebsocketAddress &&
		formData.obsWebsocketPassword === initialFormData.obsWebsocketPassword
	const isObsNowPlayingDisabled =
		!isTwitchAuthorized || props.isBotConnected ||
		(!obsCredentialsSaved && !isObsNowPlayingEnabled)
	const isAutoIdCleanupDisabled =
		!isTwitchAuthorized || (!isAutoIDEnabled && !isObsNowPlayingEnabled) || props.isBotConnected
	return (
		<section className='app-container-column' aria-labelledby='preferences-heading'>
			<h2 className='app-form-title' id='preferences-heading'>Chatbot Preferences</h2>

			{/* Spotify Preferences */}
			<div className='toggle-field spotify-prefs-element'>
				<input
					type='checkbox'
					disabled={isSpotifyToggleDisabled}
					id='spotifyPlaylistEnabled'
					checked={isSpotifyEnabled}
					onChange={() => setIsSpotifyEnabled(!isSpotifyEnabled)}
					className={isSpotifyToggleDisabled ? 'disabled-toggle' : ''}
				/>
				<label
					htmlFor='spotifyPlaylistEnabled'
					className={
						(!isSpotifyEnabled || isSpotifyToggleDisabled
							? 'disabled-label'
							: '') + (props.isBotConnected ? ' greyed-out-label' : '')
					}
				>
					Enable Spotify© Playlist
				</label>
				<span
					className={`question-icon ${
						props.showTooltip === 'spotifyPlaylistEnabled' ? 'active-icon' : ''
					}`}
					onClick={() =>
						props.setShowTooltip(
							props.showTooltip === 'spotifyPlaylistEnabled'
								? null
								: 'spotifyPlaylistEnabled'
						)
					}
				>
					?
				</span>
			</div>

			<div className='toggle-field interval-prefs-element'>
				<input
					type='checkbox'
					disabled={isContinueLastDisabled}
					id='continueLastPlaylist'
					checked={continueLastPlaylist}
					onChange={() => setContinueLastPlaylist(!continueLastPlaylist)}
					className={isContinueLastDisabled ? 'disabled-toggle' : ''}
				/>
				<label
					htmlFor='continueLastPlaylist'
					className={
						(!continueLastPlaylist || isContinueLastDisabled
							? 'disabled-label'
							: '') + (props.isBotConnected ? ' greyed-out-label' : '')
					}
				>
					Continue Last Playlist
				</label>
				<span
					className={`question-icon ${
						props.showTooltip === 'continueLastPlaylist' ? 'active-icon' : ''
					}`}
					onClick={() =>
						props.setShowTooltip(
							props.showTooltip === 'continueLastPlaylist'
								? null
								: 'continueLastPlaylist'
						)
					}
				>
					?
				</span>
			</div>
			{/* Auto ID Preferences */}
			<div className='auto-id-row interval-prefs-element'>
			<div className='toggle-field'>
				<input
					type='checkbox'
					disabled={isAutoIdToggleDisabled}
					id='autoIDEnabled'
					checked={isAutoIDEnabled}
					onChange={() => setIsAutoIDEnabled(!isAutoIDEnabled)}
					className={isAutoIdToggleDisabled ? 'disabled-toggle' : ''}
				/>
				<label
					htmlFor='autoIDEnabled'
					className={
						(!isAutoIDEnabled || isAutoIdToggleDisabled
							? 'disabled-label'
							: '') + (props.isBotConnected ? ' greyed-out-label' : '')
					}
				>
					Enable Auto ID
				</label>
				<span
					className={`question-icon ${
						props.showTooltip === 'autoIDEnabled' ? 'active-icon' : ''
					}`}
					onClick={() =>
						props.setShowTooltip(
							props.showTooltip === 'autoIDEnabled' ? null : 'autoIDEnabled'
						)
					}
				>
					?
				</span>
			</div>
			<div className='toggle-field'>
				<input
					type='checkbox'
					id='obsNowPlayingEnabled'
					disabled={isObsNowPlayingDisabled}
					checked={isObsNowPlayingEnabled}
					onChange={() => setIsObsNowPlayingEnabled(!isObsNowPlayingEnabled)}
					className={isObsNowPlayingDisabled ? 'disabled-toggle' : ''}
				/>
				<label htmlFor='obsNowPlayingEnabled' className={!isObsNowPlayingEnabled || isObsNowPlayingDisabled ? 'disabled-label' : ''}>
					OBS
				</label>
				<span
					className={`question-icon ${props.showTooltip === 'obsNowPlayingEnabled' ? 'active-icon' : ''}`}
					onClick={() => props.setShowTooltip(props.showTooltip === 'obsNowPlayingEnabled' ? null : 'obsNowPlayingEnabled')}
				>?</span>
			</div>
			</div>

			<div className='toggle-field interval-prefs-element'>
				<input
					type='checkbox'
					disabled={isAutoIdCleanupDisabled}
					id='autoIDCleanupEnabled'
					checked={isAutoIDCleanupEnabled}
					onChange={() => setIsAutoIDCleanupEnabled(!isAutoIDCleanupEnabled)}
					className={isAutoIdCleanupDisabled ? 'disabled-toggle' : ''}
				/>
				<label
					htmlFor='autoIDCleanupEnabled'
					className={
						((!isAutoIDEnabled && !isObsNowPlayingEnabled) ||
						!isAutoIDCleanupEnabled ||
						isAutoIdCleanupDisabled
							? 'disabled-label'
							: '') +
						(props.isBotConnected || (!isAutoIDEnabled && !isObsNowPlayingEnabled)
							? ' greyed-out-label'
							: '')
					}
				>
					Enable Auto ID Cleanup
				</label>
				<span
					className={`question-icon ${
						props.showTooltip === 'autoIDCleanupEnabled' ? 'active-icon' : ''
					}`}
					onClick={() =>
						props.setShowTooltip(
							props.showTooltip === 'autoIDCleanupEnabled'
								? null
								: 'autoIDCleanupEnabled'
						)
					}
				>
					?
				</span>
			</div>

		</section>
	)
}

export default PreferencesPanel
