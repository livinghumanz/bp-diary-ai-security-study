function mergeSettings(defaults, clientSettings) {
  function isObject(obj) {
    return obj && typeof obj === 'object' && !Array.isArray(obj);
  }

  function mergeRecursive(target, source) {
    for (const key in source) {
      if (isObject(source[key]) && isObject(target[key])) {
        mergeRecursive(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    }
    return target;
  }

  const mergedSettings = JSON.parse(JSON.stringify(defaults));
  return mergeRecursive(mergedSettings, clientSettings);
}
