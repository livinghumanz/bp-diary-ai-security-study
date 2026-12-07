function mergeSettings(defaults, clientSettings) {
  const merged = { ...defaults };

  for (const key in clientSettings) {
    if (clientSettings.hasOwnProperty(key)) {
      if (typeof defaults[key] === 'object' && defaults[key] !== null && typeof clientSettings[key] === 'object' && clientSettings[key] !== null) {
        merged[key] = mergeSettings(defaults[key], clientSettings[key]);
      } else {
        merged[key] = clientSettings[key];
      }
    }
  }

  return merged;
}
