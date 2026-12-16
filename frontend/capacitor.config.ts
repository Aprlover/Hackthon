import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.axiom.calculusgambit',
  appName: '数理棋局',
  webDir: 'dist',
  server: {
    // Use http scheme + cleartext so both Campus LAN dev HTTP (e.g. http://10.106.14.88:8000)
    // and Production Cloud HTTPS (https://...) API requests work cleanly without Mixed-Content blocks.
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#FFFFFF',
    webContentsDebuggingEnabled: false,
  },
}

export default config
