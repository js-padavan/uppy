import type { GooglePickerState } from '../../lib/companion-client/index.js'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createGooglePickerController,
  createGooglePickerStoreAdapter,
} from '../../lib/companion-client/index.js'
import Uppy from '../../lib/index.js'

/** The part of Google Identity Services' token client config the test reads */
interface TokenClientConfig {
  client_id: string
  include_granted_scopes?: boolean
  /** Google passes a `ClientConfigError`: an `Error` with a `type` */
  error_callback?: (error: Error & { type: string }) => void
}

describe('Google Picker authorization', () => {
  const initTokenClient = vi.fn((config: TokenClientConfig) => ({
    // The user closes Google's popup: no token, no Google API calls after it
    requestAccessToken: () =>
      config.error_callback?.(
        Object.assign(new Error('Popup window closed'), {
          type: 'popup_closed',
        }),
      ),
  }))

  beforeEach(() => {
    // Report Google's scripts as loaded without fetching them
    const appendChild = document.head.appendChild.bind(document.head)
    vi.spyOn(document.head, 'appendChild').mockImplementation(((node: Node) => {
      if (
        node instanceof HTMLScriptElement &&
        new URL(node.src).hostname.endsWith('.google.com')
      ) {
        queueMicrotask(() => node.dispatchEvent(new Event('load')))
        return node
      }
      return appendChild(node)
    }) as typeof document.head.appendChild)

    vi.stubGlobal('gapi', {
      load: (_libraries: string, callback: () => void) => callback(),
      client: { load: async () => {} },
    })
    vi.stubGlobal('google', { accounts: { oauth2: { initTokenClient } } })
  })

  afterEach(() => {
    initTokenClient.mockClear()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each(['drive', 'photos'] as const)(
    'requests a %s token without the scopes the user granted before',
    async (pickerType) => {
      using uppy = new Uppy()
      let state: GooglePickerState = { loading: false, accessToken: undefined }
      const picker = createGooglePickerController({
        uppy,
        store: createGooglePickerStoreAdapter({
          uppy,
          getPluginState: () => state,
          setPluginState: (patch) => {
            state = { ...state, ...patch }
          },
        }),
        storage: {
          getItem: async () => null,
          setItem: async () => {},
          removeItem: async () => {},
        },
        pickerType,
        requestClientId: 'GooglePicker',
        companionUrl: 'http://companion.test',
        clientId: 'client-id',
        apiKey: 'api-key',
        appId: 'app-id',
      })

      await picker.show()
      picker.reset()

      // Google refuses YouTube scopes together with any other scope, so a picker request that pulls
      // in a YouTube grant of the same Google Cloud project fails
      expect(initTokenClient).toHaveBeenCalledTimes(1)
      expect(initTokenClient).toHaveBeenCalledWith(
        expect.objectContaining({
          client_id: 'client-id',
          include_granted_scopes: false,
        }),
      )
    },
  )
})
