const { exec } = require('child_process');

async function pingHost(host) {
  return new Promise((resolve, reject) => {
    const command = `ping -c 4 ${host}`;
    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(stderr);
      } else {
        resolve(stdout);
      }
    });
  });
}

module.exports = pingHost;
