/** Read the size observed on an open file, with one extra byte to detect growth. */
export async function readSizedFile(file, size, maxBytes) {
  if (size > maxBytes) throw new Error('File exceeds the allowed size.');
  const buffer = Buffer.alloc(size + 1);
  let length = 0;
  while (length < buffer.length) {
    const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
    if (!bytesRead) break;
    length += bytesRead;
  }
  if (length !== size) throw new Error('File changed while being read. Try again.');
  return buffer.subarray(0, length);
}
