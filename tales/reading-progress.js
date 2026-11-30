const completionKey = story => `dark-fairy-tale:completed:${story}`;

export function markStoryComplete(story) {
  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      window[storageName].setItem(completionKey(story), "1");
    } catch {
      // A browser can block either storage type.
    }
  }
}

export function isStoryUnlocked(story, chapterCount) {
  for (const storageName of ["localStorage", "sessionStorage"]) {
    try {
      if (window[storageName].getItem(completionKey(story)) === "1") return true;
    } catch {
      // Try the other storage type.
    }
  }

  try {
    const lastChapterKey = `dark-fairy-tale:read:${story}:${chapterCount - 1}`;
    return chapterCount > 0 && window.localStorage.getItem(lastChapterKey) === "1";
  } catch {
    return false;
  }
}
