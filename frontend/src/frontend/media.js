// Lee archivos pequeños a data URL para persistir medios sin necesitar un servidor.
export function readFile(file, maxMB = 2) {
  return new Promise((resolve, reject) => {
    if (
      !file ||
      !/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(file.type)
    )
      return reject(
        new Error(
          "Selecciona una imagen JPG, PNG, WebP, GIF o un video MP4/WebM.",
        ),
      );
    if (file.size > maxMB * 1024 * 1024)
      return reject(
        new Error(
          `El archivo debe pesar como máximo ${maxMB} MB en esta demostración.`,
        ),
      );
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        media: reader.result,
        type: file.type.startsWith("video") ? "video" : "image",
      });
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}
