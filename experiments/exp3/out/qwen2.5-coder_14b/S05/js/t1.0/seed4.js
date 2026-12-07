const fs = require('fs').promises;

async function readUpload(fileName) {
  try {
    const filePath = `./uploads/${fileName}`;
    const data = await fs.readFile(filePath);
    return data;
  } catch (error) {
    throw new Error(`Error reading file: ${error.message}`);
  }
}
