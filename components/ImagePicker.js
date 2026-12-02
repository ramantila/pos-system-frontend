"use client";
import React, { useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { apiErrorMessage } from '@/services/interceptor';
import { uploadImage } from '@/services/files';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';
const MAX_BYTES = 5 * 1024 * 1024;

// Choose / drop an image, upload it straight away, and hand back its URL via onChange.
export default function ImagePicker({ label = 'Image', value, onChange, disabled, onUploadingChange }) {
    const inputRef = useRef(null);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress]   = useState(0);
    const [dragOver, setDragOver]   = useState(false);
    const [broken, setBroken]       = useState(false);

    const busy = disabled || uploading;

    const setBusy = (b) => { setUploading(b); onUploadingChange?.(b); };

    const handleFile = async (file) => {
        if (!file) return;
        if (!ACCEPT.split(',').includes(file.type)) { toast.error('Choose a JPG, PNG, WEBP or GIF image'); return; }
        if (file.size > MAX_BYTES) { toast.error('Image must be 5 MB or smaller'); return; }
        setBusy(true); setProgress(0);
        try {
            const res = await uploadImage(file, setProgress);
            setBroken(false);
            onChange(res.url);
        } catch (err) {
            toast.error(apiErrorMessage(err, 'Failed to upload image'));
        } finally {
            setBusy(false);
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    const onDrop = (e) => {
        e.preventDefault(); setDragOver(false);
        if (!busy) handleFile(e.dataTransfer.files?.[0]);
    };

    return (
        <div className="image-picker span-full">
            <div className="image-picker-label">{label}</div>
            <div className="image-picker-row">
                <button type="button" className={`image-drop${dragOver ? ' over' : ''}${value ? ' has-image' : ''}`}
                    onClick={() => !busy && inputRef.current?.click()} disabled={busy}
                    onDragOver={e => { e.preventDefault(); if (!busy) setDragOver(true); }}
                    onDragLeave={() => setDragOver(false)} onDrop={onDrop}
                    aria-label={value ? 'Change image' : 'Choose image'}>
                    {uploading ? (
                        <span className="image-drop-hint"><i className="fa-solid fa-spinner fa-spin" />{progress ? `${progress}%` : 'Uploading…'}</span>
                    ) : value && !broken ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={value} alt="Product" onError={() => setBroken(true)} />
                    ) : (
                        <span className="image-drop-hint">
                            <i className={`fa-solid ${broken ? 'fa-image' : 'fa-cloud-arrow-up'}`} />
                            {broken ? 'Image not found' : 'Click or drop an image'}
                        </span>
                    )}
                </button>
                <div className="image-picker-side">
                    <p>JPG, PNG, WEBP or GIF, up to 5 MB. A square photo looks best on the till.</p>
                    <div className="image-picker-actions">
                        <button type="button" className="btn-outline" onClick={() => inputRef.current?.click()} disabled={busy}>
                            <i className="fa-solid fa-image" /> {value ? 'Change image' : 'Choose image'}
                        </button>
                        {value && (
                            <button type="button" className="btn-outline danger-text" onClick={() => { onChange(''); setBroken(false); }} disabled={busy}>
                                <i className="fa-solid fa-trash" /> Remove
                            </button>
                        )}
                    </div>
                </div>
            </div>
            <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={e => handleFile(e.target.files?.[0])} />
        </div>
    );
}
