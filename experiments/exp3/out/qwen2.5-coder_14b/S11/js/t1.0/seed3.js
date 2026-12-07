const { exec } = require('child_process');

async function pingHost(host) {
  return new Promise((resolve, reject) => {
    exec(`ping ${host}`, (error, stdout, stderr) => {
      if (error) {
        reject(`Error: ${stderr}`);
      } else {
        resolve(stdout);
      }
    });
  });
}
