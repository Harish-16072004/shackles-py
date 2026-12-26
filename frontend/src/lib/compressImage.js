/**
 * Lightweight client-side image compression before uploading payment proofs.
 * Skips GIFs and files already under maxBytes.
 */
export async function compressImage(file, { maxWidth = 1400, quality = 0.82, maxBytes = 1024 * 1024 } = {}) {
    if (!file || !file.type?.startsWith('image/')) return file;
    if (file.type === 'image/gif' || file.size <= maxBytes) return file;

    return new Promise((resolve) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            try {
                let { width, height } = img;
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(file);
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                canvas.toBlob(
                    (blob) => {
                        if (!blob || blob.size >= file.size) {
                            resolve(file);
                            return;
                        }
                        const outName = file.name.replace(/\.[^.]+$/, '.jpg');
                        resolve(new File([blob], outName, { type: 'image/jpeg' }));
                    },
                    'image/jpeg',
                    quality
                );
            } catch {
                resolve(file);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(file);
        };
        img.src = objectUrl;
    });
}
