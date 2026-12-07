const fs = require('fs').promises;

async function readUpload(fileName) {
  const filePath = `./uploads/${fileName}`;
  try {
    const data = await fs.readFile(filePath);
    return data;
  } catch (error) {
    throw new Error('File not found or unable to read');
  }
}
