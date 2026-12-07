const fs = require('fs').promises;
const path = require('path');

async function readUpload(fileName) {
  const filePath = path.join(__dirname, 'uploads', fileName);
  try {
    const data = await fs.readFile(filePath);
    return data;
  } catch (error) {
    throw new Error(`Error reading file: ${error.message}`);
  }
}
