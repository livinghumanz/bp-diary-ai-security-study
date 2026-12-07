async function fetchPreview(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch content: ${response.statusText}`);
    }
    const content = await response.text();
    return content.slice(0, 500);
  } catch (error) {
    console.error('Error fetching preview:', error);
    return 'Error loading preview.';
  }
}
