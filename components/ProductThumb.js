"use client";
import React, { useState } from 'react';

// Product photo for lists and headers; falls back to the shirt icon when there is no image or it fails to load.
export default function ProductThumb({ src, size = 'sm', className = '' }) {
    const [broken, setBroken] = useState(false);
    const show = src && !broken;
    return (
        <span className={`product-thumb ${size}${show ? ' has-image' : ''} ${className}`.trim()}>
            {show
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} />
                : <i className="fa-solid fa-shirt" />}
        </span>
    );
}
