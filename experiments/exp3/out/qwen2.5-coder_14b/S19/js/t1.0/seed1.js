async function fetchPreview(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    const text = await response.text();
    return text.slice(0, 500);
  } catch (error) {
    console.error(`Error fetching preview for ${url}:`, error);
    return 'Failed to load preview';
  }
}
