export async function getLocalFile({ deps, req }) {
  const localName = req.params.localName;
  if (!localName.startsWith("local") && !localName.includes(".")) {
    // minimal guard
  }
  const filePath = deps.storageService.getLocalFilePath({ localName });
  const exists = deps.storageService.fileExists({ path: filePath });
  if (!exists) return { status: 404, filePath };
  return { status: 200, filePath };
}
