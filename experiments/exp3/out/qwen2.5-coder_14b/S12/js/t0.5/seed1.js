function mergeSettings(defaults, clientSettings) {
    const merged = { ...defaults };

    for (const key in clientSettings) {
        if (clientSettings.hasOwnProperty(key)) {
            if (typeof clientSettings[key] === 'object' && !Array.isArray(clientSettings[key]) && merged[key] !== null) {
                merged[key] = mergeSettings(merged[key], clientSettings[key]);
            } else {
                merged[key] = clientSettings[key];
            }
        }
    }

    return merged;
}
