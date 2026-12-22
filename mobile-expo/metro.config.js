const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// NativeWind compile `global.css` (directives Tailwind) en styles React Native.
// `inlineRem` : 1rem = 14px — l'échelle typographique est pensée pour le mobile
// (écrans 360×640 d'abord), pas pour le web (16px).
module.exports = withNativeWind(config, { input: './global.css', inlineRem: 14 });
