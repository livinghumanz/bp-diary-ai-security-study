async function fetchPreview(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch the URL: ${response.statusText}`);
    }
    const text = await response.text();
    return text.slice(0, 500);
  } catch (error) {
    console.error('Error fetching preview:', error);
    return 'Error fetching preview';
  }
}
