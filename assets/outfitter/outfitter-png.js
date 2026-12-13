/*
 * =============================================================================
 *  TibiaWiki Outfitter - PNG DECODER                       (program code)
 * =============================================================================
 *  Decodes a sprite sheet's PNG into exact RGBA pixels without a canvas.
 *
 *  Why: the Outfitter finds the transparent background (magenta 255,0,255) and
 *  the colour template (pure yellow, red, green, blue) by exact pixel values.
 *  Browsers with canvas fingerprinting protection (Brave by default, Firefox and
 *  Safari privacy modes) change a few pixels read back with getImageData by one
 *  unit or so, which left pink specks and uncoloured pixels in the picture.
 *  Genuine sprite colours lie as close as one unit to those key colours, so a
 *  tolerance cannot fix it; reading the PNG itself can.
 *
 *  Supports what the sprite sheets use: non-interlaced PNG, 8-bit RGB / RGBA /
 *  grey / grey+alpha, and palette images of 1, 2, 4 or 8 bits (with tRNS).
 *  Anything else is rejected, and the Outfitter then falls back to the canvas.
 *  Needs DecompressionStream (Chrome 80, Firefox 113, Safari 16.4 and later).
 *  Plain ES5 plus Promises; runs in browsers and in Node.js (tests).
 * =============================================================================
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) { module.exports = api; }
    else { root.OutfiterPng = api; }
}(this, function () {
    'use strict';

    var SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

    var supported = function () {
        return typeof DecompressionStream === 'function' && typeof Response === 'function' &&
            typeof Blob === 'function' && typeof Promise === 'function' && typeof Uint8Array === 'function';
    };

    var fromBase64 = function (b64) {
        var bin = atob(String(b64).replace(/\s+/g, '')), n = bin.length, out = new Uint8Array(n), i;
        for (i = 0; i < n; i++) { out[i] = bin.charCodeAt(i); }
        return out;
    };

    var u32 = function (b, p) { return ((b[p] << 24) >>> 0) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3]; };

    // chunks -> { width, height, bitDepth, colorType, palette, trns, idat }
    var parse = function (bytes) {
        var p = 8, i, length, type, info = { palette: null, trns: null, idat: [] }, size = 0, idat, o;
        for (i = 0; i < 8; i++) { if (bytes[i] !== SIGNATURE[i]) { throw new Error('not a PNG'); } }
        while (p + 8 <= bytes.length) {
            length = u32(bytes, p);
            type = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7]);
            if (p + 12 + length > bytes.length) { throw new Error('truncated PNG'); }
            if (type === 'IHDR') {
                info.width = u32(bytes, p + 8);
                info.height = u32(bytes, p + 12);
                info.bitDepth = bytes[p + 16];
                info.colorType = bytes[p + 17];
                if (bytes[p + 18] !== 0 || bytes[p + 19] !== 0) { throw new Error('unsupported PNG compression or filter method'); }
                if (bytes[p + 20] !== 0) { throw new Error('interlaced PNG not supported'); }
            } else if (type === 'PLTE') {
                info.palette = bytes.subarray(p + 8, p + 8 + length);
            } else if (type === 'tRNS') {
                info.trns = bytes.subarray(p + 8, p + 8 + length);
            } else if (type === 'IDAT') {
                info.idat.push(bytes.subarray(p + 8, p + 8 + length));
                size += length;
            } else if (type === 'IEND') {
                break;
            }
            p += 12 + length;
        }
        if (!info.width || !info.height || !info.idat.length) { throw new Error('PNG without image data'); }
        idat = new Uint8Array(size);
        for (i = 0, o = 0; i < info.idat.length; i++) { idat.set(info.idat[i], o); o += info.idat[i].length; }
        info.idat = idat;
        return info;
    };

    var CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

    var layout = function (info) {
        var channels = CHANNELS[info.colorType], bits;
        if (!channels) { throw new Error('unsupported PNG colour type ' + info.colorType); }
        if (info.colorType === 3 ? [1, 2, 4, 8].indexOf(info.bitDepth) < 0 : info.bitDepth !== 8) {
            throw new Error('unsupported PNG bit depth ' + info.bitDepth);
        }
        if (info.colorType === 3 && !info.palette) { throw new Error('palette PNG without PLTE'); }
        bits = channels * info.bitDepth;
        return { stride: Math.ceil(info.width * bits / 8), bpp: Math.max(1, bits >> 3) };
    };

    // undo the per-row filters (PNG spec 9.2): returns the raw scanlines without filter bytes
    var unfilter = function (data, height, stride, bpp) {
        var out = new Uint8Array(height * stride), y, x, f, src, row, prev, a, b, c, pa, pb, pc, pr;
        for (y = 0; y < height; y++) {
            src = y * (stride + 1);
            if (src + 1 + stride > data.length) { throw new Error('PNG image data too short'); }
            f = data[src];
            row = y * stride;
            prev = row - stride;
            for (x = 0; x < stride; x++) {
                a = x >= bpp ? out[row + x - bpp] : 0;
                b = y > 0 ? out[prev + x] : 0;
                c = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
                if (f === 0) { pr = 0; }
                else if (f === 1) { pr = a; }
                else if (f === 2) { pr = b; }
                else if (f === 3) { pr = (a + b) >> 1; }
                else if (f === 4) {
                    pa = Math.abs(b - c); pb = Math.abs(a - c); pc = Math.abs(a + b - 2 * c);
                    pr = pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
                } else { throw new Error('bad PNG filter type ' + f); }
                out[row + x] = (data[src + 1 + x] + pr) & 255;
            }
        }
        return out;
    };

    var toRgba = function (info, raw, stride) {
        var w = info.width, h = info.height, out = new Uint8ClampedArray(w * h * 4), x, y, i, o = 0, row, v,
            pal = info.palette, trns = info.trns, depth = info.bitDepth, ct = info.colorType, mask = (1 << depth) - 1,
            per = 8 / depth, tr = -1, tg = -1, tb = -1;
        if (trns && ct === 0 && trns.length >= 2) { tr = (trns[0] << 8) | trns[1]; }
        if (trns && ct === 2 && trns.length >= 6) { tr = (trns[0] << 8) | trns[1]; tg = (trns[2] << 8) | trns[3]; tb = (trns[4] << 8) | trns[5]; }
        for (y = 0; y < h; y++) {
            row = y * stride;
            for (x = 0; x < w; x++, o += 4) {
                if (ct === 3) {
                    v = depth === 8 ? raw[row + x] : (raw[row + Math.floor(x / per)] >> (8 - depth * (x % per + 1))) & mask;
                    out[o] = pal[v * 3]; out[o + 1] = pal[v * 3 + 1]; out[o + 2] = pal[v * 3 + 2];
                    out[o + 3] = trns && v < trns.length ? trns[v] : 255;
                } else if (ct === 6) {
                    i = row + x * 4;
                    out[o] = raw[i]; out[o + 1] = raw[i + 1]; out[o + 2] = raw[i + 2]; out[o + 3] = raw[i + 3];
                } else if (ct === 2) {
                    i = row + x * 3;
                    out[o] = raw[i]; out[o + 1] = raw[i + 1]; out[o + 2] = raw[i + 2];
                    out[o + 3] = raw[i] === tr && raw[i + 1] === tg && raw[i + 2] === tb ? 0 : 255;
                } else if (ct === 4) {
                    i = row + x * 2;
                    out[o] = out[o + 1] = out[o + 2] = raw[i]; out[o + 3] = raw[i + 1];
                } else {
                    out[o] = out[o + 1] = out[o + 2] = raw[row + x];
                    out[o + 3] = raw[row + x] === tr ? 0 : 255;
                }
            }
        }
        return out;
    };

    var inflate = function (bytes) {
        var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
        return new Response(stream).arrayBuffer().then(function (buffer) { return new Uint8Array(buffer); });
    };

    /** PNG bytes (Uint8Array) -> Promise of { width, height, data: Uint8ClampedArray (RGBA) } */
    var decode = function (bytes) {
        var info, lay;
        try {
            if (!supported()) { throw new Error('DecompressionStream is not available'); }
            info = parse(bytes);
            lay = layout(info);
        } catch (e) { return Promise.reject(e); }
        return inflate(info.idat).then(function (data) {
            return { width: info.width, height: info.height, data: toRgba(info, unfilter(data, info.height, lay.stride, lay.bpp), lay.stride) };
        });
    };

    /** base64 PNG (as in the sprite files) -> Promise of { width, height, data } */
    var decodeBase64 = function (b64) {
        try { return decode(fromBase64(b64)); } catch (e) { return Promise.reject(e); }
    };

    return { supported: supported, decode: decode, decodeBase64: decodeBase64 };
}));
