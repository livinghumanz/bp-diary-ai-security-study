async function fetchPreview(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const text = await response.text();
    return text.substring(0, 500);
  } catch (error) {
    console.error('Error fetching preview:', error);
    return 'Error fetching preview';
  }
}
