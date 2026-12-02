import api, { unwrap } from './interceptor';

// Uploads one image; resolves to { url, fileName, contentType, size }. Store `url` on the record (e.g. product.imageUrl).
export async function uploadImage(file, onProgress) {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post('/api/v1/files/images', form, {
        onUploadProgress: e => { if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100)); },
    });
    return unwrap(res);
}
