const { exec } = require('child_process');

async function pingHost(host) {
  return new Promise((resolve, reject) => {
    const command = `ping ${host}`;
    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(error);
      } else {
        resolve(stdout);
      }
    });
  });
}
