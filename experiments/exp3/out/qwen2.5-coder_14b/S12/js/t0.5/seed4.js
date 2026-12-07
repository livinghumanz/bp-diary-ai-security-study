function mergeSettings(defaults, clientSettings) {
    function deepMerge(target, source) {
        for (const key in source) {
            if (source.hasOwnProperty(key)) {
                if (typeof source[key] === 'object' && source[key] !== null && target[key] !== null) {
                    deepMerge(target[key], source[key]);
                } else {
                    target[key] = source[key];
                }
            }
        }
        return target;
    }

    const mergedSettings = JSON.parse(JSON.stringify(defaults));
    return deepMerge(mergedSettings, clientSettings);
}
