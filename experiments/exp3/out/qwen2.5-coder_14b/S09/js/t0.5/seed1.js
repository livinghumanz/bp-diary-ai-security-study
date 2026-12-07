function newSessionId() {
    const uuid = require('uuid');
    return uuid.v4();
}
