import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'org.qaidah.madaniyyah',
  appName: 'القاعدة المدنية',
  webDir: 'dist',
  backgroundColor: '#dce7d4',
  zoomEnabled: true,
  // otherwise the update requests would keep GitHub's cookies, which recognise a visitor
  plugins: { CapacitorCookies: { disabled: true } },
}

export default config
