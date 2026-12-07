const { exec } = require('child_process');

async function pingHost(host) {
  return new Promise((resolve, reject) => {
    const command = `ping -c 4 ${host}`; // Use -c 4 for 4 packets on Unix-like systems
    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(`Error executing ping command: ${stderr}`);
      } else {
        resolve(stdout);
      }
    });
  });
}

module.exports = pingHost;
