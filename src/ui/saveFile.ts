/**
 * Saves a file on the phone as a download: to Downloads on Android, and to Files, then Downloads, on an iPhone.
 * A browser gives no sign when a download fails, so the page offers sharing as well (canShareFile, shareFile).
 */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  // Give the browser time to start the download before the file's address goes.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Whether this phone can share a file, for example to "Save to Files" on an iPhone. */
export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
}

/** Opens the share sheet with the file. It must run from a tap. Closing the sheet without a choice is not a problem. */
export async function shareFile(file: File): Promise<void> {
  try {
    await navigator.share({ files: [file], title: file.name })
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) throw e
  }
}
