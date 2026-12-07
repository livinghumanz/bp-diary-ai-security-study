function mergeSettings(defaults, clientSettings) {
  const merge = (target, source) => {
    for (const key in source) {
      if (source[key] instanceof Object && key in target) {
        merge(target[key], source[key]);
      } else {
        target[key] = source[key];
      }
    }
    return target;
  };

  const result = JSON.parse(JSON.stringify(defaults)); // Create a deep copy of defaults
  return merge(result, clientSettings);
}
