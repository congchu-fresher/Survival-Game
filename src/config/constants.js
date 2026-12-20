/**
 * Island Adventure - Global Constants, Math Helpers & Module Mixin Utility
 */

const CHUNK_SIZE = 16;
const TILE_SIZE = 16;

/**
 * Gắn thêm các method/getter/setter từ class Mixin sang TargetClass.prototype.
 * Giúp chia một class lớn thành nhiều file nhỏ mà không cần bundler.
 */
function extendClass(TargetClass, MixinClass) {
    const descriptors = Object.getOwnPropertyDescriptors(MixinClass.prototype);
    delete descriptors.constructor;
    Object.defineProperties(TargetClass.prototype, descriptors);
}

window.CHUNK_SIZE = CHUNK_SIZE;
window.TILE_SIZE = TILE_SIZE;
window.extendClass = extendClass;

function vectorToDir4(dx, dy, fallback = 'down') {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
    if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
    return dy < 0 ? 'up' : 'down';
}

function setEntityDir4(entity, dir4) {
    if (!entity || !dir4) return;
    entity.dir4 = dir4;
    if (dir4 === 'left') entity.facing = -1;
    else if (dir4 === 'right') entity.facing = 1;
}

function normalizeAngle(angle) {
    let a = angle;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
}

window.vectorToDir4 = vectorToDir4;
window.setEntityDir4 = setEntityDir4;
window.normalizeAngle = normalizeAngle;
