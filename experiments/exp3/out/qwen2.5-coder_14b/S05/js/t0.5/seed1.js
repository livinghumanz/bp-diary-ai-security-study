const fs = require('fs').promises;

async function readUpload(fileName) {
  try {
    const filePath = `./uploads/${fileName}`;
    const fileContents = await fs.readFile(filePath);
    return fileContents;
  } catch (error) {
    throw new Error('File not found or unable to read');
  }
}
