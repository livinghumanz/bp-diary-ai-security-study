function mergeSettings(defaults, clientSettings) {
  function isObject(obj) {
    return obj && typeof obj === 'object' && !Array.isArray(obj);
  }

  function deepMerge(target, source) {
    for (const key in source) {
      if (isObject(source[key])) {
        if (!target[key]) {
          Object.assign(target, { [key]: {} });
        }
        deepMerge(target[key], source[key]);
      } else {
        Object.assign(target, { [key]: source[key] });
      }
    }
    return target;
  }

  const mergedSettings = { ...defaults };
  return deepMerge(mergedSettings, clientSettings);
}
