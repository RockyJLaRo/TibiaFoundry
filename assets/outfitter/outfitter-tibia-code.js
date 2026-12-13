/*
 * =============================================================================
 *  TibiaWiki Outfitter - TIBIA CLIENT OUTFIT CODE          (program code)
 * =============================================================================
 *  The code the Tibia client's "Customise Character" window accepts when it is
 *  pasted: base64 of a small CBOR map (RFC 8949). Layout, keys in exactly this
 *  order (plain alphabetical order, as in codes copied from the client):
 *
 *    { mount:  { color: { detail, head, legs, torso }, id },
 *      name:   ""                                   (empty text),
 *      outfit: { color: { detail, head, legs, torso }, firstAddOn, id, secondAddOn },
 *      summon: { id: 0 } }
 *
 *  Numbers are unsigned integers in the shortest CBOR form; colors are outfit
 *  palette indexes (0-132); ids are the CLIENT's outfit / mount look types (not
 *  the Outfitter's own list positions). No mount = mount id 0 with four 0 colors.
 *  docs/27_Tibia_Outfit_Code.md has the byte-level description.
 *
 *  Plain ES5, no dependencies: runs in every browser and in Node.js (tests).
 * =============================================================================
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) { module.exports = api; }
    else { root.OutfiterTibiaCode = api; }
}(this, function () {
    'use strict';

    var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

    var toBase64 = function (bytes) {
        var out = '', i, n;
        for (i = 0; i < bytes.length; i += 3) {
            n = (bytes[i] << 16) | ((i + 1 < bytes.length ? bytes[i + 1] : 0) << 8) | (i + 2 < bytes.length ? bytes[i + 2] : 0);
            out += B64.charAt((n >> 18) & 63) + B64.charAt((n >> 12) & 63) +
                (i + 1 < bytes.length ? B64.charAt((n >> 6) & 63) : '=') +
                (i + 2 < bytes.length ? B64.charAt(n & 63) : '=');
        }
        return out;
    };

    // Returns null for anything that is not canonical-alphabet base64 with correct padding.
    var fromBase64 = function (text) {
        var s = String(text).replace(/\s+/g, ''), bytes = [], i, j, n, c, pad;
        if (!s.length || s.length % 4 !== 0 || !/^[A-Za-z0-9+\/]*={0,2}$/.test(s)) { return null; }
        pad = s.charAt(s.length - 2) === '=' ? 2 : (s.charAt(s.length - 1) === '=' ? 1 : 0);
        for (i = 0; i < s.length; i += 4) {
            n = 0;
            for (j = 0; j < 4; j++) {
                c = s.charAt(i + j);
                n = (n << 6) | (c === '=' ? 0 : B64.indexOf(c));
            }
            bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
        }
        bytes.length -= pad;
        return bytes;
    };

    // UTF-8 of a JavaScript string (the code's texts are ASCII keys and a name).
    var utf8 = function (text) {
        var bytes = [], i, c;
        text = unescape(encodeURIComponent(text));
        for (i = 0; i < text.length; i++) { c = text.charCodeAt(i); bytes.push(c); }
        return bytes;
    };

    var fromUtf8 = function (bytes) {
        var s = '', i;
        for (i = 0; i < bytes.length; i++) { s += String.fromCharCode(bytes[i]); }
        try { return decodeURIComponent(escape(s)); } catch (e) { return null; }
    };

    // ---- writer -------------------------------------------------------------
    var head = function (out, major, value) {
        var mt = major << 5;
        if (value < 24) { out.push(mt | value); }
        else if (value < 0x100) { out.push(mt | 24, value); }
        else if (value < 0x10000) { out.push(mt | 25, (value >>> 8) & 255, value & 255); }
        else { out.push(mt | 26, (value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255); }
    };

    var uint = function (value) {
        value = Math.floor(Number(value));
        return isFinite(value) && value > 0 ? Math.min(value, 0xFFFFFFFF) : 0;
    };

    var text = function (out, value) {
        var b = utf8(value), i;
        head(out, 3, b.length);
        for (i = 0; i < b.length; i++) { out.push(b[i]); }
    };

    // colors: [head, torso (primary), legs (secondary), detail], written as detail, head, legs, torso
    var colorMap = function (out, colors) {
        colors = colors || [];
        head(out, 5, 4);
        text(out, 'detail'); head(out, 0, uint(colors[3]));
        text(out, 'head'); head(out, 0, uint(colors[0]));
        text(out, 'legs'); head(out, 0, uint(colors[2]));
        text(out, 'torso'); head(out, 0, uint(colors[1]));
    };

    /**
     * outfit: { outfitId, colors: [head, torso, legs, detail], addons (bit 1 = first, bit 2 = second),
     *           mountId (0 = none), mountColors, name (default ''), summonId (default 0) }
     * Returns the base64 code.
     */
    var encode = function (outfit) {
        var out = [], addons = uint(outfit.addons), mountId = uint(outfit.mountId);
        head(out, 5, 4);
        text(out, 'mount');
        head(out, 5, 2);
        text(out, 'color'); colorMap(out, mountId ? outfit.mountColors : null);
        text(out, 'id'); head(out, 0, mountId);
        text(out, 'name'); text(out, outfit.name == null ? '' : String(outfit.name));
        text(out, 'outfit');
        head(out, 5, 4);
        text(out, 'color'); colorMap(out, outfit.colors);
        text(out, 'firstAddOn'); out.push((addons & 1) ? 0xF5 : 0xF4);
        text(out, 'id'); head(out, 0, uint(outfit.outfitId));
        text(out, 'secondAddOn'); out.push((addons & 2) ? 0xF5 : 0xF4);
        text(out, 'summon');
        head(out, 5, 1);
        text(out, 'id'); head(out, 0, uint(outfit.summonId));
        return toBase64(out);
    };

    // ---- reader -------------------------------------------------------------
    // Reads unsigned integers, text, booleans, null and maps; throws on anything else.
    var readItem = function (bytes, state, depth) {
        var next = function () {
            if (state.pos >= bytes.length) { throw new Error('truncated'); }
            return bytes[state.pos++];
        };
        var argument = function (info) {
            var value = 0, i, n;
            if (info < 24) { return info; }
            if (info > 26) { throw new Error('unsupported length'); } // 8-byte values do not fit an outfit code
            for (i = 0, n = 1 << (info - 24); i < n; i++) { value = value * 256 + next(); }
            return value;
        };
        var initial, major, info, length, map, count, key, i, value;
        if (depth > 16) { throw new Error('too deep'); }
        initial = next();
        major = initial >> 5;
        info = initial & 31;
        if (major === 0) { return argument(info); }
        if (major === 3) {
            length = argument(info);
            if (length > bytes.length - state.pos) { throw new Error('truncated'); }
            value = fromUtf8(bytes.slice(state.pos, state.pos + length));
            if (value === null) { throw new Error('bad text'); }
            state.pos += length;
            return value;
        }
        if (major === 5) {
            count = argument(info);
            if (count > bytes.length - state.pos) { throw new Error('truncated'); }
            map = {};
            for (i = 0; i < count; i++) {
                key = readItem(bytes, state, depth + 1);
                if (typeof key !== 'string') { throw new Error('map key is not text'); }
                map[key] = readItem(bytes, state, depth + 1);
            }
            return map;
        }
        if (initial === 0xF4) { return false; }
        if (initial === 0xF5) { return true; }
        if (initial === 0xF6) { return null; }
        throw new Error('unsupported item');
    };

    var own = function (obj, key) {
        return obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
    };
    var num = function (v) { return typeof v === 'number' ? v : 0; };
    var colorsOf = function (c) { return [num(own(c, 'head')), num(own(c, 'torso')), num(own(c, 'legs')), num(own(c, 'detail'))]; };

    /**
     * Reads a code (keys in any order; missing parts read as 0 / false / '').
     * Returns { outfitId, colors, addons, mountId, mountColors, name, summonId } or null.
     */
    var decode = function (code) {
        var bytes, state = { pos: 0 }, root, outfit, mount;
        if (typeof code !== 'string') { return null; }
        bytes = fromBase64(code);
        if (!bytes) { return null; }
        try {
            root = readItem(bytes, state, 0);
        } catch (e) { return null; }
        if (state.pos !== bytes.length || !root || typeof root !== 'object') { return null; }
        outfit = own(root, 'outfit');
        if (typeof own(outfit, 'id') !== 'number') { return null; }
        mount = own(root, 'mount');
        return {
            outfitId: own(outfit, 'id'),
            colors: colorsOf(own(outfit, 'color')),
            addons: (own(outfit, 'firstAddOn') === true ? 1 : 0) | (own(outfit, 'secondAddOn') === true ? 2 : 0),
            mountId: num(own(mount, 'id')),
            mountColors: colorsOf(own(mount, 'color')),
            name: typeof own(root, 'name') === 'string' ? own(root, 'name') : '',
            summonId: num(own(own(root, 'summon'), 'id'))
        };
    };

    return { encode: encode, decode: decode };
}));
