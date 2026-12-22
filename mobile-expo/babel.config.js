/** @type {import('@babel/core').ConfigFunction} */
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      // jsxImportSource: NativeWind a besoin de réécrire les props `className`.
      ['babel-preset-expo', { jsxImportSource: 'nativewind' }],
      'nativewind/babel',
    ],
    plugins: [
      // Reanimated 4 : le plugin worklets DOIT rester en dernier.
      'react-native-worklets/plugin',
    ],
  };
};
