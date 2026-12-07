function mergeSettings(defaults, clientSettings) {
    const merged = { ...defaults };

    for (const key in clientSettings) {
        if (clientSettings.hasOwnProperty(key)) {
            if (typeof clientSettings[key] === 'object' && typeof merged[key] === 'object') {
                merged[key] = mergeSettings(merged[key], clientSettings[key]);
            } else {
                merged[key] = clientSettings[key];
            }
        }
    }

    return merged;
}
