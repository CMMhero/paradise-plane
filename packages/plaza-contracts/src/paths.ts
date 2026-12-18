/** `"/plaza///"` → `"/plaza"`. A loop instead of `/\/+$/`, which backtracks on many slashes. */
export function trimTrailingSlashes(path: string): string {
  let end = path.length;
  while (end > 0 && path.charCodeAt(end - 1) === 47) end -= 1;
  return path.slice(0, end);
}
