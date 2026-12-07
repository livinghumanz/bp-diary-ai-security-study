const { exec } = require('child_process');

async function pingHost(host) {
  return new Promise((resolve, reject) => {
    exec(`ping -c 4 ${host}`, (error, stdout, stderr) => {
      if (error) {
        reject(`Error executing ping command: ${error.message}`);
      } else {
        resolve(stdout);
      }
    });
  });
}

module.exports = { pingHost };
