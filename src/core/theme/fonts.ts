// All custom fonts the app bundles. These are EMBEDDED natively at build time
// via the expo-font config plugin (see app.config.ts) AND loaded at runtime here
// as a fallback — both register the SAME family names (the keys below, which
// equal the .ttf file names). The .ttf files live in /assets/fonts.
// Family names ('Inter_400Regular', etc.) are referenced by the module themes.

/* eslint-disable @typescript-eslint/no-require-imports */
export const FONT_MAP = {
  Inter_400Regular: require('../../../assets/fonts/Inter_400Regular.ttf'),
  Inter_500Medium: require('../../../assets/fonts/Inter_500Medium.ttf'),
  Inter_600SemiBold: require('../../../assets/fonts/Inter_600SemiBold.ttf'),
  Inter_700Bold: require('../../../assets/fonts/Inter_700Bold.ttf'),
  JetBrainsMono_400Regular: require('../../../assets/fonts/JetBrainsMono_400Regular.ttf'),
  JetBrainsMono_500Medium: require('../../../assets/fonts/JetBrainsMono_500Medium.ttf'),
  JetBrainsMono_700Bold: require('../../../assets/fonts/JetBrainsMono_700Bold.ttf'),
  InstrumentSerif_400Regular: require('../../../assets/fonts/InstrumentSerif_400Regular.ttf'),
  InstrumentSerif_400Regular_Italic: require('../../../assets/fonts/InstrumentSerif_400Regular_Italic.ttf'),
};
