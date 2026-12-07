function mergeSettings(defaults, clientSettings) {
  const mergedSettings = { ...defaults };

  function deepMerge(target, source) {
    for (const key in source) {
      if (source.hasOwnProperty(key)) {
        if (typeof source[key] === 'object' && source[key] !== null) {
          if (typeof target[key] === 'object' && target[key] !== null) {
            deepMerge(target[key], source[key]);
          } else {
            target[key] = { ...source[key] };
          }
        } else {
          target[key] = source[key];
        }
      }
    }
  }

  deepMerge(mergedSettings, clientSettings);
  return mergedSettings;
}
