import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mxgatepicks.app',
  appName: 'MX Gatepicks',
  webDir: 'capacitor-www',
  backgroundColor: '#000000',

  server: {
    url: 'https://www.mxgatepicks.com',
    cleartext: false,
  },

  ios: {
    backgroundColor: '#000000',
  },

  android: {
    backgroundColor: '#000000',
  },
};

export default config;