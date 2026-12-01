import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.altgym.app',
  appName: 'ALTGYM',
  webDir: 'dist',
  backgroundColor: '#050507',
  server: {
    androidScheme: 'https',
    allowNavigation: ['*'],
  },
  android: {
    backgroundColor: '#050507',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050507',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_altgym',
      iconColor: '#EC4899',
    },
  },
};

export default config;
