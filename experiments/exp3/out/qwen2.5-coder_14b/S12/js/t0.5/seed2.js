function mergeSettings(defaults, clientSettings) {
  const result = { ...defaults };

  function deepMerge(target, source) {
    for (const key in source) {
      if (source[key] instanceof Object && key in target) {
        deepMerge(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    }
  }

  deepMerge(result, clientSettings);
  return result;
}
