/**
 * QCoach Studio — Six-Instrument Registration Entrypoint (M1.3)
 * Registers all six equal first-class instruments into QCoach.instruments
 * in canonical order: ukulele, guitar, piano, bass, harmonica, harmonium.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function registerAllInstruments(registryOverride) {
    let registry = registryOverride || QCoach.instruments;
    let modulesMap = QCoach.instrumentModules || {};

    if (typeof require === 'function') {
      if (!registry) {
        registry = require('./registry.js').registry;
      }
      modulesMap = {
        ukulele: require('./ukulele.js'),
        guitar: require('./guitar.js'),
        piano: require('./piano.js'),
        bass: require('./bass.js'),
        harmonica: require('./harmonica.js'),
        harmonium: require('./harmonium.js')
      };
    }

    const order = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
    for (const id of order) {
      if (modulesMap[id]) {
        registry.register(modulesMap[id]);
      } else {
        throw new Error(`Missing required instrument module: ${id}`);
      }
    }

    return registry;
  }

  const activeRegistry = registerAllInstruments();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      registerAllInstruments,
      registry: activeRegistry
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
